import { timingSafeEqual } from 'node:crypto';

const KEY = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const BREAKPOINTS = new Set(['desktop', 'tablet', 'mobile-landscape', 'mobile']);
const MAPS = new Set(['click', 'move', 'hover']);
const EVENTS = new Set(['click', 'dwell', 'preview', 'reach', 'advance']);
const DAY = 86400000;
const MAX_BODY = 32000;

export const REPORT_SQL = `
  SELECT kind, label, cell, SUM(count) AS count FROM totals
  WHERE site = ? AND page = ? AND bp = ? AND day BETWEEN ? AND ?
  GROUP BY kind, label, cell ORDER BY kind, label, cell
`;

function validDate(date) {
  return /^\d{4}-\d\d-\d\d$/.test(date || '') &&
    !Number.isNaN(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;
}

function validRows(rows, policy) {
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > 500) return false;
  const keys = new Set();
  return rows.every((row) => {
    if (!Array.isArray(row) || row.length !== 4) return false;
    const [kind, label, cell, count] = row;
    if (typeof kind !== 'string' || typeof label !== 'string' ||
        !Number.isInteger(cell) || !Number.isInteger(count) || count < 1 || count > 1000) return false;
    const key = JSON.stringify([kind, label, cell]);
    if (keys.has(key)) return false;
    keys.add(key);
    if (kind === 'sample') return label === '' && cell === -1 && count === 1;
    if (!KEY.test(label)) return false;
    if (MAPS.has(kind) && cell >= 0 && cell < 192) {
      return (kind !== 'move' || count === 1) && policy.zones.includes(label);
    }
    return cell === -1 && EVENTS.has(kind) && policy.events[kind]?.includes(label);
  });
}

function json(status, data, headers) {
  headers.set('Content-Type', 'application/json; charset=utf-8');
  return new Response(JSON.stringify(data), { status, headers });
}

async function readBatch(request) {
  if (!request.body || Number(request.headers.get('Content-Length')) > MAX_BODY) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let body = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY) return null;
      body += decoder.decode(value, { stream: true });
    }
    return JSON.parse(body + decoder.decode());
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

export function createMapsHandler({ sites, token, store, now = () => new Date() }) {
  if (typeof token !== 'string' || token.length < 16) throw new Error('Set MAPS_READ_TOKEN to at least 16 characters.');
  const encoder = new TextEncoder();
  const expected = encoder.encode('Bearer ' + token);
  const allowedOrigins = new Set(Object.values(sites).flatMap(site => site.origins));

  return async function handleMapsRequest(request) {
    const url = new URL(request.url);
    const route = url.pathname;
    const headers = new Headers({
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff'
    });
    if (route !== '/v1/collect' && route !== '/v1/report') return json(404, { error: 'Not found' }, headers);

    const origin = request.headers.get('Origin');
    headers.set('Vary', 'Origin');
    if (allowedOrigins.has(origin)) headers.set('Access-Control-Allow-Origin', origin);
    if (request.method === 'OPTIONS' && allowedOrigins.has(origin)) {
      headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      headers.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      headers.set('Access-Control-Max-Age', '300');
      return new Response(null, { status: 204, headers });
    }

    try {
      if (route === '/v1/collect' && request.method === 'POST') {
        if (!allowedOrigins.has(origin)) return json(403, { error: 'Origin denied' }, headers);
        const body = await readBatch(request);
        const { site, page, bp, day, batch, rows } = body || {};
        const policy = typeof site === 'string' && typeof page === 'string' && Object.hasOwn(sites, site)
          && Object.hasOwn(sites[site].pages, page) && sites[site].pages[page];
        const time = now();
        const today = Date.parse(time.toISOString().slice(0, 10));
        if (!policy || !BREAKPOINTS.has(bp) || !validDate(day) || Date.parse(day) < today - 7 * DAY ||
            Date.parse(day) > today + DAY || typeof batch !== 'string' ||
            !/^[a-f0-9]{32}$/.test(batch) || !validRows(rows, policy)) {
          return json(400, { error: 'Invalid batch' }, headers);
        }
        if (!sites[site].origins.includes(origin)) return json(403, { error: 'Origin denied' }, headers);
        await store.add(day, site, page, bp, rows, batch, time);
        return new Response(null, { status: 204, headers });
      }

      if (route === '/v1/report' && request.method === 'GET') {
        const auth = encoder.encode(request.headers.get('Authorization') || '');
        if (auth.length !== expected.length || !timingSafeEqual(auth, expected)) {
          return json(401, { error: 'Passcode required' }, headers);
        }
        const { site, page, bp, from, to } = Object.fromEntries(url.searchParams);
        if (!Object.hasOwn(sites, site) || !Object.hasOwn(sites[site].pages, page) || !BREAKPOINTS.has(bp) ||
            !validDate(from) || !validDate(to) || from > to || Date.parse(to) - Date.parse(from) >= 93 * DAY) {
          return json(400, { error: 'Invalid report filters. Select up to 93 days.' }, headers);
        }
        return json(200, { rows: await store.read(site, page, bp, from, to) }, headers);
      }
      return json(405, { error: 'Method not allowed' }, headers);
    } catch (error) {
      console.error('Maps request failed:', error.message);
      return json(500, { error: 'Request failed' }, headers);
    }
  };
}
