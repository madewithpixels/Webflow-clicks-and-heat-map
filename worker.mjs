import { createMapsHandler, REPORT_SQL } from './maps-api.mjs';
import { createReaderPins } from './reader-pins.mjs';
import sites from './webflow/sites.example.json' with { type: 'json' };

const RECEIPT_RETENTION_MS = 9 * 24 * 60 * 60 * 1000;

function d1Store(db) {
  return {
    async add(day, site, page, bp, rows, batch, time) {
      const writeKey = crypto.randomUUID();
      // Only the invocation that inserted the receipt can change the totals.
      // D1 commits both statements in one transaction, even for a large batch.
      await db.batch([
        db.prepare(`
          INSERT INTO batch_receipts (site, batch, write_key, received_at)
          VALUES (?1, ?2, ?3, ?4)
          ON CONFLICT (site, batch) DO NOTHING
        `).bind(site, batch, writeKey, +time),
        db.prepare(`
          INSERT INTO totals (day, site, page, bp, kind, label, cell, count)
          SELECT ?1, ?2, ?3, ?4,
                 value ->> 0, value ->> 1, value ->> 2, value ->> 3
          FROM json_each(?5)
          WHERE EXISTS (
            SELECT 1 FROM batch_receipts WHERE site = ?2 AND batch = ?6 AND write_key = ?7
          )
          ON CONFLICT DO UPDATE SET count = count + excluded.count
        `).bind(day, site, page, bp, JSON.stringify(rows), batch, writeKey)
      ]);
    },
    async read(site, page, bp, from, to) {
      const { results } = await db.prepare(REPORT_SQL).bind(site, page, bp, from, to).all();
      return results;
    }
  };
}

export default {
  fetch(request, env) {
    if (!env.MAPS_READ_TOKEN || env.MAPS_READ_TOKEN.length < 16) {
      return Response.json({ error: 'Maps service is not configured' }, {
        status: 503,
        headers: { 'Cache-Control': 'no-store' }
      });
    }
    try {
      return createMapsHandler({
        sites, token: env.MAPS_READ_TOKEN, readerPasscodes: JSON.parse(env.MAPS_SITE_READERS || '{}'),
        serverReaders: JSON.parse(env.MAPS_SERVER_READERS || '{}'),
        store: d1Store(env.DB), pins: createReaderPins(env.DB, env.MAPS_READ_TOKEN)
      })(request);
    } catch {
      return Response.json({ error: 'Maps service is not configured' }, {
        status: 503,
        headers: { 'Cache-Control': 'no-store' }
      });
    }
  },
  async scheduled(controller, env) {
    await Promise.all([
      env.DB.prepare('DELETE FROM batch_receipts WHERE received_at <= ?')
        .bind(controller.scheduledTime - RECEIPT_RETENTION_MS).run(),
      env.DB.prepare('DELETE FROM reader_devices WHERE expires_at <= ?').bind(controller.scheduledTime).run()
    ]);
  }
};
