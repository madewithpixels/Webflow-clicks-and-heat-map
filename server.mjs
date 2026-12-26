import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { createMapsHandler, REPORT_SQL } from './maps-api.mjs';
import { seed } from './demo/seed.mjs';

const FILES = new Map([
  ['/maps.js', ['public/maps.js', 'text/javascript']],
  ['/webflow/staging.js', ['webflow/staging.js', 'text/javascript']],
  ['/', ['demo/index.html', 'text/html']],
  ['/demo.css', ['demo/demo.css', 'text/css']],
  ['/demo.js', ['demo/demo.js', 'text/javascript']],
  ['/visitor-choice.mjs', ['demo/visitor-choice.mjs', 'text/javascript']],
  ['/journey-demo', ['demo/journey.html', 'text/html']],
  ['/journey-demo.css', ['demo/journey.css', 'text/css']],
  ['/journey-demo.js', ['demo/journey.js', 'text/javascript']]
]);

function dailyStore(file) {
  if (file !== ':memory:') mkdirSync(dirname(resolve(file)), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS totals (
      day TEXT, site TEXT, page TEXT, bp TEXT, kind TEXT, label TEXT,
      cell INTEGER, count INTEGER,
      PRIMARY KEY (site, page, bp, day, kind, label, cell)
    ) WITHOUT ROWID;
  `);
  const upsert = db.prepare(`
    INSERT INTO totals VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT DO UPDATE SET count = count + excluded.count
  `);
  const query = db.prepare(REPORT_SQL);
  return {
    add(day, site, page, bp, rows) {
      db.exec('BEGIN IMMEDIATE');
      try {
        for (const row of rows) upsert.run(day, site, page, bp, ...row);
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
    read: (...keys) => query.all(...keys),
    close: () => db.close()
  };
}

export function createMapsServer({ sites, token, readerPasscodes, serverReaders, file = ':memory:', demo = false, now = () => new Date() }) {
  if (typeof token !== 'string' || token.length < 16) throw new Error('Set MAPS_READ_TOKEN to at least 16 characters.');
  const store = dailyStore(file);
  if (demo) seed(store, now());
  const receipts = new Map();
  const handle = createMapsHandler({
    sites, token, readerPasscodes, serverReaders, now,
    store: {
      add(day, site, page, bp, rows, batch, time) {
        const key = site + ':' + batch;
        while (receipts.size) {
          const oldest = receipts.keys().next().value;
          if (receipts.get(oldest) > +time - 86400000 && receipts.size < 50000) break;
          receipts.delete(oldest);
        }
        if (!receipts.has(key)) {
          store.add(day, site, page, bp, rows);
          receipts.set(key, +time);
        }
      },
      read: store.read
    }
  });
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const route = url.pathname;
      if (req.method === 'GET' && FILES.has(route) && (demo || route === '/maps.js' || route === '/webflow/staging.js')) {
        const [path, type] = FILES.get(route);
        res.writeHead(200, {
          'Content-Type': type + '; charset=utf-8',
          'Cache-Control': 'no-cache',
          'Referrer-Policy': 'no-referrer',
          'X-Content-Type-Options': 'nosniff'
        });
        if (route === '/maps.js') res.write(readFileSync(new URL('public/pace.js', import.meta.url)));
        if (route === '/maps.js') res.write(readFileSync(new URL('public/compare.js', import.meta.url)));
        return res.end(readFileSync(new URL(path, import.meta.url)));
      }
      const response = await handle({
        url, method: req.method, headers: new Headers(req.headers),
        body: req.method === 'POST' ? Readable.toWeb(req) : null
      });
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(await response.text());
    } catch (error) {
      console.error('Maps request failed.');
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ error: 'Request failed' }));
      } else res.end();
    }
  });
  server.on('close', () => store.close());
  return server;
}

export const demoSite = {
  pages: {
    '/': {
      zones: ['folio', 'estimate'],
      states: ['project', 'scope', 'timing', 'result'],
      scroll: { sections: ['folio'] },
      pace: ['folio-demo-v1'],
      performance: true,
      colourScheme: true,
      feedback: { 'work-relevance': ['yes', 'partly', 'no'] },
      events: {
        'repeat-click': ['project-halstead'],
        'no-response': ['project-halstead'],
        click: ['project-halstead', 'project-voice-focus', 'project-farmer-norton', 'estimate-open', 'estimate-next', 'estimate-back', 'estimate-restart'],
        dwell: ['estimate-open'],
        preview: ['project-halstead', 'project-voice-focus', 'project-farmer-norton'],
        reach: ['project', 'scope', 'timing', 'result'],
        advance: ['project', 'scope', 'timing']
      }
    }
  }
};

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const demo = process.argv.includes('--demo');
  const port = Number(process.env.PORT || 4173);
  const host = process.env.HOST || '127.0.0.1';
  const sites = demo
    ? { demo: { ...demoSite, origins: [`http://127.0.0.1:${port}`, `http://localhost:${port}`] } }
    : JSON.parse(readFileSync(process.env.MAPS_CONFIG || 'webflow/sites.example.json', 'utf8'));
  const token = demo ? 'mwp-demo-overlay' : process.env.MAPS_READ_TOKEN;
  const file = demo ? ':memory:' : process.env.MAPS_DB || '.maps/counts.sqlite';
  const readerPasscodes = JSON.parse(process.env.MAPS_SITE_READERS || '{}');
  const serverReaders = demo ? {} : JSON.parse(process.env.MAPS_SERVER_READERS || '{}');
  createMapsServer({ sites, token, readerPasscodes, serverReaders, file, demo }).listen(port, host, () => {
    console.log(`Interaction Maps listening on http://${host}:${port}`);
  });
}
