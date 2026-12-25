import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes } from 'node:crypto';
import { sqliteD1 } from './sqlite-d1.mjs';
import worker from '../worker.mjs';

const origin = 'https://madewithpixels-dev.webflow.io';
const token = randomBytes(24).toString('hex');
const today = new Date().toISOString().slice(0, 10);
const schema = await Promise.all(['0001_interaction_maps.sql', '0002_reader_devices.sql']
  .map(file => readFile(new URL('../migrations/' + file, import.meta.url), 'utf8')));
const maintenance = await readFile(new URL('maintenance-preview.sql', import.meta.url), 'utf8');
const directory = await mkdtemp(join(tmpdir(), 'maps-recovery-'));
const db = new DatabaseSync(':memory:');
const oldEnough = new Date(Date.now() - 200 * 86400000).toISOString().slice(0, 10);
const report = '/v1/report?' + new URLSearchParams({
  site: 'mwp-staging', page: '/', bp: 'desktop', from: today, to: today
});
const request = (database, path, init = {}) => worker.fetch(new Request('https://maps.invalid' + path, {
  ...init,
  headers: { origin, authorization: 'Bearer ' + token }
}), { DB: sqliteD1(database), MAPS_READ_TOKEN: token });
try {
  db.exec(schema.join('\n'));
  db.prepare('INSERT INTO totals VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(oldEnough, 'mwp-staging', '/', 'desktop', 'sample', '', -1, 14);
  db.prepare('INSERT INTO batch_receipts VALUES (?, ?, ?, ?)').run('mwp-staging', 'old', 'old', Date.now() - 10 * 86400000);
  db.prepare('INSERT INTO reader_devices VALUES (?, ?, ?, ?, ?, ?)').run('old', 'mwp-staging', origin, 'fixture', 0, Date.now() - 1000);
  const batches = [1, 25, 192].map(size => {
    const rows = Array.from({ length: size }, (_, cell) => ['click', 'folio', cell, 1]);
    return JSON.stringify({ site: 'mwp-staging', page: '/', bp: 'desktop', day: today, batch: randomBytes(16).toString('hex'), rows });
  });
  const changes = db.prepare('SELECT total_changes() AS count');
  for (const [index, body] of batches.entries()) {
    const before = changes.get().count;
    const response = await request(db, '/v1/collect', { method: 'POST', body });
    assert.equal(response.status, 204);
    const after = changes.get().count;
    assert.equal(after - before, [2, 26, 193][index]);
    const replay = await request(db, '/v1/collect', { method: 'POST', body });
    assert.equal(replay.status, 204);
    assert.equal(changes.get().count, after);
    console.log(JSON.stringify({ bytes: Buffer.byteLength(body), acceptedRows: after - before - 1, sqliteChanges: after - before, replayChanges: 0 }));
  }
  const initial = await request(db, report);
  assert.equal(initial.status, 200);
  const saved = await initial.json();
  assert.equal(saved.rows.length, 192);
  assert.equal(saved.rows[0].count, 3);

  const beforePreview = changes.get().count;
  const plan = db.prepare(maintenance).all();
  assert.deepEqual(plan.map(row => row.eligible_rows), [1, 1, 1, 1, 0]);
  assert.equal(changes.get().count, beforePreview);
  console.log(JSON.stringify({ reportRowsReturned: saved.rows.length, maintenancePreview: plan }));

  const exportPath = join(directory, 'known-good.sqlite');
  db.prepare('VACUUM INTO ?').run(exportPath);
  db.exec('ALTER TABLE totals RENAME TO broken_totals');
  const failed = await request(db, report);
  assert.equal(failed.status, 500);
  assert.deepEqual(await failed.json(), { error: 'Request failed' });
  const restored = new DatabaseSync(exportPath);
  try {
    const afterRestore = await request(restored, report);
    assert.equal(afterRestore.status, 200);
    assert.deepEqual(await afterRestore.json(), saved);
  } finally {
    restored.close();
  }
  console.log('PASS disposable SQLite export, simulated incompatible schema, and identical Worker report after restore');
} finally {
  db.close();
  await rm(directory, { recursive: true, force: true });
}
