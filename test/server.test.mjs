import assert from 'node:assert/strict';
import { EventEmitter, once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';
import { createMapsServer, demoSite } from '../server.mjs';

const token = 'test-private-reader-token';
const origin = 'https://example.org';
const today = '2026-12-01';
const sites = { demo: { ...demoSite, origins: [origin] } };
const makeServer = options => createMapsServer({ sites, token, now: () => new Date(today), ...options });
const auth = { authorization: 'Bearer ' + token };
const report = '/v1/report?site=demo&page=%2F&bp=desktop&from=' + today + '&to=' + today;

async function request(server, method, url, headers = {}, body) {
  const req = Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []);
  Object.assign(req, { method, url, headers });
  const res = new EventEmitter();
  const response = { headers: {} };
  Object.assign(res, {
    setHeader(name, value) { response.headers[name] = value; },
    writeHead(status, values = {}) {
      this.headersSent = true;
      response.status = status;
      Object.assign(response.headers, values);
    },
    end(body) {
      response.body = body ? JSON.parse(body) : undefined;
      this.emit('finish');
    }
  });
  const done = once(res, 'finish');
  server.emit('request', req, res);
  await done;
  return response;
}

function batch(n, rows, options = {}) {
  return { site: 'demo', page: '/', bp: 'desktop', day: today, batch: String(n).padStart(32, '0'), rows, ...options };
}

test('read token, preflight, and bounded UTC report filters', async t => {
  const server = makeServer();
  t.after(() => server.close());
  assert.equal((await request(server, 'GET', report)).status, 401);
  assert.equal((await request(server, 'GET', report, { authorization: 'Bearer wrong' })).status, 401);
  assert.equal((await request(server, 'GET', report.replace(today, '2026-02-30'), auth)).status, 400);
  assert.equal((await request(server, 'GET', report.replace(today, '2026-01-01'), auth)).status, 400);
  const preflight = await request(server, 'OPTIONS', '/v1/report', { origin });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers['access-control-allow-origin'], origin);
  assert.equal(preflight.headers['access-control-allow-headers'], 'Authorization, Content-Type');
  assert.equal((await request(server, 'GET', report, auth)).headers['cache-control'], 'no-store');
});

test('aggregates retries once, validates inputs and separates dates and breakpoints', async t => {
  const server = makeServer();
  t.after(() => server.close());
  const write = (body, host = origin) => request(server, 'POST', '/v1/collect', { origin: host }, body);
  const rows = [['sample', '', -1, 1], ['move', 'folio', 18, 1], ['click', 'project-halstead', -1, 3]];
  assert.equal((await write(batch(1, rows))).status, 204);
  assert.equal((await write(batch(1, rows))).status, 204);
  assert.equal((await write(batch(2, rows, { bp: 'mobile' }))).status, 204);
  assert.equal((await write(batch(3, rows, { day: '2026-11-30' }))).status, 204);
  assert.equal((await write(batch(4, [['move', 'folio', 18, 2]]))).status, 400);
  assert.equal((await write(batch(5, [['click', 'form-value', -1, 1]]))).status, 400);
  assert.equal((await write(batch(6, [['click', 'folio', 192, 1]]))).status, 400);
  assert.equal((await write(batch(7, rows, { page: '/?q=secret#value' }))).status, 400);
  assert.equal((await write(batch(8, rows), 'https://other.example')).status, 403);
  assert.equal((await write(batch(9, [rows[0], rows[0]]))).status, 400);
  const response = await request(server, 'GET', report, auth);
  assert.deepEqual(response.body.rows, [
    { kind: 'click', label: 'project-halstead', cell: -1, count: 3 },
    { kind: 'move', label: 'folio', cell: 18, count: 1 },
    { kind: 'sample', label: '', cell: -1, count: 1 }
  ]);
});

test('daily counts survive a restart', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'mwp-counts-'));
  const file = join(directory, 'data.sqlite');
  try {
    const first = makeServer({ file });
    try {
      const result = await request(first, 'POST', '/v1/collect', { origin }, batch(1, [['sample', '', -1, 1]]));
      assert.equal(result.status, 204);
    } finally { await new Promise(resolve => first.close(resolve)); }
    const second = makeServer({ file });
    try {
      const result = await request(second, 'GET', report, auth);
      assert.equal(result.body.rows[0].count, 1);
    } finally { await new Promise(resolve => second.close(resolve)); }
  } finally { rmSync(directory, { recursive: true, force: true }); }
});
