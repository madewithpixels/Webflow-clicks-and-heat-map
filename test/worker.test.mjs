import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { webcrypto } from 'node:crypto';
import test from 'node:test';
import { createReaderPins } from '../reader-pins.mjs';
import worker, { EXPIRE_LIVE_TOTALS_SQL } from '../worker.mjs';
import { sqliteD1 } from '../qa/sqlite-d1.mjs';
import { runInNewContext } from 'node:vm';

const paceWindow = {};
runInNewContext(readFileSync(new URL('../public/pace.js', import.meta.url), 'utf8'), { window: paceWindow });

const origin = 'https://madewithpixels-dev.webflow.io';
const endpoint = 'https://maps.example.org';
const token = 'test-private-reader-token';
const schema = ['0001_interaction_maps.sql', '0002_reader_devices.sql', '0003_live_totals_retention.sql']
  .map(name => readFileSync(new URL('../migrations/' + name, import.meta.url), 'utf8')).join('\n');

function browserCollector(path, perf, env, lite = false) {
  const listeners = new Map();
  const batches = [];
  const statuses = [];
  let clock = 0;
  const document = {
    currentScript: { src: endpoint + '/maps.js', dataset: { site: 'mwp-staging', endpoint } },
    addEventListener: (name, fn) => listeners.set(name, fn), hidden: false,
    documentElement: { scrollHeight: 4000, clientHeight: 800, hasAttribute: name => name === 'data-lite' && lite },
    querySelectorAll: () => []
  };
  const window = { MWPPerf: perf, addEventListener: (name, fn) => listeners.set(name, fn) };
  const context = {
    URL, URLSearchParams, crypto: webcrypto, Element: class {}, window, document,
    location: new URL(origin + path), performance: { now: () => clock },
    sessionStorage: { getItem: () => null, setItem() {} },
    setInterval() {}, setTimeout() {}, clearTimeout() {}, requestAnimationFrame() { return 1; }, cancelAnimationFrame() {},
    IntersectionObserver: class { observe() {} disconnect() {} }, MutationObserver: class { observe() {} disconnect() {} },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    fetch: async (url, options) => {
      batches.push(JSON.parse(options.body));
      let response;
      try {
        response = await worker.fetch(new Request(url, { method: 'POST', headers: { origin, ...options.headers }, body: options.body }), env);
      } catch (error) {
        statuses.push(String(error));
        throw error;
      }
      statuses.push(response.status);
      return { status: response.status };
    }
  };
  runInNewContext(readFileSync(new URL('../public/pace.js', import.meta.url), 'utf8') +
    readFileSync(new URL('../public/maps.js', import.meta.url), 'utf8'), context);
  return { maps: window.MWPMaps, batches, statuses, listeners, setPerf(value) { window.MWPPerf = value; listeners.get('mwp:perf')?.(); }, advance(ms) { clock += ms; } };
}

test('performance settings survive collector, staging policy, Worker storage and report summary', async t => {
  const staging = readFileSync(new URL('../webflow/staging.js', import.meta.url), 'utf8');
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(schema);
  const d1 = sqliteD1(db);
  const historicalDay = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10);
  db.prepare('INSERT INTO totals (day, site, page, bp, kind, label, cell, count) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(historicalDay, 'mwp-staging', '/', 'desktop', 'pace-dwell', 'folio-exit-v1', 900, 7);
  const today = new Date().toISOString().slice(0, 10);
  const env = { MAPS_READ_TOKEN: token, DB: d1 };
  const report = async (page, from = today) => {
    const url = new URL('/v1/report', endpoint);
    url.search = new URLSearchParams({ site: 'mwp-staging', page, bp: 'desktop', from, to: today });
    const response = await worker.fetch(new Request(url, { headers: { origin, authorization: `Bearer ${token}` } }), env);
    assert.equal(response.status, 200);
    return (await response.json()).rows;
  };
  // The staging adapter enables performance reporting on exactly these policy pages.
  for (const page of ['/', '/estimate']) {
    const policy = JSON.parse(readFileSync(new URL('../webflow/sites.example.json', import.meta.url), 'utf8'))['mwp-staging'].pages[page];
    assert.equal(policy.performance, true);
    for (const [tier, fps, lite] of [['high', 60, false], ['mid', 30, false], ['low', 25, true], ['missing', undefined, false]]) {
      const perf = tier === 'missing' ? undefined : { tier: tier === 'low' ? 'low' : tier, input: 'pointer', fps };
      const client = browserCollector(page, perf, env, lite);
      client.maps.enablePerformanceReport(); // staging.js calls this for Home and Estimate
      client.maps.enablePacing(() => []);
      client.maps.setCollectionEnabled(true); // equivalent to the staging opt-in switch
      await client.maps.flush();
      assert.ok(client.statuses.every(status => status === 204), `${page} ${tier}: ${client.statuses}`);
      const ownBatch = client.batches[0];
      if (ownBatch) assert.match(ownBatch.batch, /^[a-f0-9]{32}$/);
      const beforeRetry = await report(page);
      if (ownBatch) {
        const retry = await worker.fetch(new Request(endpoint + '/v1/collect', { method: 'POST', headers: { origin }, body: JSON.stringify(ownBatch) }), env);
        assert.equal(retry.status, 204);
      }
      const saved = await report(page);
      assert.equal(saved.filter(row => row.kind === 'perf-profile').reduce((n, row) => n + row.count, 0), beforeRetry.filter(row => row.kind === 'perf-profile').reduce((n, row) => n + row.count, 0), `${page} ${tier}: ${JSON.stringify({ statuses: client.statuses, batch: ownBatch?.batch, before: beforeRetry, after: saved })}`);
      assert.deepEqual(saved, beforeRetry);
      assert.equal(saved.filter(row => row.kind.startsWith('pace-')).reduce((n, row) => n + row.count, 0), 0);
      client.maps.setCollectionEnabled(false);
    }
    const offUrl = new URL('https://madewithpixels-dev.webflow.io' + page);
    assert.equal(policy.performance, true);
    assert.equal(offUrl.origin, origin); // Ordinary page policy remains collection-opt-in at the loader.
    assert.equal((await report(page)).filter(row => row.kind === 'perf-profile').length, 4);
    const ordinary = browserCollector(page, { tier: 'high', input: 'pointer', fps: 60 }, env);
    ordinary.maps.enablePerformanceReport();
    await ordinary.maps.flush();
    assert.equal(ordinary.batches.length, 0);
    const changed = browserCollector(page, { tier: 'high', input: 'pointer', fps: 60 }, env);
    changed.maps.enablePerformanceReport();
    changed.maps.setCollectionEnabled(true);
    await changed.maps.flush();
    changed.setPerf({ tier: 'mid', input: 'pointer', fps: 30, reason: 'changed during pass' });
    await changed.maps.flush();
    const afterChange = await report(page);
    const settingsAfterChange = paceWindow.MWPScrollPace.summarizePerformance(afterChange);
    assert.equal(settingsAfterChange.reduce((sum, row) => sum + row.count, 0), 6);
    assert.ok(settingsAfterChange.some(row => /mid/.test(row.settings)));
    assert.doesNotMatch(JSON.stringify(changed.batches), /changed during pass/);
    changed.maps.setCollectionEnabled(false);
  }
  const historicalRows = await report('/', historicalDay);
  const historical = paceWindow.MWPScrollPace.summarize(historicalRows.filter(row => row.kind.startsWith('pace-')));
  assert.equal(historical[0].completed, 7);
  assert.equal(historical[0].group, 'pointer · high');
  assert.match(staging, /enablePerformanceReport/);
});

test('Worker D1 writes and deduplicates a full batch, then expires receipts without losing totals', async t => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(schema);

  const today = new Date().toISOString().slice(0, 10);
  const rows = ['move', 'click', 'hover'].flatMap(kind =>
    Array.from({ length: 192 }, (_, cell) => [kind, 'folio', cell, 1])
  ).slice(0, 499);
  rows.push(['sample', '', -1, 1]);
  const body = { site: 'mwp-staging', page: '/', bp: 'desktop', day: today, rows };
  const env = () => ({ MAPS_READ_TOKEN: token, DB: sqliteD1(db) });
  const collect = (batch, host = origin, options = {}) => worker.fetch(new Request(endpoint + '/v1/collect', {
    method: 'POST',
    headers: { origin: host },
    body: JSON.stringify({ ...body, ...options, batch: batch.repeat(32) })
  }), env());
  const reportUrl = new URL('/v1/report', endpoint);
  reportUrl.search = new URLSearchParams({ site: body.site, page: body.page, bp: body.bp, from: today, to: today });
  const report = (passcode = '') => worker.fetch(new Request(reportUrl, {
    headers: { origin, authorization: 'Bearer ' + passcode }
  }), env());

  assert.equal((await report()).status, 401);
  assert.equal((await collect('a', 'https://other.example')).status, 403);
  assert.equal((await collect('a', origin, { rows: [...rows, ['hover', 'folio', 191, 1]] })).status, 400);
  const preflight = await worker.fetch(new Request(reportUrl, { method: 'OPTIONS', headers: { origin } }), env());
  assert.equal(preflight.headers.get('access-control-allow-origin'), origin);

  const attempts = await Promise.all([collect('a'), collect('a'), collect('b')]);
  assert.deepEqual(attempts.map(response => response.status), [204, 204, 204]);
  const { rows: totals } = await (await report(token)).json();
  assert.equal(totals.length, 500);
  assert.ok(totals.every(row => row.count === 2));

  db.prepare('UPDATE batch_receipts SET received_at = 0 WHERE batch = ?').run('a'.repeat(32));
  await worker.scheduled({ scheduledTime: Date.now() }, env());
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM batch_receipts').get().count, 1);
  assert.deepEqual((await (await report(token)).json()).rows, totals);
});

test('live collection needs the exact enable flag, a distinct reader and the approved origin and page', async t => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(schema);
  const livePasscode = 'test-only-live-reader-passcode';
  const stagingPasscode = 'test-only-staging-reader-passcode';
  const liveHosts = ['https://madewithpixels.co.uk', 'https://www.madewithpixels.co.uk'];
  const env = {
    DB: sqliteD1(db), MAPS_READ_TOKEN: token, MAPS_LIVE_READ_TOKEN: livePasscode,
    MAPS_SITE_READERS: JSON.stringify({ 'mwp-staging': stagingPasscode })
  };
  const day = new Date().toISOString().slice(0, 10);
  const active = { ...env, MAPS_ENABLE_MWP_LIVE: 'true' };
  const collect = (host, site, page, settings) => worker.fetch(new Request(endpoint + '/v1/collect', {
    method: 'POST', headers: { origin: host },
    body: JSON.stringify({ site, page, bp: 'desktop', day, batch: 'a'.repeat(32), rows: [['sample', '', -1, 1]] })
  }), settings);

  assert.equal((await collect(liveHosts[0], 'mwp-live', '/', env)).status, 403);
  for (const invalid of [undefined, 'short', token, stagingPasscode]) {
    const settings = { ...active, MAPS_LIVE_READ_TOKEN: invalid };
    assert.equal((await collect(liveHosts[0], 'mwp-live', '/', settings)).status, 403);
    assert.equal((await collect(origin, 'mwp-staging', '/', settings)).status, 204);
  }
  assert.equal((await collect('https://other.example', 'mwp-live', '/', active)).status, 403);
  assert.equal((await collect(origin, 'mwp-live', '/', active)).status, 403);
  assert.equal((await collect(liveHosts[0], 'mwp-staging', '/', active)).status, 403);
  assert.equal((await collect(liveHosts[0], 'mwp-live', '/portfolio/ohm', active)).status, 400);
  for (const host of liveHosts) {
    const response = await collect(host, 'mwp-live', '/', active);
    assert.equal(response.status, 204);
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), host);
  }
  const query = new URLSearchParams({ site: 'mwp-live', page: '/', bp: 'desktop', from: day, to: day });
  const report = (passcode, filters = query) => worker.fetch(new Request(endpoint + '/v1/report?' + filters, {
    headers: { origin: liveHosts[0], authorization: `Bearer ${passcode}` }
  }), active);
  const read = await report(livePasscode);
  assert.equal(read.status, 200);
  assert.deepEqual((await read.json()).rows, [{ kind: 'sample', label: '', cell: -1, count: 1 }]);
  assert.equal((await report(stagingPasscode)).status, 401);
  query.set('site', 'mwp-staging');
  assert.equal((await report(livePasscode)).status, 401);
});

test('scheduled maintenance expires live UTC totals at 365 days with an indexed lookup', async t => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(schema);
  const insert = db.prepare(`INSERT INTO totals (site, page, bp, day, kind, label, cell, count)
    VALUES (?, ?, ?, ?, 'sample', '', -1, 1)`);
  insert.run('mwp-live', '/', 'desktop', '2025-12-24');
  insert.run('mwp-live', '/estimate', 'mobile', '2025-12-25');
  insert.run('mwp-live', '/', 'tablet', '2025-12-26');
  insert.run('mwp-live', '/estimate', 'mobile-landscape', '2026-12-25');
  insert.run('mwp-staging', '/', 'desktop', '2025-12-24');
  const plan = db.prepare('EXPLAIN QUERY PLAN ' + EXPIRE_LIVE_TOTALS_SQL).all('2025-12-25');
  assert.match(plan[0].detail, /SEARCH .* USING INDEX totals_mwp_live_day \(day</);

  const controller = { scheduledTime: Date.parse('2026-12-25T03:17:00Z') };
  const env = { DB: sqliteD1(db) };
  await worker.scheduled(controller, env);
  await worker.scheduled(controller, env);
  const kept = db.prepare('SELECT site, day FROM totals ORDER BY site, day').all();
  assert.deepEqual(kept.map(row => [row.site, row.day]), [
    ['mwp-live', '2025-12-26'], ['mwp-live', '2026-12-25'], ['mwp-staging', '2025-12-24']
  ]);
});

test('Worker server reader can only read its approved site without browser origin access', async t => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(schema);
  const credential = randomBytes(32).toString('base64url');
  const env = {
    MAPS_READ_TOKEN: token,
    MAPS_SERVER_READERS: JSON.stringify({ [credential]: ['mwp-staging'] }),
    DB: sqliteD1(db)
  };
  const today = new Date().toISOString().slice(0, 10);
  const query = new URLSearchParams({ site: 'mwp-staging', page: '/', bp: 'desktop', from: today, to: today });
  const read = (authorization, host) => worker.fetch(new Request(endpoint + '/v1/report?' + query, {
    headers: { ...(authorization ? { authorization: 'Bearer ' + authorization } : {}), ...(host ? { origin: host } : {}) }
  }), env);
  assert.equal((await read(credential)).status, 200);
  assert.deepEqual(await (await read(credential)).json(), { rows: [] });
  assert.equal((await read(credential)).headers.get('cache-control'), 'no-store');
  assert.equal((await read()).status, 401);
  assert.equal((await read('wrong')).status, 401);
  assert.equal((await read(credential, origin)).status, 401);
  const otherSite = new URL(endpoint + '/v1/report?' + new URLSearchParams({ ...Object.fromEntries(query), site: 'qa-main' }));
  assert.equal((await worker.fetch(new Request(otherSite, { headers: { authorization: 'Bearer ' + credential } }), env)).status, 403);

  const collection = await worker.fetch(new Request(endpoint + '/v1/collect', {
    method: 'POST', headers: { origin, authorization: 'Bearer ' + credential, 'content-type': 'application/json' },
    body: JSON.stringify({ site: 'mwp-staging', page: '/', bp: 'desktop', day: today, batch: 'a'.repeat(32), rows: [['sample', '', -1, 1]] })
  }), env);
  assert.equal(collection.status, 403);
  const pairing = await worker.fetch(new Request(endpoint + '/v1/pin-pair', {
    method: 'POST', headers: { origin, authorization: 'Bearer ' + credential, 'content-type': 'application/json' },
    body: JSON.stringify({ site: 'mwp-staging', pin: '074268' })
  }), env);
  assert.equal(pairing.status, 401);
  const otherOperation = await worker.fetch(new Request(endpoint + '/v1/report?' + query, {
    method: 'POST', headers: { authorization: 'Bearer ' + credential }
  }), env);
  assert.equal(otherOperation.status, 405);
});

test('a paired browser can use its PIN, while the passcode can reset a locked pairing', async t => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(schema);
  const site = 'mwp-staging';
  const reader = 'test-mwp-specific-passcode';
  const env = { MAPS_READ_TOKEN: token, MAPS_SITE_READERS: JSON.stringify({ [site]: reader }), DB: sqliteD1(db) };
  const pin = '074268';
  const post = (route, body, auth, host = origin) => worker.fetch(new Request(endpoint + '/v1/' + route, {
    method: 'POST',
    headers: { origin: host, ...(auth ? { Authorization: 'Bearer ' + auth } : {}) },
    body: JSON.stringify({ site, ...body })
  }), env);
  const today = new Date().toISOString().slice(0, 10);
  const params = new URLSearchParams({ site, page: '/', bp: 'desktop', from: today, to: today });
  const report = (auth, host = origin) => worker.fetch(new Request(endpoint + '/v1/report?' + params, {
    headers: { origin: host, Authorization: 'Bearer ' + auth }
  }), env);

  assert.equal((await report(pin)).status, 401);
  assert.equal((await post('pin-pair', { pin })).status, 401);
  assert.equal((await post('pin-pair', { pin }, token, 'https://example.org')).status, 403);
  assert.equal((await post('pin-pair', { pin: '123456' }, token)).status, 400);
  assert.equal((await post('pin-pair', { pin: '74268\n' }, token)).status, 400);
  const preflight = await worker.fetch(new Request(endpoint + '/v1/pin-pair', { method: 'OPTIONS', headers: { origin } }), env);
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), origin);
  assert.equal((await report(reader, 'https://example.org')).status, 401);
  assert.equal((await (await report(reader)).json()).pinPairing, true);
  const paired = await post('pin-pair', { pin }, reader);
  assert.equal(paired.status, 200);
  assert.equal(paired.headers.get('Cache-Control'), 'no-store');
  const { device } = await paired.json();
  assert.match(device, /^[a-f0-9]{64}$/);
  const stored = db.prepare('SELECT device_hash, pin_tag FROM reader_devices').get();
  assert.notEqual(stored.device_hash, device);
  assert.match(stored.pin_tag, /^[a-f0-9]{64}$/);
  assert.equal((await post('pin-unlock', { pin, device: 'a'.repeat(64) })).status, 429);

  assert.equal((await post('pin-unlock', { pin: '924186', device })).status, 401);
  const unlocked = await post('pin-unlock', { pin, device });
  assert.equal(unlocked.status, 200);
  const { token: session } = await unlocked.json();
  assert.equal(db.prepare('SELECT attempts FROM reader_devices').get().attempts, 0);
  assert.equal((await report(session)).status, 200);
  assert.equal((await report(session, 'https://example.org')).status, 401);
  assert.equal((await post('pin-pair', { pin, device }, session)).status, 401);
  assert.equal(await createReaderPins(env.DB, token).accepts(
    'Bearer ' + session, site, origin, Number(session.split('.')[2])
  ), false);

  const failed = await Promise.all(Array.from({ length: 8 }, () => post('pin-unlock', { pin: '924186', device })));
  assert.equal(failed.filter(response => response.status === 401).length, 4);
  assert.equal(failed.filter(response => response.status === 429).length, 4);
  assert.equal((await post('pin-unlock', { pin, device })).status, 429);
  assert.equal((await report(token)).status, 200);
  const reset = await post('pin-pair', { pin: '825460', device }, token);
  assert.equal(reset.status, 200);
  assert.equal((await report(session)).status, 401);
  const { device: replacement } = await reset.json();
  assert.equal((await post('pin-unlock', { pin: '825460', device: replacement })).status, 200);
});
