import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import worker from '../worker.mjs';

const origin = 'https://madewithpixels-dev.webflow.io';
const endpoint = 'https://maps.example.org';
const token = 'test-private-reader-token';
const schema = readFileSync(new URL('../migrations/0001_interaction_maps.sql', import.meta.url), 'utf8');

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
