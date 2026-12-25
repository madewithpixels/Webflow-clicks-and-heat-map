import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { chromium } from 'playwright-core';
import worker from '../worker.mjs';
import { sqliteD1 } from './sqlite-d1.mjs';

const cookieRepo = resolve(process.argv[2] ?? '../MWP-Cookie-Consent-Banner');
const require = createRequire(import.meta.url);
const buildPack = require(resolve(cookieRepo, 'sites/build-pack.cjs'));
const settings = JSON.parse(await readFile(resolve(cookieRepo, 'sites/madewithpixels/next-maps.json'), 'utf8'));
const { endpoint } = settings.interactionMaps;
settings.interactionMaps.site = 'mwp-live';
settings.interactionMaps.adapter = endpoint + '/webflow/live.js';
const { files } = buildPack(settings, resolve(cookieRepo, 'dist'));
const asset = path => readFile(new URL('../.maps/worker-assets/' + path, import.meta.url), 'utf8');
const [collector, adapter] = await Promise.all([asset('maps.js'), asset('webflow/live.js')]);
const home = `<main id="portfolio" style="min-height:160vh">
  <a class="folio-list-link" href="/portfolio/ohm" onclick="event.preventDefault()">Work sample</a>
</main>`;
const estimate = `<main id="mwp-adv" data-heatmap-zone="estimate">
  <progress data-mwp="progress" aria-valuenow="1" max="2" value="1"></progress>
  <div data-stage="project_type"><button type="button" data-mwp="next"
    onclick="document.querySelector('progress').setAttribute('aria-valuenow', '2')">Next</button></div>
  <div data-stage="website_size"></div>
</main>`;
const preConsent = `<script>
  window.startupCalls = 0;
  window.__mwpStartupQueue = { handlesLegacyMotion: true,
    emit() { window.startupCalls++; }, setEnabled() { window.startupCalls++; },
    drain() { window.startupCalls++; return []; } };
</script>`;

const db = new DatabaseSync(':memory:');
for (const name of ['0001_interaction_maps.sql', '0002_reader_devices.sql', '0003_live_totals_retention.sql']) {
  db.exec(await readFile(new URL('../migrations/' + name, import.meta.url), 'utf8'));
}
const env = {
  DB: sqliteD1(db), MAPS_READ_TOKEN: 'test-only-master-reader',
  MAPS_LIVE_READ_TOKEN: 'test-only-live-report-reader', MAPS_ENABLE_MWP_LIVE: 'true'
};
const browser = await chromium.launch(process.env.MAPS_QA_CHROME
  ? { executablePath: process.env.MAPS_QA_CHROME } : { channel: 'chrome' });

async function withPage(origin, path, run) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const requests = [];
  const writes = [];
  const errors = [];
  try {
    await context.route('**/*', async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin === origin && request.isNavigationRequest()) {
        const body = path === '/estimate' ? estimate : home;
        return route.fulfill({ contentType: 'text/html', body: `<!doctype html><html lang="en"><head>
          ${files['head.html']}${preConsent}</head><body>${body}<button data-cc-open>Cookie preferences</button>
          ${files['footer-additions.html']}</body></html>` });
      }
      if (url.origin === 'https://www.googletagmanager.com') {
        return route.fulfill({ contentType: 'text/javascript', body: '' });
      }
      if (url.origin !== endpoint) return route.abort();
      requests.push(url.pathname);
      if (['/maps.js', '/webflow/live.js'].includes(url.pathname)) {
        return route.fulfill({ contentType: 'text/javascript', body: url.pathname === '/maps.js' ? collector : adapter });
      }
      const response = await worker.fetch(new Request(url, {
        method: request.method(), headers: await request.allHeaders(), body: request.postData() ?? undefined
      }), env);
      if (request.method() === 'POST') writes.push(response.status);
      return route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() });
    });
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(origin + path);
    await run(page, requests, writes);
    assert.deepEqual(errors, []);
    assert.equal(await page.evaluate(() => window.startupCalls), 0);
  } finally {
    await context.close();
  }
}

try {
  const stored = (page, kind, label) => db.prepare(`SELECT coalesce(SUM(count), 0) AS count
    FROM totals WHERE site = 'mwp-live' AND page = ? AND kind = ? AND label = ? AND cell = -1`)
    .get(page, kind, label).count;
  const accept = async page => {
    await page.locator('#cc-accept-btn').click();
    await page.waitForFunction(() => window.__mwpLiveAdapterInstalled);
  };
  const flush = page => page.evaluate(() => window.MWPMaps.flush());
  await withPage('https://www.madewithpixels.co.uk', '/', async (page, requests, writes) => {
    const link = page.getByText('Work sample');
    await link.click();
    assert.deepEqual(requests, []);
    await accept(page);
    await flush(page);
    assert.equal(stored('/', 'click', 'project-ohm'), 0);
    await link.click();
    await flush(page);
    assert.equal(stored('/', 'click', 'project-ohm'), 1);
    await link.click();
    await page.getByRole('button', { name: 'Cookie preferences', exact: true }).click();
    await Promise.all([page.waitForEvent('load'), page.locator('#cc-modal-reject-btn').click()]);
    assert.equal(await page.evaluate(() => typeof window.MWPMaps), 'undefined');
    assert.equal(stored('/', 'click', 'project-ohm'), 1);
    assert.ok(writes.length && writes.every(status => status === 204));
  });
  await withPage('https://madewithpixels.co.uk', '/estimate', async (page, requests, writes) => {
    assert.deepEqual(requests, []);
    await accept(page);
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('#mwp-adv').dataset.heatmapState === 'website_size');
    await flush(page);
    assert.equal(stored('/estimate', 'advance', 'project_type'), 1);
    assert.equal(stored('/estimate', 'reach', 'website_size'), 1);
    assert.ok(writes.length && writes.every(status => status === 204));
  });
  for (const [origin, path] of [
    ['https://www.madewithpixels.co.uk', '/portfolio/ohm'],
    ['https://madewithpixels-dev.webflow.io', '/?mwp-maps-test']
  ]) {
    await withPage(origin, path, async (page, requests) => {
      await page.locator('#cc-accept-btn').click();
      assert.equal(await page.evaluate(() => document.querySelectorAll('[data-mwp-maps]').length), 0);
      assert.deepEqual(requests, []);
    });
  }
  console.log('Cookie pack with isolated Worker and SQLite: Home grant and withdrawal, Estimate advance, other pages and staging passed.');
} finally {
  await browser.close();
  db.close();
}
