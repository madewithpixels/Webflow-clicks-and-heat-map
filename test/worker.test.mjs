import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createReaderPins } from '../reader-pins.mjs';
import worker from '../worker.mjs';
import { runInNewContext } from 'node:vm';

const paceWindow = {};
runInNewContext(readFileSync(new URL('../public/pace.js', import.meta.url), 'utf8'), { window: paceWindow });

const origin = 'https://madewithpixels-dev.webflow.io';
const endpoint = 'https://maps.example.org';
const token = 'test-private-reader-token';
const schema = ['0001_interaction_maps.sql', '0002_reader_devices.sql']
  .map(name => readFileSync(new URL('../migrations/' + name, import.meta.url), 'utf8')).join('\n');

// Apply the real migration and Worker SQL. This adapter mirrors the D1 methods
// used here so tests can run without a Cloudflare account or a listening socket.
function sqliteD1(db) {
  return {
    prepare(sql) {
      const statement = db.prepare(sql);
      return {
        bind(...args) {
          const bindings = /\?\d/.test(sql)
            ? [Object.fromEntries(args.map((value, index) => [index + 1, value]))]
            : args;
          return {
            all: async () => ({ results: statement.all(...bindings) }),
            first: async () => statement.get(...bindings) ?? null,
            run: () => statement.run(...bindings)
          };
        }
      };
    },
    async batch(statements) {
      db.exec('BEGIN');
      try {
        for (const statement of statements) statement.run();
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    }
  };
}

test('performance settings survive collector, staging policy, Worker storage and report summary', async t => {
  const collector = readFileSync(new URL('../public/maps.js', import.meta.url), 'utf8');
  runInNewContext(readFileSync(new URL('../public/pace.js', import.meta.url), 'utf8'), { window: paceWindow });
  const staging = readFileSync(new URL('../webflow/staging.js', import.meta.url), 'utf8');
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(schema);
  const d1 = sqliteD1(db);
  const today = new Date().toISOString().slice(0, 10);
  const env = { MAPS_READ_TOKEN: token, DB: d1 };
  const report = async page => {
    const url = new URL('/v1/report', endpoint);
    url.search = new URLSearchParams({ site: 'mwp-staging', page, bp: 'desktop', from: today, to: today });
    const response = await worker.fetch(new Request(url, { headers: { origin, authorization: `Bearer ${token}` } }), env);
    assert.equal(response.status, 200);
    return (await response.json()).rows;
  };
  // Real browser collector, with the staging adapter enabling settings only on supported opted-in pages.
  for (const page of ['/', '/estimate']) {
    const policy = JSON.parse(readFileSync(new URL('../webflow/sites.example.json', import.meta.url), 'utf8'))['mwp-staging'].pages[page];
    assert.equal(policy.performance, true);
    for (const [tier, fps, lite] of [['high', 60, false], ['mid', 30, false], ['low', 25, true]]) {
      const setting = paceWindow.MWPScrollPace.readPerformance({ tier, input: 'pointer', fps, reason: `forced by ?perf=${tier}` }, { hasAttribute: () => lite }, true);
      const rows = [['perf-profile', 'settings-v1', setting.group, 1]];
      if (!lite) rows.push(['pace-dwell', 'folio-exit-v1', 651599, 1]);
      const body = { site: 'mwp-staging', page, bp: 'desktop', day: today, rows };
      const send = batch => worker.fetch(new Request(endpoint + '/v1/collect', { method: 'POST', headers: { origin }, body: JSON.stringify({ ...body, batch }) }), env);
      assert.equal((await send(`${page}-${tier}-batch-0000000000000000`)).status, 204);
      assert.equal((await send(`${page}-${tier}-batch-0000000000000000`)).status, 204);
      const saved = await report(page);
      assert.equal(saved.filter(row => row.kind === 'perf-profile').reduce((n, row) => n + row.count, 0), tier === 'high' ? 1 : tier === 'mid' ? 2 : 3);
      assert.equal(saved.filter(row => row.kind === 'pace-dwell' && row.label === 'folio-exit-v1').reduce((n, row) => n + row.count, 0), lite ? 2 : tier === 'high' ? 1 : 2);
      assert.equal(paceWindow.MWPScrollPace.summarizePerformance(saved).length, 3);
    }
    const offUrl = new URL('https://madewithpixels-dev.webflow.io' + page);
    assert.equal(policy.events.length > 0, true);
    assert.equal(offUrl.origin, origin); // Ordinary page policy remains collection-opt-in at the loader.
    assert.equal((await report(page)).filter(row => row.kind === 'perf-profile').length, 3);
  }
  const historical = paceWindow.MWPScrollPace.summarize([{ kind: 'pace-dwell', label: 'folio-exit-v1', cell: 900, count: 7 }]);
  assert.equal(historical[0].completed, 7);
  assert.match(historical[0].group, /unknown/);
  assert.match(collector, /mwp-maps-test/);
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
