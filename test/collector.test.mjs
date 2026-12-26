import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const script = readFileSync(new URL('../public/maps.js', import.meta.url), 'utf8');
const attrs = new Map([['data-heatmap-zone', 'folio'], ['data-track', 'project-halstead']]);
const pacing = readFileSync(new URL('../public/pace.js', import.meta.url), 'utf8');

function collector({ scriptOptions = {}, taggedBeats = [], triggers, perf, reduced = false, scheme, fetch: fetchRequest } = {}) {
  const events = new Map();
  const elementEvents = new Map();
  const batches = [];
  const storage = new Map();
  const page = new URL('https://example.org/?campaign=secret#private');
  let viewport = 1280;
  let scroll = 0;
  let expose;
  let frame;
  let now = 0;
  let lite = false;
  let hidden = false;
  const timers = new Map();
  let nextTimer = 0;
  const document = {
    currentScript: { src: page.origin + '/maps.js', dataset: { site: 'demo', ...scriptOptions } },
    addEventListener: (event, listener) => events.set(event, listener),
    documentElement: { scrollHeight: 4000, clientHeight: 800, hasAttribute: name => name === 'data-lite' && lite },
    querySelectorAll: selector => selector === '[data-heatmap-beat]' ? taggedBeats : [target]
  };
  Object.defineProperty(document, 'hidden', { get: () => hidden });
  const window = { MWPPerf: perf, ScrollTrigger: triggers, addEventListener: (event, listener) => events.set(event, listener),
    get scrollY() { return scroll; } };
  class Element {
    isConnected = true;
    closest() { return this; }
    contains(value) { return value === this; }
    matches(selector) { return selector === ':hover'; }
    getAttribute(key) { return attrs.get(key); }
    getBoundingClientRect() { return { left: 10, top: 20, right: 170, bottom: 140, width: 160, height: 120 }; }
    getClientRects() { return [this.getBoundingClientRect()]; }
    hasAttribute(key) { return attrs.has(key); }
    addEventListener(name, listener) { elementEvents.set(name, listener); }
    querySelector() { return null; }
  }
  const target = new Element();
  const context = {
    URL, URLSearchParams, Element, window, document, crypto, location: page,
    performance: { now: () => now },
    sessionStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
    setInterval() {}, setTimeout(fn, delay) {
      if (delay !== 1000) return fn();
      timers.set(++nextTimer, fn);
      return nextTimer;
    }, clearTimeout(id) { timers.delete(id); },
    requestAnimationFrame(fn) { frame = fn; return 1; }, cancelAnimationFrame() { frame = undefined; },
    IntersectionObserver: class {
      constructor(callback) { expose = callback; }
      observe() {}
      unobserve() {}
      disconnect() {}
    },
    MutationObserver: class {
      observe() {}
      disconnect() {}
      takeRecords() { return []; }
    },
    matchMedia: query => ({ get matches() {
      if (query.includes('prefers-reduced-motion')) return reduced;
      if (query.includes('prefers-color-scheme')) return scheme != null && query === `(prefers-color-scheme: ${scheme})`;
      return viewport <= Number(query.match(/\d+/)[0]);
    } }),
    fetch: fetchRequest || (async (_, options) => { batches.push(JSON.parse(options.body)); return { status: 204 }; })
  };
  runInNewContext(pacing + script, context);
  return {
    maps: window.MWPMaps, batches, storage, target,
    setPerf(value) { window.MWPPerf = value; events.get('mwp:perf')?.(); },
    lifecycle(name, value) {
      if (name === 'visibilitychange') hidden = Boolean(value);
      events.get(name)?.(typeof value === 'object' ? value : {});
    },
    fire: (name, props) => events.get(name)({ target, isTrusted: true, clientX: 25, clientY: 35, ...props }),
    resize: width => { viewport = width; events.get('resize')(); },
    expose: () => expose([{ target, isIntersecting: true, intersectionRect: { width: 100, height: 20 } }]),
    advanceTimers() { for (const fn of [...timers.values()]) fn(); },
    scrollTo(y, at = now + 100, frameTime = at) {
      scroll = y;
      now = at;
      events.get('scroll')();
      const draw = frame;
      frame = undefined;
      draw?.(frameTime);
    },
    setLite(value) { lite = value; },
    setColourScheme(value) { scheme = value; },
    answer(value) {
      const button = { getAttribute: () => value };
      elementEvents.get('click')({ isTrusted: true,
        target: { closest: selector => selector === '[data-heatmap-answer]' ? button : null } });
    }
  };
}

function total(batches, bp, kind, label, cell = -1) {
  return batches.filter(batch => batch.bp === bp).flatMap(batch => batch.rows)
    .filter(row => row[0] === kind && row[1] === label && row[2] === cell)
    .reduce((sum, row) => sum + row[3], 0);
}

test('browser colour preference follows consent and is counted once across resizing and theme changes', async () => {
  const { maps, batches, resize, setColourScheme, lifecycle } = collector({ scheme: 'light' });
  maps.enableColourSchemeReport();
  await maps.flush();
  assert.equal(batches.length, 0);

  maps.setCollectionEnabled(true);
  maps.setCollectionEnabled(false); // Discard the unsent light preference.
  setColourScheme('dark');
  lifecycle('visibilitychange', true);
  maps.setCollectionEnabled(true);
  await maps.flush();
  assert.equal(total(batches, 'desktop', 'colour-scheme', 'dark'), 0);
  lifecycle('visibilitychange', false);
  await maps.flush();
  assert.equal(total(batches, 'desktop', 'colour-scheme', 'dark'), 1);
  assert.equal(total(batches, 'desktop', 'colour-scheme', 'light'), 0);

  setColourScheme('light');
  resize(390);
  maps.setCollectionEnabled(false);
  maps.setCollectionEnabled(true);
  await maps.flush();
  assert.equal(total(batches, 'mobile', 'colour-scheme', 'light'), 0);
  assert.equal(batches.flatMap(batch => batch.rows).filter(row => row[0] === 'colour-scheme').length, 1);
});

test('unsupported browser colour preference does not count as light', async () => {
  const { maps, batches } = collector({ scriptOptions: { collect: 'on' } });
  maps.enableColourSchemeReport();
  await maps.flush();
  assert.equal(total(batches, 'desktop', 'sample', ''), 1);
  assert.equal(batches.flatMap(batch => batch.rows).filter(row => row[0] === 'colour-scheme').length, 0);
});

test('pacing measures current scroll positions against the clock at the time they are read', async () => {
  const { maps, batches, scrollTo } = collector();
  maps.enablePacing(() => [{ label: 'intro-text-v1', start: 100, end: 200, visibleStart: 100, visibleEnd: 200, shortMs: 300 }]);
  maps.setCollectionEnabled(true);
  scrollTo(80, 20, 15);
  maps.refreshPacing(); // A synchronous activation can run ahead of a delayed RAF timestamp.
  scrollTo(120, 80, 21);
  scrollTo(220, 170, 100);
  await maps.flush();
  const entry = batches.flatMap(batch => batch.rows).find(row => row[0] === 'pace-speed');
  assert.equal(entry[2] % 100, 2, '40 px over 60 ms in an 800 px viewport is in the 0.5–1 screens/s band');
});

test('consent, keyboard activation, touch coordinates, and movement deduplication across flushes', async () => {
  const { maps, fire, batches, resize } = collector();
  fire('click', { detail: 1 });
  await maps.flush();
  assert.equal(batches.length, 0);
  maps.setCollectionEnabled(true);
  fire('click', { detail: 0 }); // Browser keyboard activation produces a click without coordinates.
  fire('pointermove', { timeStamp: 1, pointerType: 'mouse' });
  fire('pointermove', { timeStamp: 60, pointerType: 'mouse', clientX: 48 });
  fire('pointermove', { timeStamp: 300, pointerType: 'touch', clientX: 48 });
  await maps.flush();
  fire('pointermove', { timeStamp: 500, pointerType: 'mouse' });
  resize(390);
  fire('click', { detail: 1, pointerType: 'touch' });
  await maps.flush();
  assert.ok(batches.every(batch => batch.page === '/' && /^[a-f0-9]{32}$/.test(batch.batch)));
  assert.equal(total(batches, 'desktop', 'sample', ''), 1);
  assert.equal(total(batches, 'desktop', 'click', 'project-halstead'), 1);
  assert.equal(total(batches, 'desktop', 'click', 'folio', 17), 0);
  assert.equal(total(batches, 'desktop', 'move', 'folio', 17), 1);
  assert.equal(total(batches, 'desktop', 'move', 'folio', 19), 0);
  assert.equal(total(batches, 'mobile', 'sample', ''), 1);
  assert.equal(total(batches, 'mobile', 'click', 'project-halstead'), 1);
  assert.equal(total(batches, 'mobile', 'click', 'folio', 17), 1);
});

test('scroll depth and section rates count a page load once and respect the collection switch', async t => {
  attrs.set('data-heatmap-exposure', 'folio');
  t.after(() => attrs.delete('data-heatmap-exposure'));
  const { maps, batches, fire, expose, scrollTo } = collector();
  maps.enableScrollReport();
  await maps.flush();
  assert.equal(batches.length, 0);
  maps.setCollectionEnabled(true);
  fire('click', { detail: 1 });
  await maps.flush();
  assert.equal(total(batches, 'desktop', 'depth', '', 10), 1);
  assert.equal(total(batches, 'desktop', 'section-engaged', 'folio'), 0);
  expose();
  scrollTo(2200);
  fire('click', { detail: 1 });
  maps.setCollectionEnabled(false);
  scrollTo(3200);
  await maps.flush();
  assert.equal(total(batches, 'desktop', 'depth', '', 75), 0);
  maps.setCollectionEnabled(true);
  expose();
  scrollTo(3200);
  fire('click', { detail: 1 });
  fire('click', { detail: 1 });
  await maps.flush();
  assert.equal(total(batches, 'desktop', 'depth-sample', ''), 1);
  assert.equal(total(batches, 'desktop', 'depth', '', 100), 1);
  assert.equal(total(batches, 'desktop', 'section-sample', 'folio'), 1);
  assert.equal(total(batches, 'desktop', 'section-seen', 'folio'), 1);
  assert.equal(total(batches, 'desktop', 'section-engaged', 'folio'), 1);
});

test('a tagged install only measures opted-in passes, and reads refreshed pins outside the scroll loop', async () => {
  let start = 400;
  let reads = 0;
  let onRefresh;
  const triggers = {
    addEventListener(event, listener) { assert.equal(event, 'refresh'); onRefresh = listener; },
    removeEventListener(event, listener) { assert.equal(listener, onRefresh); onRefresh = undefined; },
    getById() { reads++; return { start, end: start + 100 }; }
  };
  const element = { dataset: { heatmapBeat: 'pin', heatmapTrigger: 'gsap-id' }, getClientRects: () => [{}] };
  const { maps, batches, scrollTo, setLite } = collector({
    scriptOptions: { mapsScroll: 'on', mapsPacingSample: '1' }, taggedBeats: [element], triggers
  });
  scrollTo(550);
  await maps.flush();
  assert.equal(batches.length, 0);
  assert.equal(reads, 0);
  scrollTo(0);
  maps.setCollectionEnabled(true);
  assert.equal(reads, 1);
  start = 800;
  onRefresh();
  assert.equal(reads, 2);
  setLite(true);
  scrollTo(950);
  setLite(false);
  scrollTo(0);
  scrollTo(900);
  await maps.flush();
  assert.equal(reads, 2);
  assert.equal(total(batches, 'desktop', 'pace-dwell', 'pin', 2470), 1);
  assert.equal(total(batches, 'desktop', 'depth-sample', ''), 1);
  maps.setCollectionEnabled(false);
  assert.equal(onRefresh, undefined);
});

test('queued navigation counts follow the collection switch and a saved jump does not use up the normal pass', async () => {
  const { maps, batches, scrollTo } = collector();
  const label = 'intro';
  maps.enablePacing(() => [{ label, start: 100, end: 200, visibleStart: 100, visibleEnd: 200, shortMs: 300 }]);
  maps.setCollectionEnabled(true);
  maps.paceMotion('jump', 300, 0, { from: 0 });
  scrollTo(300);
  maps.setCollectionEnabled(false);
  await maps.flush();
  assert.equal(batches.length, 0);
  maps.setCollectionEnabled(true);
  maps.paceMotion('jump', 0, 0, { from: 300 });
  scrollTo(0);
  await maps.flush();
  assert.equal(total(batches, 'desktop', 'pace-jump', label, 2600), 1);
  maps.paceMotion('jump', 300, 0, { from: 0 });
  scrollTo(300);
  scrollTo(0);
  scrollTo(120);
  scrollTo(220);
  await maps.flush();
  assert.equal(total(batches, 'desktop', 'pace-jump', label, 2600), 1);
  assert.equal(batches.flatMap(batch => batch.rows).filter(([kind]) => kind === 'pace-dwell').length, 1);
});

test('state clicks preserve ordinary totals and known response checks distinguish a response from no change', async t => {
  attrs.set('data-heatmap-state', 'first');
  attrs.set('data-heatmap-repeat', '');
  attrs.set('data-heatmap-response', 'aria-expanded');
  attrs.set('aria-expanded', 'false');
  t.after(() => ['data-heatmap-state', 'data-heatmap-repeat', 'data-heatmap-response', 'aria-expanded'].forEach(key => attrs.delete(key)));
  const { maps, fire, batches, advanceTimers } = collector();
  maps.setCollectionEnabled(true);
  fire('click', { detail: 1, timeStamp: 10 });
  attrs.set('aria-expanded', 'true');
  advanceTimers();
  attrs.set('data-heatmap-state', 'second');
  for (const timeStamp of [200, 350, 550]) fire('click', { detail: 1, timeStamp });
  advanceTimers();
  await maps.flush();
  assert.equal(total(batches, 'desktop', 'click', 'project-halstead'), 4);
  assert.equal(total(batches, 'desktop', 'state-click', 'first--project-halstead'), 1);
  assert.equal(total(batches, 'desktop', 'state-click', 'second--folio', 17), 3);
  assert.equal(total(batches, 'desktop', 'repeat-click', 'project-halstead'), 1);
  assert.equal(total(batches, 'desktop', 'no-response', 'project-halstead'), 1);
});

test('click-only controls do not enqueue a dwell row that would reject their upload', async t => {
  attrs.set('data-track-hover', 'off');
  t.after(() => attrs.delete('data-track-hover'));
  const { maps, batches, fire } = collector();
  maps.setCollectionEnabled(true);
  fire('pointerover', { pointerType: 'mouse' });
  fire('click', { detail: 1 });
  await maps.flush();
  assert.equal(total(batches, 'desktop', 'click', 'project-halstead'), 1);
  assert.equal(total(batches, 'desktop', 'dwell', 'project-halstead'), 0);
  attrs.delete('data-track-hover');
  fire('pointerover', { pointerType: 'mouse' });
  await maps.flush();
  assert.equal(total(batches, 'desktop', 'dwell', 'project-halstead'), 1);
});

test('a fixed-answer prompt follows collection choice and counts its exposure and first answer only', async t => {
  attrs.set('data-heatmap-feedback', 'work-relevance');
  t.after(() => attrs.delete('data-heatmap-feedback'));
  const { maps, target, batches, expose, answer, resize } = collector();
  maps.enableFeedback();
  assert.equal(target.hidden, true);
  answer('yes');
  maps.setCollectionEnabled(true);
  assert.equal(target.hidden, false);
  expose();
  resize(390);
  answer('yes');
  answer('no');
  await maps.flush();
  assert.equal(target.hidden, true);
  assert.equal(total(batches, 'desktop', 'feedback-shown', 'work-relevance'), 1);
  assert.equal(total(batches, 'desktop', 'feedback-answer', 'work-relevance--yes'), 1);
  assert.equal(total(batches, 'mobile', 'feedback-answer', 'work-relevance--no'), 0);
});

test('validated advances and reaches stay unique per run and use its starting layout', async () => {
  const { maps, batches, resize } = collector();
  maps.setCollectionEnabled(true);
  maps.beginEstimate('project');
  maps.estimateTransition('project', 'scope', 'forward');
  maps.estimateTransition('project', 'scope', 'forward');
  maps.estimateTransition('scope', 'project', 'back');
  resize(390);
  maps.estimateTransition('project', 'scope', 'forward');
  maps.estimateTransition('scope', 'result', 'forward');
  await maps.flush();
  assert.equal(total(batches, 'desktop', 'reach', 'project'), 1);
  assert.equal(total(batches, 'desktop', 'advance', 'project'), 1);
  assert.equal(total(batches, 'desktop', 'reach', 'scope'), 1);
  assert.equal(total(batches, 'desktop', 'advance', 'scope'), 1);
  assert.equal(total(batches, 'desktop', 'reach', 'result'), 1);
  assert.equal(total(batches, 'mobile', 'reach', 'result'), 0);
  maps.beginEstimate('project');
  await maps.flush();
  assert.equal(total(batches, 'mobile', 'reach', 'project'), 1);
});

test('estimate confirmations belong to a measured attempt within the current collection period', async () => {
  const { maps, batches } = collector();
  maps.beginEstimate('project');
  const unmeasured = maps.estimateEnquiry('attempt');
  maps.setCollectionEnabled(true);
  maps.estimateEnquiry('sent', unmeasured);
  const stale = maps.estimateEnquiry('attempt');
  maps.setCollectionEnabled(false);
  maps.setCollectionEnabled(true);
  maps.estimateEnquiry('sent', stale);
  await maps.flush();
  assert.equal(total(batches, 'desktop', 'estimate-sent', 'enquiry'), 0);
  const current = maps.estimateEnquiry('attempt');
  maps.estimateEnquiry('failed', current);
  maps.estimateEnquiry('sent', current);
  maps.estimateEnquiry('sent', current);
  await maps.flush();
  assert.equal(total(batches, 'desktop', 'estimate-attempt', 'enquiry'), 1);
  assert.equal(total(batches, 'desktop', 'estimate-failed', 'enquiry'), 1);
  assert.equal(total(batches, 'desktop', 'estimate-sent', 'enquiry'), 1);
});

test('hidden, pagehide and restored pages retry a failed aggregate once with its receipt id', async () => {
  const requests = [];
  const c = collector({ fetch: async (_, options) => {
    const body = JSON.parse(options.body);
    requests.push({ body, status: 503 });
    return { status: requests.length === 1 ? 503 : 204 };
  } });
  c.maps.setCollectionEnabled(true);
  c.fire('click', { detail: 0 });
  c.lifecycle('visibilitychange', true);
  await c.maps.flush();
  assert.equal(requests.length, 1);
  assert.equal(requests[0].body.rows.find(row => row[0] === 'click')?.[3], 1);

  c.lifecycle('pageshow', { persisted: true });
  c.lifecycle('pagehide');
  await c.maps.flush();
  assert.equal(requests.length, 2);
  assert.equal(requests[1].body.batch, requests[0].body.batch);
  assert.equal(requests[1].body.rows.find(row => row[0] === 'click')?.[3], 1);
});

test('withdrawal drops queued rows and a late failed request cannot restore them', async () => {
  let rejectRequest;
  const c = collector({ fetch: (_, options) => new Promise((_, reject) => {
    rejectRequest = reject;
    c.requested = JSON.parse(options.body);
  }) });
  c.maps.setCollectionEnabled(true);
  c.fire('click', { detail: 0 });
  const sending = c.maps.flush();
  c.maps.setCollectionEnabled(false);
  rejectRequest(new Error('offline'));
  await sending;
  c.lifecycle('online');
  await c.maps.flush();
  assert.equal(c.requested.rows.find(row => row[0] === 'click')?.[3], 1);
  assert.equal(c.batches.length, 0);
});

test('a late Estimate success from before withdrawal cannot count in the next period', async () => {
  const c = collector();
  c.maps.setCollectionEnabled(true);
  c.maps.beginEstimate('project');
  const oldAttempt = c.maps.estimateEnquiry('attempt');
  c.maps.setCollectionEnabled(false);
  c.maps.setCollectionEnabled(true);
  c.maps.beginEstimate('project');
  c.maps.estimateEnquiry('sent', oldAttempt);
  await c.maps.flush();
  assert.equal(total(c.batches, 'desktop', 'estimate-sent', 'enquiry'), 0);
});

test('resuming collection counts repeated activity that was discarded before upload', async () => {
  const { maps, batches, fire } = collector();
  maps.setCollectionEnabled(true);
  maps.beginEstimate('project');
  fire('pointermove', { timeStamp: 150, pointerType: 'mouse' });
  await maps.flush();

  fire('pointermove', { timeStamp: 300, pointerType: 'mouse', clientX: 45 });
  fire('click', { detail: 0 });
  maps.estimateTransition('project', 'scope', 'forward');
  maps.setCollectionEnabled(false);
  fire('pointermove', { timeStamp: 450, pointerType: 'mouse', clientX: 55 });
  await maps.flush();
  assert.equal(batches.length, 1);

  maps.setCollectionEnabled(true);
  fire('pointermove', { timeStamp: 600, pointerType: 'mouse' });
  fire('pointermove', { timeStamp: 750, pointerType: 'mouse', clientX: 45 });
  maps.estimateTransition('scope', 'project', 'back');
  maps.estimateTransition('project', 'scope', 'forward');
  await maps.flush();

  assert.equal(total(batches, 'desktop', 'sample', ''), 1);
  assert.equal(total(batches, 'desktop', 'move', 'folio', 17), 1);
  assert.equal(total(batches, 'desktop', 'move', 'folio', 19), 1);
  assert.equal(total(batches, 'desktop', 'move', 'folio', 20), 0);
  assert.equal(total(batches, 'desktop', 'click', 'project-halstead'), 0);
  assert.equal(total(batches, 'desktop', 'reach', 'project'), 1);
  assert.equal(total(batches, 'desktop', 'reach', 'scope'), 1);
  assert.equal(total(batches, 'desktop', 'advance', 'project'), 1);
});

test('explicit preview counts and opening the overlay clears and pauses collection', async () => {
  const { maps, batches, target, storage, fire } = collector();
  maps.setCollectionEnabled(true);
  maps.preview('project-halstead', target, { x: 25, y: 35 });
  await maps.flush();
  assert.equal(total(batches, 'desktop', 'preview', 'project-halstead'), 1);
  assert.equal(total(batches, 'desktop', 'hover', 'folio', 17), 1);
  fire('click', { detail: 1 });
  maps.open();
  maps.setCollectionEnabled(true);
  fire('click', { detail: 1 });
  await maps.flush();
  assert.equal(storage.get('mwp-maps-qa:demo'), '1');
  assert.equal(batches.length, 1);
});


test('performance settings follow consent, late detection, changes, resize and discard without raw signals', async () => {
  const c = collector();
  c.maps.enablePerformanceReport();
  await c.maps.flush();
  assert.equal(c.batches.length, 0);
  c.maps.setCollectionEnabled(true);
  c.maps.setCollectionEnabled(false); // discard the unsubmitted unknown settings
  c.setPerf({ tier: 'high', input: 'pointer', fps: 60, reason: 'signals: 8 cores secret',
    signals: { cores: 8, memory: 32, gpu: 'secret-gpu', dpr: 2 } });
  c.maps.setCollectionEnabled(true);
  await c.maps.flush();
  const profiles = () => c.batches.flatMap(b => b.rows).filter(r => r[0] === 'perf-profile');
  assert.equal(profiles().length, 1);
  c.fire('mwp:perf');
  await c.maps.flush();
  assert.equal(profiles().length, 1);
  c.setPerf({ tier: 'mid', input: 'pointer', fps: 30, reason: 'measured 28fps over two readings' });
  await c.maps.flush();
  assert.equal(profiles().length, 2);
  assert.notEqual(profiles()[0][2], profiles()[1][2]);
  c.resize(390);
  await c.maps.flush();
  assert.equal(profiles().length, 3);
  c.maps.setCollectionEnabled(false);
  c.setPerf({ tier: 'low', fps: 25 });
  await c.maps.flush();
  assert.equal(profiles().length, 3);
  assert.doesNotMatch(JSON.stringify(c.batches), /cores|memory|gpu|secret|dpr|measured 28/);
});

test('Lite page loads report settings while producing no pinned pacing samples', async () => {
  const c = collector({ perf: { tier: 'low', input: 'touch', fps: 25, reason: 'forced by ?perf=low' }, reduced: true });
  c.setLite(true);
  c.maps.enablePerformanceReport();
  c.maps.enablePacing(() => [{ label: 'intro-text-v1', start: 100, end: 200, visibleStart: 100, visibleEnd: 200, shortMs: 300 }]);
  c.maps.setCollectionEnabled(true);
  c.scrollTo(250);
  await c.maps.flush();
  const rows = c.batches.flatMap(b => b.rows);
  assert.equal(rows.filter(r => r[0] === 'perf-profile').length, 1);
  assert.equal(rows.filter(r => r[0].startsWith('pace-')).length, 0);
});
