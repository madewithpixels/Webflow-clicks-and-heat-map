import { timingSafeEqual } from 'node:crypto';
import { validDevice } from './reader-pins.mjs';

export const MAP_LABEL = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const BREAKPOINTS = new Set(['desktop', 'tablet', 'mobile-landscape', 'mobile']);
const MAPS = new Set(['click', 'move', 'hover']);
export const NAMED_EVENTS = Object.freeze(['click', 'dwell', 'preview', 'reach', 'advance',
  'estimate-attempt', 'estimate-invalid', 'estimate-failed', 'estimate-sent', 'repeat-click', 'no-response']);
const EVENTS = new Set(NAMED_EVENTS);
const DEPTH_BANDS = new Set([10, 25, 50, 75, 90, 100]);
const SECTION_EVENTS = new Set(['section-sample', 'section-seen', 'section-engaged']);
const PACE_MAX_BUCKET = new Map([
  ['pace-speed', 8], ['pace-pixels', 8], ['pace-precatch', 8], ['pace-distance', 8],
  ['pace-dwell', 99], ['pace-short', 9], ['pace-interrupted', 0], ['pace-return', 0], ['pace-jump', 0]
]);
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
  let recordedColourScheme = false;
  return rows.every((row) => {
    if (!Array.isArray(row) || row.length !== 4) return false;
    const [kind, label, cell, count] = row;
    if (typeof kind !== 'string' || typeof label !== 'string' ||
        !Number.isInteger(cell) || !Number.isInteger(count) || count < 1 || count > 1000) return false;
    const key = JSON.stringify([kind, label, cell]);
    if (keys.has(key)) return false;
    keys.add(key);
    if (kind === 'sample') return label === '' && cell === -1 && count === 1;
    if (kind === 'depth-sample' || kind === 'depth') {
      return Boolean(policy.scroll) && label === '' && count === 1 &&
        (kind === 'depth-sample' ? cell === -1 : DEPTH_BANDS.has(cell));
    }
    if (!MAP_LABEL.test(label)) return false;
    if (kind === 'colour-scheme') {
      if (recordedColourScheme || policy.colourScheme !== true || cell !== -1 || count !== 1 || !['dark', 'light'].includes(label)) return false;
      recordedColourScheme = true;
      return true;
    }
    if (kind === 'perf-profile') return policy.performance === true && label === 'settings-v1' &&
      count === 1 && cell >= 36 && cell < 6516 && cell % 3 === 0;
    if (kind === 'feedback-shown') return cell === -1 && count === 1 && Object.hasOwn(policy.feedback || {}, label);
    if (kind === 'feedback-answer') {
      const separator = label.indexOf('--');
      const question = label.slice(0, separator);
      return cell === -1 && count === 1 && separator > 0 && Object.hasOwn(policy.feedback || {}, question) &&
        policy.feedback[question].includes(label.slice(separator + 2));
    }
    if (PACE_MAX_BUCKET.has(kind)) {
      return cell >= 0 && cell < (policy.performance === true ? 651600 : 3600) && cell % 100 <= PACE_MAX_BUCKET.get(kind) && policy.pace?.includes(label) &&
        (kind !== 'pace-jump' || (count === 1 && Math.floor(cell / 100) % 3 === 2));
    }
    if (SECTION_EVENTS.has(kind)) return count === 1 && cell === -1 && policy.scroll?.sections?.includes(label);
    if (kind === 'state-click') {
      const separator = label.indexOf('--');
      if (separator < 1 || !policy.states?.includes(label.slice(0, separator))) return false;
      const target = label.slice(separator + 2);
      return cell === -1 ? policy.events.click?.includes(target) : cell >= 0 && cell < 192 && policy.zones.includes(target);
    }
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

async function readJson(request, maxBody = MAX_BODY) {
  if (!request.body || Number(request.headers.get('Content-Length')) > maxBody) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let body = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBody) return null;
      body += decoder.decode(value, { stream: true });
    }
    return JSON.parse(body + decoder.decode());
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

export function createMapsHandler({ sites, token, readerPasscodes = {}, serverReaders = {}, store, pins, now = () => new Date() }) {
  if (typeof token !== 'string' || token.length < 16) throw new Error('Set MAPS_READ_TOKEN to at least 16 characters.');
  const encoder = new TextEncoder();
  const expected = encoder.encode('Bearer ' + token);
  if (!readerPasscodes || typeof readerPasscodes !== 'object' || Array.isArray(readerPasscodes)) {
    throw new Error('Invalid site reader passcode configuration.');
  }
  const configured = new Set([token]);
  const siteReaders = new Map(Object.entries(readerPasscodes).map(([site, passcode]) => {
    if (!Object.hasOwn(sites, site) || typeof passcode !== 'string' || passcode.length < 16 || configured.has(passcode)) {
      throw new Error('Invalid site reader passcode configuration.');
    }
    configured.add(passcode);
    return [site, encoder.encode('Bearer ' + passcode)];
  }));
  const allowedOrigins = new Set(Object.values(sites).flatMap(site => site.origins));
  if (!serverReaders || typeof serverReaders !== 'object' || Array.isArray(serverReaders)) throw new Error('Invalid server reader configuration.');
  const serverReaderKeys = new Map();
  for (const [credential, approvedSites] of Object.entries(serverReaders)) {
    if (credential.length < 32 || configured.has(credential) || !Array.isArray(approvedSites) || !approvedSites.length || approvedSites.some(site => !Object.hasOwn(sites, site))) throw new Error('Invalid server reader configuration.');
    configured.add(credential);
    serverReaderKeys.set(credential, new Set(approvedSites));
  }

  return async function handleMapsRequest(request) {
    const url = new URL(request.url);
    const route = url.pathname;
    const headers = new Headers({
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff'
    });
    const pinRoute = pins && (route === '/v1/pin-pair' || route === '/v1/pin-unlock');
    if (route !== '/v1/collect' && route !== '/v1/report' && !pinRoute) return json(404, { error: 'Not found' }, headers);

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
      const auth = request.headers.get('Authorization') || '';
      const authBytes = encoder.encode(auth);
      const matches = bytes => bytes?.length === authBytes.length && timingSafeEqual(authBytes, bytes);
      const master = matches(expected);
      const siteReader = site => matches(siteReaders.get(site)) && sites[site].origins.includes(origin);
      const serverReaderSites = [...serverReaderKeys].find(([key]) => matches(encoder.encode('Bearer ' + key)))?.[1];
      if (route === '/v1/collect' && serverReaderSites) return json(403, { error: 'Read-only credential' }, headers);
      if (pinRoute && request.method === 'POST') {
        if (!allowedOrigins.has(origin)) return json(403, { error: 'Origin denied' }, headers);
        const pairing = route === '/v1/pin-pair';
        const { site, pin, device } = await readJson(request, 1024) || {};
        if (pairing && !master && !siteReader(site)) return json(401, { error: 'Passcode required to pair' }, headers);
        if (typeof site !== 'string' || !Object.hasOwn(sites, site) || !sites[site].origins.includes(origin)) {
          return json(403, { error: 'Origin denied' }, headers);
        }
        if (typeof pin !== 'string' || pin.length !== 6 || !/^\d{6}$/.test(pin)) {
          return json(400, { error: 'Enter a six-digit PIN' }, headers);
        }
        if (pairing) {
          if (/^(\d)\1{5}$/.test(pin) || pin === '123456' || pin === '654321') {
            return json(400, { error: 'Choose a less obvious PIN' }, headers);
          }
          return json(200, { device: await pins.pair(site, origin, pin, device, +now()) }, headers);
        }
        if (!validDevice(device)) return json(400, { error: 'This browser needs pairing' }, headers);
        const result = await pins.unlock(site, origin, device, pin, +now());
        if (result.token) return json(200, { token: result.token }, headers);
        if (result.locked) return json(429, { error: 'Pair this browser again using your passcode' }, headers);
        return json(401, { error: 'PIN did not match' }, headers);
      }

      if (route === '/v1/collect' && request.method === 'POST') {
        if (!allowedOrigins.has(origin)) return json(403, { error: 'Origin denied' }, headers);
        const body = await readJson(request);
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
        const filterNames = ['site', 'page', 'bp', 'from', 'to'];
        const hasExactFilters = url.searchParams.size === filterNames.length && filterNames.every(name =>
          url.searchParams.getAll(name).length === 1
        );
        const { site, page, bp, from, to } = hasExactFilters
          ? Object.fromEntries(url.searchParams)
          : {};
        const serverCredential = Boolean(serverReaderSites);
        if (serverCredential && origin) return json(401, { error: 'Passcode required' }, headers);
        if (serverCredential && site && !serverReaderSites.has(site)) return json(403, { error: 'Site access denied' }, headers);
        if (!master && !siteReader(site) && !serverCredential && !(await pins?.accepts(auth, site, origin, +now()))) {
          return json(401, { error: 'Passcode required' }, headers);
        }
        if (!hasExactFilters || !Object.hasOwn(sites, site) || !Object.hasOwn(sites[site].pages, page) || !BREAKPOINTS.has(bp) ||
            !validDate(from) || !validDate(to) || from > to || Date.parse(to) - Date.parse(from) >= 93 * DAY) {
          return json(400, { error: 'Invalid report filters. Select up to 93 days.' }, headers);
        }
        const result = { rows: await store.read(site, page, bp, from, to) };
        if (pins && (master || siteReader(site)) && sites[site].origins.includes(origin)) result.pinPairing = true;
        return json(200, result, headers);
      }
      return json(405, { error: 'Method not allowed' }, headers);
    } catch (error) {
      console.error('Maps request failed.');
      return json(500, { error: 'Request failed' }, headers);
    }
  };
}
