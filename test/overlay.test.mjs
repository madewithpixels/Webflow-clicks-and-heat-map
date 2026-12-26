import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const client = readFileSync(new URL('../public/maps.js', import.meta.url), 'utf8');
const pacing = readFileSync(new URL('../public/pace.js', import.meta.url), 'utf8');
const compare = readFileSync(new URL('../public/compare.js', import.meta.url), 'utf8');
const report = [
  { kind: 'sample', label: '', cell: -1, count: 10 },
  { kind: 'click', label: 'folio', cell: 17, count: 3 },
  { kind: 'click', label: 'project-halstead', cell: -1, count: 3 },
  { kind: 'move', label: 'folio', cell: 17, count: 6 },
  { kind: 'reach', label: 'features', cell: -1, count: 2 }
];

class Node {
  style = {};
  listeners = {};
  children = [];
  offsetWidth = 60;
  isConnected = true;
  append(node) { node.parent = this; this.children.push(node); }
  remove() { this.parent.children = this.parent.children.filter(node => node !== this); }
  click() { this.clicked = true; }
  focus(options) { this.focused = true; this.focusOptions = options; }
  replaceChildren() { this.children = []; }
  createTHead() { const head = new Node(); this.append(head); return head; }
  createTBody() { const body = new Node(); this.append(body); return body; }
  insertRow() { const row = new Node(); this.append(row); return row; }
  insertCell() { const cell = new Node(); this.append(cell); return cell; }
  addEventListener(name, listener) { this.listeners[name] = listener; }
  removeEventListener(name) { delete this.listeners[name]; }
}

function setupOverlay(fetch, saved = new Map()) {
  let width = 1320;
  let scroll = 0;
  let rectWidth = 480;
  let layoutReads = 0;
  const frame = new Map();
  let frameId = 0;
  const resizeHandlers = [];
  const scrollHandlers = [];
  const nodes = new Map();
  const root = new Node();
  const zone = new Node();
  const button = new Node();
  const pageButton = new Node();
  zone.getAttribute = () => 'folio';
  button.getAttribute = () => 'project-halstead';
  zone.getBoundingClientRect = () => { layoutReads++; return {
    left: 100, right: 100 + rectWidth, top: 400 - scroll, bottom: 640 - scroll, width: rectWidth, height: 240
  }; };
  button.getBoundingClientRect = () => { layoutReads++; return {
    left: 110, right: 210, top: 450 - scroll, bottom: 485 - scroll, width: 100, height: 35
  }; };
  const get = selector => {
    if (!nodes.has(selector)) nodes.set(selector, new Node());
    return nodes.get(selector);
  };
  get('.report').hidden = true;
  const document = {
    body: new Node(), documentElement: root, activeElement: pageButton,
    currentScript: { src: 'https://example.org/maps.js', dataset: { site: 'demo' } },
    addEventListener() {},
    querySelector: selector => selector === '[data-heatmap-final-step]' ? { getAttribute: () => 'features' } : null,
    querySelectorAll: selector => selector === '[data-track]' ? [button] : [zone],
    createElement: () => Object.assign(new Node(), {
      attachShadow: () => Object.assign(new Node(), {
        querySelector: get,
        querySelectorAll: selector => selector === '.compare-date' ? [new Node(), new Node()] : []
      })
    })
  };
  const window = {
    addEventListener(name, callback) {
      if (name === 'resize') resizeHandlers.push(callback);
      if (name === 'scroll') scrollHandlers.push(callback);
    },
    removeEventListener(name, callback) {
      const handlers = name === 'resize' ? resizeHandlers : name === 'scroll' ? scrollHandlers : [];
      const index = handlers.indexOf(callback);
      if (index >= 0) handlers.splice(index, 1);
    }
  };
  runInNewContext(pacing + compare + client, {
    window, document, Element: Node, HTMLElement: Node, location: new URL('https://example.org/'),
    URL, URLSearchParams, AbortController, sessionStorage: { getItem() {}, setItem() {} },
    localStorage: { getItem: key => saved.get(key), setItem: (key, value) => saved.set(key, value) },
    matchMedia: query => ({ get matches() { return width <= Number(query.match(/\d+/)[0]); } }),
    get innerWidth() { return width; }, innerHeight: 900,
    setInterval() {}, setTimeout() {}, clearTimeout() {},
    requestAnimationFrame(cb) { frame.set(++frameId, cb); return frameId; },
    cancelAnimationFrame(id) { frame.delete(id); },
    fetch
  });
  const tick = () => {
    const callbacks = [...frame.values()];
    frame.clear();
    for (const cb of callbacks) cb();
  };
  return {
    get, open: () => window.MWPMaps.open(), pageButton,
    enableColourSchemeReport: () => window.MWPMaps.enableColourSchemeReport(),
    pendingFrames: () => frame.size,
    flushFrames: tick,
    layoutReads: () => layoutReads,
    scrollListeners: () => scrollHandlers.length,
    scrollTo(value) { scroll = value; scrollHandlers.forEach(callback => callback()); tick(); },
    resizeTo(value, zoneWidth = rectWidth) {
      width = value;
      rectWidth = zoneWidth;
      resizeHandlers.forEach(callback => callback());
      tick();
    }
  };
}

test('overlay refreshes reports and follows zone and control rectangles after scroll and resize', async () => {
  let reportRows = report;
  let responseStatus = 200;
  const requests = [];
  const { get, open, pageButton, scrollTo, resizeTo, pendingFrames, flushFrames, layoutReads, scrollListeners } = setupOverlay(async url => {
    requests.push(url);
    if (responseStatus !== 200) return { ok: false, status: responseStatus };
    return { ok: true, json: async () => ({ rows: reportRows }) };
  });
  const collectorListenerCount = scrollListeners();
  open();
  get('input[type=password]').value = 'test-token';
  get('.login').listeners.submit({ preventDefault() {} });
  await new Promise(setImmediate);
  flushFrames();
  assert.equal(pendingFrames(), 0);
  assert.equal(layoutReads(), 2);
  const [mark, tag] = get('.maps').children;
  assert.equal(get('.views button[data-view="click"]').focused, true);
  assert.equal(get('.views button[data-view="click"]').focusOptions?.preventScroll, true);
  assert.equal(get('.sample').textContent, '10 measured page loads');
  assert.deepEqual(get('.funnel tbody').children[0].children.map(cell => cell.textContent), ['features', 2, 'Final step']);
  assert.equal(mark.style.transform, 'translate(100px,400px)');
  assert.equal(mark.style.width, '480px');
  assert.equal(mark.children[0].style.gridColumn, 2);
  assert.equal(mark.children[0].style.gridRow, 2);
  assert.equal(tag.style.transform, 'translate(150px,434px)');
  scrollTo(0);
  assert.equal(pendingFrames(), 0);
  assert.equal(layoutReads(), 4);
  assert.equal(mark.style.transform, 'translate(100px,400px)');

  scrollTo(280);
  assert.equal(mark.style.transform, 'translate(100px,120px)');
  assert.equal(tag.style.transform, 'translate(150px,154px)');

  resizeTo(1440, 600);
  assert.equal(mark.style.width, '600px');
  assert.equal(pendingFrames(), 0);

  resizeTo(390);
  assert.equal(get('.maps').children.length, 0);
  assert.match(get('.status').textContent, /selected breakpoint/);
  get('select').value = 'mobile';
  get('select').listeners.change();
  await new Promise(setImmediate);
  assert.equal(get('.maps').children.length, 2);

  reportRows = [...report, { kind: 'advance', label: 'features', cell: -1, count: 1 }];
  get('.refresh').listeners.click();
  await new Promise(setImmediate);
  assert.equal(requests.length, 3);
  assert.equal(requests[2], requests[1]);
  assert.deepEqual(get('.funnel tbody').children[0].children.map(cell => cell.textContent), ['features', 2, 1]);

  responseStatus = 503;
  get('.refresh').listeners.click();
  assert.equal(get('.sample').textContent, '10 measured page loads');
  assert.equal(get('.maps').children.length, 2);
  await new Promise(setImmediate);
  assert.match(get('.status').textContent, /Showing the last report/);
  assert.equal(get('.maps').children.length, 2);

  get('select').value = 'tablet';
  get('select').listeners.change();
  await new Promise(setImmediate);
  assert.equal(get('.sample').textContent, '');
  assert.equal(get('.maps').children.length, 0);
  assert.doesNotMatch(get('.status').textContent, /Showing the last report/);
  get('.close').listeners.click();
  assert.equal(pageButton.focused, true);
  assert.equal(scrollListeners(), collectorListenerCount);
});

test('a slower earlier report cannot replace the result for the latest filters', async () => {
  const pending = [];
  const requests = [];
  const { get, open } = setupOverlay((url, options) => {
    requests.push(url);
    return new Promise(resolve => pending.push({ resolve, signal: options.signal }));
  });
  open();
  get('input[type=password]').value = 'test-token';
  get('.login').listeners.submit({ preventDefault() {} });
  get('.from').value = '2026-12-18';
  get('.from').listeners.change();

  assert.equal(requests.length, 2);
  assert.notEqual(requests[0], requests[1]);
  assert.equal(pending[0].signal.aborted, true);
  pending[1].resolve({ ok: true, json: async () => ({ rows: [{ kind: 'sample', count: 22 }] }) });
  await new Promise(setImmediate);
  pending[0].resolve({ ok: true, json: async () => ({ rows: [{ kind: 'sample', count: 11 }] }) });
  await new Promise(setImmediate);

  assert.equal(get('.sample').textContent, '22 measured page loads');
  assert.equal(get('.from').value, '2026-12-18');
});

test('comparison controls request both explicit ranges and show counts with percentage-point differences', async () => {
  const requests = [];
  const { get, open } = setupOverlay(async url => {
    requests.push(url);
    const range = new URL(url).searchParams;
    const newer = range.get('from') === get('.from').value;
    const rows = [
      { kind: 'sample', label: '', cell: -1, count: 4 },
      { kind: 'section-sample', label: 'folio', cell: -1, count: 4 },
      { kind: 'section-seen', label: 'folio', cell: -1, count: newer ? 2 : 3 }
    ];
    return { ok: true, json: async () => ({ rows }) };
  });
  open();
  get('input[type=password]').value = 'test-token';
  get('.login').listeners.submit({ preventDefault() {} });
  await new Promise(setImmediate);
  get('.compare-enabled').checked = true;
  get('.compare-enabled').listeners.change();
  await new Promise(setImmediate);
  assert.equal(requests.length, 3);
  assert.equal(new URL(requests[1]).searchParams.get('from'), get('.from').value);
  assert.equal(new URL(requests[2]).searchParams.get('from'), get('.compare-from').value);
  assert.equal(get('.comparison').hidden, false);
  assert.match(client, />Download report data</);
  assert.match(client, />Compared minus selected</);
  assert.match(get('.compare-note').textContent, /Selected dates .* Compared dates /);
  assert.equal(get('.compare-pace-rows').children[0].children[0].textContent, 'No pacing was recorded in either period.');
  assert.deepEqual(get('.compare-rate-rows').children[0].children.map(cell => cell.textContent), [
    'Section reach · folio', '2 / 4 (50%)', '3 / 4 (75%)', '+25.0 percentage points'
  ]);
});

test('the comparison explains unmatched beats separately from an empty pacing report', async () => {
  const { get, open } = setupOverlay(async url => {
    const selected = new URL(url).searchParams.get('from') === get('.from').value;
    const rows = selected ? [{ kind: 'pace-dwell', label: 'folio-exit-v1', cell: 26, count: 2 }] : [];
    return { ok: true, json: async () => ({ rows }) };
  });
  open();
  get('input[type=password]').value = 'test-token';
  get('.login').listeners.submit({ preventDefault() {} });
  await new Promise(setImmediate);
  get('.compare-enabled').checked = true;
  get('.compare-enabled').listeners.change();
  await new Promise(setImmediate);
  assert.match(get('.compare-note').textContent, /download includes the period totals for unmatched pacing beats/);
  assert.equal(get('.compare-pace-rows').children[0].children[0].textContent, 'No matching pacing beats to compare.');
});

test('narrow report tables wrap long labels and group large counts', async () => {
  const longQuestion = 'an-extremely-long-question-label-for-a-narrow-report-column';
  const rows = [
    { kind: 'sample', label: '', cell: -1, count: 987654321 },
    { kind: 'feedback-shown', label: longQuestion, cell: -1, count: 1234567 },
    { kind: 'feedback-answer', label: `${longQuestion}--an-extremely-long-answer`, cell: -1, count: 987654321 }
  ];
  const { get, open } = setupOverlay(async () => ({ ok: true, json: async () => ({ rows }) }));
  open();
  get('input[type=password]').value = 'test-token';
  get('.login').listeners.submit({ preventDefault() {} });
  await new Promise(setImmediate);

  assert.equal(get('.sample').textContent, '987,654,321 measured page loads');
  assert.equal(get('.feedback-rows').children[0].children[2].textContent, '1,234,567');
  assert.equal(get('.feedback-rows').children[1].children[2].textContent, '987,654,321');
  assert.match(client, /overflow-wrap:anywhere/);
});

test('the overlay ranks entry-speed spread and shows short-exposure counts and rates', async () => {
  const rows = [
    { label: 'folio-exit-v1', kind: 'pace-dwell', cell: 35, count: 12 },
    ...[
      ['pace-speed', 1, 12], ['pace-speed', 6, 2], ['pace-dwell', 16, 12],
      ['pace-dwell', 61, 2], ['pace-short', 6, 2], ['pace-return', 0, 1]
    ].map(([kind, cell, count]) => ({ label: 'intro-text-v1', kind, cell, count }))
  ];
  const { get, open } = setupOverlay(async () => ({ ok: true, json: async () => ({ rows }) }));
  open();
  get('input[type=password]').value = 'test-token';
  get('.login').listeners.submit({ preventDefault() {} });
  await new Promise(setImmediate);
  const [intro, folio] = get('.pacing-rows').children;
  assert.match(intro.children[0].textContent, /intro text v1.*entry spread ≥4.5 screens\/s/);
  assert.match(folio.children[0].textContent, /folio exit v1.*12 passes/);
  assert.ok(intro.children.some(node => node.textContent === 'Short exposures: 2 / 14 (14%).'));
  assert.ok(intro.children.some(node => node.textContent === 'Completed passes: 14. Interrupted passes: 0. Returns: 1 of 14 observed passes (7%).'));
  assert.deepEqual(intro.children.at(-1).children[1].children.map(row => row.children[1].textContent),
    ['0 / 12 (0%)', '2 / 2 (100%)']);
});

test('overlay labels sparse catcher speed evidence and counts completed and interrupted pass returns', async () => {
  const rows = [
    { label: 'intro-text-v1', kind: 'pace-dwell', cell: 136, count: 2 },
    { label: 'intro-text-v1', kind: 'pace-precatch', cell: 104, count: 1 },
    { label: 'intro-text-v1', kind: 'pace-interrupted', cell: 100, count: 1 },
    { label: 'intro-text-v1', kind: 'pace-return', cell: 100, count: 1 },
    { label: 'no-speed', kind: 'pace-dwell', cell: 136, count: 1 },
    { label: 'nav-only', kind: 'pace-jump', cell: 200, count: 2 }
  ];
  const { get, open } = setupOverlay(async () => ({ ok: true, json: async () => ({ rows }) }));
  open();
  get('input[type=password]').value = 'test-token';
  get('.login').listeners.submit({ preventDefault() {} });
  await new Promise(setImmediate);
  const reportRows = get('.pacing-rows').children;
  const catchRow = reportRows.find(row => row.children[0].textContent.includes('intro text v1'));
  const missingSpeedRow = reportRows.find(row => row.children[0].textContent.includes('no speed'));
  const navigation = reportRows.find(row => row.children[0].textContent.includes('nav only'));
  assert.ok(catchRow.children.some(node => node.textContent === 'Median before catch: 2–3 screens/s (1 measured of 3 observed passes).'));
  assert.ok(catchRow.children.some(node => node.textContent === 'Completed passes: 2. Interrupted passes: 1. Returns: 1 of 3 observed passes (33%).'));
  assert.ok(missingSpeedRow.children.some(node => node.textContent === 'Median before catch: unavailable (0 measured of 1 observed passes).'));
  assert.match(navigation.children[0].textContent, /navigation jump · 2 page loads/);
});

test('the overlay lists menu jumps without presenting an entry speed or short exposure', async () => {
  const rows = [{ label: 'intro-text-v1', kind: 'pace-jump', cell: 200, count: 2 }];
  const { get, open } = setupOverlay(async () => ({ ok: true, json: async () => ({ rows }) }));
  open();
  get('input[type=password]').value = 'test-token';
  get('.login').listeners.submit({ preventDefault() {} });
  await new Promise(setImmediate);
  const [jump] = get('.pacing-rows').children;
  assert.deepEqual(jump.children.map(node => node.textContent), [
    'intro text v1 · pointer · navigation jump · 2 page loads'
  ]);
});

test('Estimate step rows remain separate from component-state click rows', async () => {
  const rows = [...report,
    { kind: 'advance', label: 'features', cell: -1, count: 1 },
    { kind: 'state-click', label: 'menu-open--menu-contact', cell: -1, count: 4 }];
  const { get, open } = setupOverlay(async () => ({ ok: true, json: async () => ({ rows }) }));
  open();
  get('input[type=password]').value = 'test-token';
  get('.login').listeners.submit({ preventDefault() {} });
  await new Promise(setImmediate);

  get('.state-select').value = 'menu-open';
  get('.state-select').listeners.change();

  assert.deepEqual(get('.funnel tbody').children[0].children.map(cell => cell.textContent), ['features', 2, 1]);
  assert.deepEqual(get('.state-rows').children[0].children.map(cell => cell.textContent), ['menu contact', 4]);
});

test('the overlay shows section reach and allows an inactive component state to be read without drawing its map', async () => {
  const rows = [...report,
    { kind: 'depth-sample', label: '', cell: -1, count: 5 },
    { kind: 'depth', label: '', cell: 75, count: 3 },
    { kind: 'section-sample', label: 'folio', cell: -1, count: 5 },
    { kind: 'section-seen', label: 'folio', cell: -1, count: 3 },
    { kind: 'section-engaged', label: 'folio', cell: -1, count: 2 },
    { kind: 'state-click', label: 'menu-open--menu-contact', cell: -1, count: 4 },
    { kind: 'estimate-sent', label: 'enquiry', cell: -1, count: 1 }];
  const { get, open } = setupOverlay(async () => ({ ok: true, json: async () => ({ rows }) }));
  open();
  get('input[type=password]').value = 'test-token';
  get('.login').listeners.submit({ preventDefault() {} });
  await new Promise(setImmediate);
  assert.equal(get('.scroll-report').hidden, false);
  assert.deepEqual(get('.section-rows').children[0].children.map(cell => cell.textContent), ['Work', '3 / 5 (60%)', '2 / 3 (67%)']);
  assert.equal(get('.estimate-extra').textContent, 'Enquiry runs: 1 confirmed.');
  assert.equal(get('.maps').children.length, 2);
  get('.state-select').value = 'menu-open';
  get('.state-select').listeners.change();
  assert.equal(get('.state-counts').hidden, false);
  assert.deepEqual(get('.state-rows').children[0].children.map(cell => cell.textContent), ['menu contact', 4]);
  assert.equal(get('.maps').children.length, 0);
});

test('overlay pairs with the keypad, remembers the browser and offers passcode reset', async () => {
  const stored = new Map();
  const requests = [];
  const device = 'a'.repeat(64);
  let locked = false;
  const { get, open } = setupOverlay(async (url, options) => {
    requests.push({ url, ...options });
    if (url.endsWith('/v1/pin-pair')) return { ok: true, json: async () => ({ device }) };
    if (url.endsWith('/v1/pin-unlock')) {
      return locked
        ? { ok: false, status: 429, json: async () => ({ error: 'Pair this browser again using your passcode' }) }
        : { ok: true, json: async () => ({ token: 'test-PIN-session' }) };
    }
    return {
      ok: true,
      json: async () => ({ rows: report, pinPairing: options.headers.Authorization === 'Bearer test-token' })
    };
  }, stored);
  const clickKey = digit => get('.keypad').listeners.click({
    target: { closest: () => ({ dataset: { key: digit } }) }
  });
  const enterPin = async digits => {
    for (const digit of digits) clickKey(digit);
    await get('.pin-login').listeners.submit({ preventDefault() {} });
  };

  open();
  get('input[type=password]').value = 'test-token';
  get('.login').listeners.submit({ preventDefault() {} });
  await new Promise(setImmediate);
  assert.equal(get('.pair').hidden, false);
  get('.pair').listeners.click();
  assert.equal(get('.report').hidden, true);
  clickKey('8');
  clickKey('back');
  await enterPin('074268');
  assert.equal(get('.pin-label').textContent, 'Confirm your PIN');
  await enterPin('825460');
  assert.match(get('.status').textContent, /didn’t match/);
  assert.equal(requests.length, 1);
  await enterPin('074268');
  await enterPin('074268');
  assert.deepEqual(JSON.parse(requests.at(-1).body), { site: 'demo', device: '', pin: '074268' });
  assert.equal(requests.at(-1).headers.Authorization, 'Bearer test-token');
  assert.deepEqual([...stored], [['mwp-maps-reader:demo', device]]);
  assert.equal(get('.report').hidden, false);

  get('.close').listeners.click();
  open();
  assert.equal(get('.login').hidden, true);
  assert.equal(get('.pin-login').hidden, false);
  await enterPin('074268');
  assert.equal(requests.at(-1).headers.Authorization, 'Bearer test-PIN-session');
  assert.equal(get('.pair').hidden, true);
  assert.equal(get('.report').hidden, false);

  locked = true;
  get('.lock').listeners.click();
  await enterPin('074268');
  assert.equal(get('.login').hidden, false);
  assert.equal(get('.use-pin').hidden, true);
  assert.match(get('.status').textContent, /Pair this browser again/);
});


test('performance settings display counts and clear when the report filters change', async () => {
  const rows = [{ kind: 'perf-profile', label: 'settings-v1', cell: 5661, count: 8 }];
  const { get, open } = setupOverlay(async () => ({ ok: true, json: async () => ({ rows }) }));
  open();
  get('input[type=password]').value = 'test-token';
  get('.login').listeners.submit({ preventDefault() {} });
  await new Promise(setImmediate);
  assert.equal(get('.performance-report').hidden, false);
  const row = get('.performance-rows').children[0];
  assert.match(row.children[0].textContent, /high · 60 fps cap · Full mode · Reduced motion off · Automatic/);
  assert.equal(row.children[1].textContent, 8);
  get('select').value = 'tablet';
  get('select').listeners.change();
  assert.equal(get('.performance-report').hidden, true);
});

test('browser colour preference percentages exclude unclassified page loads and clear for older dates', async () => {
  let reportRows = [
    ...report,
    { kind: 'colour-scheme', label: 'dark', cell: -1, count: 3 },
    { kind: 'colour-scheme', label: 'light', cell: -1, count: 1 }
  ];
  const { get, open, enableColourSchemeReport } = setupOverlay(async () => ({ ok: true, json: async () => ({ rows: reportRows }) }));
  enableColourSchemeReport();
  open();
  get('input[type=password]').value = 'test-token';
  get('.login').listeners.submit({ preventDefault() {} });
  await new Promise(setImmediate);
  assert.equal(get('.colour-scheme-table').hidden, false);
  assert.deepEqual(get('.colour-scheme-rows').children.map(row => row.children.map(cell => cell.textContent)), [
    ['Dark', '3 / 4 (75%)'], ['Light', '1 / 4 (25%)']
  ]);

  reportRows = report;
  get('.refresh').listeners.click();
  await new Promise(setImmediate);
  assert.equal(get('.colour-scheme-report').hidden, false);
  assert.equal(get('.colour-scheme-table').hidden, true);
  assert.match(get('.colour-scheme-note').textContent, /No browser colour preference recorded/);
});
