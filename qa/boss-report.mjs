// Rehearse the tracker-to-boss report contract without either deployment or secret store.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import worker from '../worker.mjs';
import { sqliteD1 } from './sqlite-d1.mjs';

const bossRoot = pathToFileURL(resolve(process.argv[2] ?? '../boss') + '/');
const { handleWebsiteBehaviour, webflowSiteId } = await import(new URL('supabase/functions/_shared/website-behaviour.ts', bossRoot));
const { summarizeWebsiteBehaviour } = await import(new URL('src/lib/websiteBehaviour.ts', bossRoot));

const origin = 'https://madewithpixels-dev.webflow.io';
const endpoint = 'https://mwp-interaction-maps.madewithpixels.workers.dev';
const site = 'mwp-staging';
const day = new Date().toISOString().slice(0, 10);
const reader = randomUUID();
const browserReader = randomUUID();
const db = new DatabaseSync(':memory:');
const env = { DB: sqliteD1(db), MAPS_READ_TOKEN: randomUUID(),
  MAPS_SITE_READERS: JSON.stringify({ [site]: browserReader }), MAPS_SERVER_READERS: JSON.stringify({ [reader]: [site] }) };
const home = { page: '/', layout: 'desktop', from: day, to: day };
const estimate = { ...home, page: '/estimate' };
const yesterday = new Date(Date.parse(day) - 86400000).toISOString().slice(0, 10);

function collect(filters, rows, authorization) {
  const headers = { origin };
  if (authorization) headers.authorization = 'Bearer ' + authorization;
  return worker.fetch(new Request(endpoint + '/v1/collect', { method: 'POST', headers,
    body: JSON.stringify({ site, page: filters.page, bp: filters.layout, day, batch: randomUUID().replaceAll('-', ''), rows }) }), env);
}

function report(filters, key, options = {}) {
  const url = new URL(endpoint + '/v1/report');
  url.search = new URLSearchParams({ site: options.site ?? site, page: filters.page, bp: filters.layout, from: filters.from, to: filters.to });
  const headers = { authorization: 'Bearer ' + key };
  if (options.origin) headers.origin = options.origin;
  return worker.fetch(new Request(url, { headers }), env);
}

let upstreamRequests = 0;
const dependencies = {
  access: async (token, requestedSite) => {
    assert.equal(requestedSite, webflowSiteId);
    return token === 'fixture-staff' ? 'allowed' : 'forbidden';
  },
  readKey: () => reader,
  fetch: async (url, options) => {
    upstreamRequests += 1;
    assert.equal(String(url.origin) + url.pathname, endpoint + '/v1/report');
    assert.equal(options.redirect, 'error');
    assert.deepEqual(options.headers, { authorization: 'Bearer ' + reader });
    return worker.fetch(new Request(url, options), env);
  }
};

function bossReport(filters, token = 'fixture-staff', deps = dependencies) {
  return handleWebsiteBehaviour(new Request('https://boss.invalid/functions/v1/website-behaviour', {
    method: 'POST', headers: token ? { authorization: 'Bearer ' + token } : {}, body: JSON.stringify(filters)
  }), deps);
}

try {
  for (const migration of ['0001_interaction_maps.sql', '0002_reader_devices.sql']) {
    db.exec(await readFile(new URL('../migrations/' + migration, import.meta.url), 'utf8'));
  }
  const sample = ['sample', '', -1, 1];
  const commonHome = [sample, ['section-sample', 'folio', -1, 1], ['perf-profile', 'settings-v1', 5733, 1]];
  const homeSeen = [['section-seen', 'folio', -1, 1], ['pace-dwell', 'folio-exit-v1', 573326, 1]];
  const homeEngaged = [['click', 'menu-work', -1, 1], ['section-engaged', 'folio', -1, 1]];
  const dark = ['colour-scheme', 'dark', -1, 1];
  const light = ['colour-scheme', 'light', -1, 1];
  for (const events of [[...homeSeen, ...homeEngaged, ['pace-jump', 'folio-exit-v1', 573500, 1], dark],
    [...homeSeen, ...homeEngaged, dark], [...homeSeen, light], []]) {
    assert.equal((await collect(home, [...commonHome, ...events])).status, 204);
  }
  const estimateStart = [sample, ['reach', 'project_type', -1, 1]];
  const estimateAdvance = [['advance', 'project_type', -1, 1], ['reach', 'website_size', -1, 1]];
  for (const events of [[...estimateAdvance, ['estimate-attempt', 'enquiry', -1, 1], ['estimate-sent', 'enquiry', -1, 1], light],
    [...estimateAdvance, light], []]) {
    assert.equal((await collect(estimate, [...estimateStart, ...events])).status, 204);
  }
  assert.equal((await collect({ ...home, layout: 'mobile' }, [sample])).status, 204);

  const approvedCounts = [];
  for (const filters of [home, estimate, { ...home, layout: 'mobile' }, { ...estimate, layout: 'tablet' },
    { ...home, from: yesterday, to: yesterday }]) {
    const overlay = await report(filters, browserReader, { origin });
    const response = await bossReport(filters);
    assert.equal(overlay.status, 200);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    const body = await response.text();
    assert.ok(!body.includes(reader) && !body.includes(browserReader));
    const values = JSON.parse(body);
    assert.deepEqual(Object.keys(values), ['rows']);
    assert.deepEqual(values.rows, (await overlay.json()).rows);
    approvedCounts.push(summarizeWebsiteBehaviour(values.rows));
  }
  assert.deepEqual(approvedCounts.map(report => report.loads), [4, 3, 1, 0, 0]);
  assert.deepEqual(approvedCounts.map(report => report.colourPreference), [
    { dark: 2, light: 1, total: 3 }, { dark: 0, light: 2, total: 2 },
    { dark: 0, light: 0, total: 0 }, { dark: 0, light: 0, total: 0 }, { dark: 0, light: 0, total: 0 }
  ]);
  assert.deepEqual(approvedCounts[0].clicks, [{ label: 'menu work', count: 2 }]);
  assert.deepEqual(approvedCounts[0].sections, [{ key: 'folio', label: 'folio', measured: 4, seen: 3, engaged: 2 }]);
  assert.equal(approvedCounts[0].settings[0].count, 4);
  assert.equal(approvedCounts[0].pacing.reduce((sum, group) => sum + group.passes, 0), 3);
  assert.equal(approvedCounts[0].pacing.reduce((sum, group) => sum + group.jumps, 0), 1);
  assert.deepEqual(approvedCounts[1].steps[0], { label: 'project type', reached: 3, advanced: 2 });
  assert.equal(approvedCounts[1].outcomes.find(row => row.label === 'Confirmed').count, 1);

  const allowedRequests = upstreamRequests;
  assert.equal((await bossReport(home, '')).status, 401);
  assert.equal((await bossReport(home, 'fixture-non-staff')).status, 403);
  assert.equal((await bossReport({ ...estimate, site: 'unapproved' })).status, 400);
  assert.equal((await bossReport(home, 'fixture-staff', { ...dependencies, readKey: () => undefined })).status, 503);
  assert.equal(upstreamRequests, allowedRequests);
  assert.equal((await report(home, reader, { origin })).status, 401);
  assert.equal((await report(home, reader, { site: 'unapproved' })).status, 403);
  const writesBefore = db.prepare('SELECT total_changes() AS n').get().n;
  assert.equal((await collect(estimate, estimateStart, reader)).status, 403);
  assert.equal(db.prepare('SELECT total_changes() AS n').get().n, writesBefore);

  console.log('Boss report contract passed: Home, Estimate, phone and empty filters match the Webflow report rows.');
  console.log('The access fixture denied unsigned and unapproved users. The server reader rejected browser, cross-site and write requests.');
} finally {
  db.close();
}
