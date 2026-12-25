import { createMapsHandler, REPORT_SQL } from './maps-api.mjs';
import { createReaderPins } from './reader-pins.mjs';
import sites from './webflow/sites.example.json' with { type: 'json' };

const RECEIPT_RETENTION_MS = 9 * 24 * 60 * 60 * 1000;
const LIVE_TOTAL_RETENTION_MS = 365 * 24 * 60 * 60 * 1000;
export const EXPIRE_LIVE_TOTALS_SQL = `
  DELETE FROM totals INDEXED BY totals_mwp_live_day WHERE site = 'mwp-live' AND day <= ?
`;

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
      const readerPasscodes = JSON.parse(env.MAPS_SITE_READERS || '{}');
      const serverReaders = JSON.parse(env.MAPS_SERVER_READERS || '{}');
      const livePasscode = env.MAPS_LIVE_READ_TOKEN;
      const liveEnabled = env.MAPS_ENABLE_MWP_LIVE === 'true' && sites['mwp-staging'] &&
        readerPasscodes && typeof readerPasscodes === 'object' && !Array.isArray(readerPasscodes) &&
        typeof livePasscode === 'string' &&
        livePasscode.length >= 16 && livePasscode !== env.MAPS_READ_TOKEN &&
        !Object.values(readerPasscodes).includes(livePasscode) && !Object.hasOwn(serverReaders, livePasscode);
      const activeSites = { ...sites };
      if (liveEnabled) {
        const { pages } = sites['mwp-staging'];
        activeSites['mwp-live'] = {
          origins: ['https://madewithpixels.co.uk', 'https://www.madewithpixels.co.uk'],
          pages: { '/': pages['/'], '/estimate': pages['/estimate'] }
        };
        readerPasscodes['mwp-live'] = livePasscode;
      }
      return createMapsHandler({
        sites: activeSites, token: env.MAPS_READ_TOKEN, readerPasscodes, serverReaders,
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
    const cutoff = new Date(controller.scheduledTime - LIVE_TOTAL_RETENTION_MS).toISOString().slice(0, 10);
    await Promise.all([
      env.DB.prepare('DELETE FROM batch_receipts WHERE received_at <= ?')
        .bind(controller.scheduledTime - RECEIPT_RETENTION_MS).run(),
      env.DB.prepare('DELETE FROM reader_devices WHERE expires_at <= ?').bind(controller.scheduledTime).run(),
      env.DB.prepare(EXPIRE_LIVE_TOTALS_SQL).bind(cutoff).run()
    ]);
  }
};
