import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const adapter = readFileSync(new URL('../webflow/staging.js', import.meta.url), 'utf8');
const pacing = readFileSync(new URL('../public/pace.js', import.meta.url), 'utf8');
const navigationHook = readFileSync(new URL('../webflow/home-navigation-hook.js', import.meta.url), 'utf8');
const install = readFileSync(new URL('../webflow/install.html', import.meta.url), 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];

test('startup queue buffers only opted-in allowlisted scalar events and drains in order', () => {
  const events = [];
  let loader;
  const appended = [];
  const handlers = new Map();
  const maps = { setCollectionEnabled: value => events.push({ collection: value }) };
  const legacy = new Map();
  const window = { dispatchEvent: event => events.push(event), addEventListener: (name, fn) => legacy.set(name, fn) };
  const context = {
    window, location: new URL('https://madewithpixels-dev.webflow.io/?mwp-maps-test'),
    URLSearchParams, URL, Date, Set, Object, Number,
    CustomEvent: class { constructor(type, options) { Object.assign(this, { type }, options); } },
    document: { readyState: 'loading', addEventListener: (name, fn) => handlers.set(name, fn),
      createElement: () => (loader = { dataset: {}, addEventListener(name, fn) { handlers.set(name, fn); } }),
      head: { append: script => appended.push(script) } }
  };
  runInNewContext(install, context);
  window.MWPMaps = maps;
  const arbitrary = { kind: 'jump', position: 120, from: 5, secret: 'drop', nested: { value: 1 } };
  assert.equal(window.__mwpStartupQueue.emit('navigation-jump', arbitrary), true);
  assert.equal(window.__mwpStartupQueue.emit('custom', { value: 1 }), false);
  assert.deepEqual(JSON.parse(JSON.stringify(window.__mwpStartupQueue.drain())), [{ kind: 'jump', position: 120, from: 5, type: 'navigation-jump' }]);
  assert.equal(window.__mwpStartupQueue.records.length, 0);
  handlers.get('load')(); // Delayed tracker load enables collection and only then appends the adapter.
  assert.equal(events.find(event => event.collection)?.collection, true);
  assert.equal(appended.length, 1, 'the adapter must wait until Home markup is parsed');
  handlers.get('DOMContentLoaded')();
  assert.equal(appended.length, 2);
  legacy.get('mwp:navigation-jump')({ detail: { position: 400, from: 120 } });
  window.__mwpStartupQueue.ready();
  assert.deepEqual(events.filter(event => event.detail).map(event => [event.detail.position, event.detail.buffered]), [[400, true]]);
  window.__mwpStartupQueue.setEnabled(false);
  assert.equal(window.__mwpStartupQueue.emit('navigation-jump', { position: 450, from: 400 }), false);
  assert.equal(window.__mwpStartupQueue.records.length, 0);
});

test('the staging adapter names Home fragment links and keeps Estimate fragments local', () => {
  for (const path of ['/', '/estimate']) {
    const links = ['#portfolio', '/#portfolio', '/estimate', 'https://example.test/#portfolio'].map(href => ({
      dataset: {}, getAttribute: () => href
    }));
    const panel = { dataset: {}, querySelectorAll: () => links };
    const menu = { dataset: {}, closest: () => ({ open: false }), getAttribute: () => 'menu' };
    runInNewContext(adapter, {
      window: { MWPMaps: {}, addEventListener() {} },
      location: new URL('https://madewithpixels-dev.webflow.io' + path),
      document: {
        querySelector: selector => selector.startsWith('summary.') ? menu : null,
        getElementById: () => panel, querySelectorAll: () => []
      },
      MutationObserver: class { observe() {} },
      setTimeout: () => 1,
    });
    assert.deepEqual(links.map(link => link.dataset.track), [
      path === '/' ? 'menu-work' : undefined, 'menu-work', 'menu-estimate', undefined
    ]);
  }
});

function homePacing({ currentIntro = false } = {}) {
  let y = 0;
  let phone = false;
  const height = () => phone ? 700 : 800;
  const rect = (top, height) => ({ top, height, bottom: top + height });
  const element = box => ({ getClientRects: () => [box()], getBoundingClientRect: box });
  const stage = (start, length, stageHeight, sticky) => Object.assign(element(() => {
    const size = stageHeight();
    const top = sticky() ? Math.min(Math.max(start - y, 0), start + length() - y - size) : start - y;
    return rect(top, size);
  }), { isSticky: sticky });
  const wallStage = stage(1250, () => 7000, height, () => true);
  const introStage = stage(8250, () => phone ? 939 : 2500, () => phone ? 939 : height(), () => !phone);
  const child = (parent, offset, size) => element(() => rect(parent.getBoundingClientRect().top + offset, size));
  const wall = Object.assign(element(() => rect(1250 - y, 7000)), { querySelector: () => wallStage });
  const intro = Object.assign(element(() => rect(8250 - y, phone ? 939 : 2500)), { querySelector: () => introStage });
  const nodes = {
    '.folio-wall': wall, '#about.intro': intro,
    [currentIntro ? '#about.intro .intro_sticky .is-twocol.top > h3' : '#about.intro h3.heading-16']:
      child(introStage, 350, 300),
    '#about.intro .brands .logo-mask': child(introStage, 300, 250)
  };
  const tagged = [];
  const signals = new Map();
  const motions = [];
  let measure;
  const window = {
    get scrollY() { return y; },
    addEventListener: (name, listener) => signals.set(name, listener),
    MWPMaps: {
      enablePacing: callback => { measure = callback; },
      paceMotion: (...args) => motions.push(args)
    }
  };
  runInNewContext(pacing + adapter, {
    window,
    document: {
      documentElement: { get clientHeight() { return height(); } },
      querySelector: selector => nodes[selector],
      querySelectorAll: selector => selector === '[data-heatmap-beat]' ? tagged : []
    },
    location: new URL('https://madewithpixels-dev.webflow.io/'),
    getComputedStyle: element => ({ top: '0px', position: element.isSticky() ? 'sticky' : 'relative' })
  });
  return {
    window, tagged, motions, signals, rect, element,
    measure: () => JSON.parse(JSON.stringify(measure(window.ScrollTrigger, y, height()))),
    scrollTo: value => { y = value; },
    usePhone: () => { phone = true; }
  };
}

test('Home staging measures the last pinned viewport and stable exposure on desktop and phone', () => {
  const scenario = homePacing();
  const desktop = scenario.measure();
  const byLabel = rows => Object.fromEntries(rows.map(({ label, start, end, visibleStart, visibleEnd }) =>
    [label, [start, end, visibleStart, visibleEnd]]));
  assert.deepEqual(byLabel(desktop), {
    'folio-exit-v1': [6650, 7450, 6650, 7450],
    'intro-text-v1': [7800, 10600, 7950, 10450],
    'logo-marquee-v1': [7750, 10500, 7875, 10375]
  });
  scenario.scrollTo(9050); // The intro is currently pinned.
  assert.deepEqual(scenario.measure(), desktop);
  scenario.scrollTo(11000); // The intro has released and passed.
  assert.deepEqual(scenario.measure(), desktop);
  scenario.usePhone();
  assert.deepEqual(byLabel(scenario.measure()), {
    'folio-exit-v1': [6850, 7550, 6850, 7550],
    'intro-text-v1': [7900, 8900, 8050, 8750],
    'logo-marquee-v1': [7850, 8800, 7975, 8675]
  });
});

test('Home staging measures the same intro exposure after the heading class is removed', () => {
  const published = homePacing({ currentIntro: true }).measure();
  const earlier = homePacing().measure();
  assert.ok(published.some(beat => beat.label === 'intro-text-v1'));
  assert.deepEqual(published, earlier);
});

test('Home staging uses an explicit trigger when it becomes available and forwards motion events', () => {
  const scenario = homePacing();
  const custom = Object.assign(scenario.element(() => scenario.rect(200, 200)), {
    dataset: { heatmapBeat: 'intro-text-v1', heatmapTrigger: 'intro', heatmapVisibleFrom: '0.25', heatmapVisibleTo: '0.75' }
  });
  scenario.tagged.push(custom);
  assert.equal(scenario.measure().length, 2);
  scenario.window.ScrollTrigger = {
    getById: id => id === 'intro' && { start: 100, end: 500 }
  };
  assert.deepEqual(scenario.measure().find(row => row.label === 'intro-text-v1'), {
    label: 'intro-text-v1', start: 100, end: 500, visibleStart: 200, visibleEnd: 400, shortMs: 300
  });
  scenario.signals.get('mwp:scroll-motion')({
    detail: { kind: 'catch', position: 420, durationMs: 600, from: 110, incomingPxPerSecond: 3400 }
  });
  assert.deepEqual(JSON.parse(JSON.stringify(scenario.motions)),
    [['catch', 420, 600, { from: 110, incomingPxPerSecond: 3400 }]]);
  scenario.scrollTo(500);
  scenario.signals.get('mwp:startup-event')({
    detail: { type: 'scroll-motion', buffered: true, kind: 'catch', position: 420, from: 110, durationMs: 600 }
  });
  assert.equal(scenario.motions.length, 1, 'a completed catch must not tag a later scroll');
});

test('the Home navigation hook passes the actual scroll positions only on staging', () => {
  const scenario = homePacing();
  scenario.scrollTo(100);
  scenario.window.dispatchEvent = event => scenario.signals.get(event.type)(event);
  const context = {
    window: scenario.window, location: new URL('https://madewithpixels-dev.webflow.io/'),
    CustomEvent: class { constructor(type, options) { Object.assign(this, { type }, options); } }
  };
  runInNewContext(navigationHook + '\nrecordNavigationJump(1200);', context);
  context.location = new URL('https://madewithpixels.co.uk/');
  context.window.dispatchEvent = () => assert.fail('The custom domain must not send a jump signal.');
  runInNewContext(navigationHook + '\nrecordNavigationJump(1400);', context);
  assert.deepEqual(JSON.parse(JSON.stringify(scenario.motions)), [['jump', 1200, 0, { from: 100 }]]);
});

test('Estimate counts Webflow confirmation separately from a form submission and a failed response', () => {
  const calls = [];
  const listeners = new Map();
  const observers = new Map();
  const ajaxListeners = new Map();
  const ajax = {
    on(name, callback) { ajaxListeners.set(name, callback); return this; },
    off(name) { ajaxListeners.delete(name); return this; }
  };
  let shown;
  let redirects = false;
  const success = { getClientRects: () => shown === 'success' ? [{}] : [] };
  const failure = { getClientRects: () => shown === 'failure' ? [{}] : [] };
  const wrapper = { querySelector: selector => selector === '.w-form-done' ? success : failure };
  const form = {
    isConnected: true,
    closest: () => wrapper,
    getAttribute: () => redirects ? '/estimate-consultation-success' : null,
    addEventListener: (name, listener) => listeners.set(name, listener)
  };
  const progress = { getAttribute: () => '1' };
  const root = {
    dataset: {},
    querySelector: selector => ({ '[data-mwp="progress"]': progress,
      'form [data-mwp="book-first"]': { closest: () => form } })[selector],
    querySelectorAll: selector => selector === '[data-stage]' ? [{ dataset: { stage: 'features' } }] : [],
    addEventListener: (name, listener) => listeners.set(name, listener)
  };
  runInNewContext(adapter, {
    document: { querySelector: () => root, documentElement: { getAttribute: () => 'fixture-site-id' } },
    window: { jQuery: () => ajax, MWPMaps: { beginEstimate() {}, estimateEnquiry: value => calls.push(value), flush: () => calls.push('flush') } },
    location: new URL('https://madewithpixels-dev.webflow.io/estimate'),
    MutationObserver: class {
      constructor(callback) { this.callback = callback; }
      observe(target) { observers.set(target, this.callback); }
    }
  });
  shown = 'success';
  observers.get(success)([{ target: success }]);
  listeners.get('invalid')({ isTrusted: true });
  listeners.get('submit')({ isTrusted: true });
  shown = 'failure';
  observers.get(failure)([{ target: failure }]);
  listeners.get('submit')({ isTrusted: true });
  shown = 'success';
  observers.get(success)([{ target: success }]);
  observers.get(success)([{ target: success }]);
  assert.deepEqual(calls, ['invalid', 'attempt', 'failed', 'attempt', 'sent', 'flush']);

  calls.length = 0;
  redirects = true;
  const submit = { isTrusted: true, eventPhase: 1 };
  listeners.get('submit')(submit);
  const request = {};
  const settings = { url: 'https://webflow.com/api/v1/form/fixture-site-id', type: 'POST' };
  ajaxListeners.get('ajaxSend')(null, request, settings);
  submit.eventPhase = 0;
  const unrelated = {};
  ajaxListeners.get('ajaxSend')(null, unrelated, settings);
  ajaxListeners.get('ajaxSuccess')(null, unrelated, settings, { code: 200 });
  ajaxListeners.get('ajaxSuccess')(null, request, settings, { code: 400 });
  assert.deepEqual(calls, ['attempt']);
  ajaxListeners.get('ajaxSuccess')(null, request, settings, { code: 200 });
  assert.deepEqual(calls, ['attempt', 'sent', 'flush']);
  assert.equal(ajaxListeners.size, 0);
});

test('Webflow estimate adapter follows committed progress and records a terminal view once', () => {
  const calls = [];
  const stages = ['project_type', 'website_size', 'brand_state'];
  const maps = {
    beginEstimate: (...args) => calls.push(['begin', ...args]),
    estimateTransition: (...args) => calls.push(['transition', ...args])
  };
  let value = '1';
  let progressChanged;
  let terminalChanged;
  let pending = [];
  const progress = { getAttribute: () => value };
  const root = {
    querySelector: selector => selector === '[data-mwp="progress"]' ? progress : null,
    querySelectorAll: selector => selector === '[data-stage]' ? stages.map(stage => ({ dataset: { stage } })) : [],
    addEventListener(name, listener) {
      assert.equal(name, 'mwp:view');
      terminalChanged = listener;
    }
  };
  runInNewContext(adapter, {
    window: { MWPMaps: maps }, document: { querySelector: () => root },
    location: new URL('https://madewithpixels-dev.webflow.io/estimate'),
    MutationObserver: class {
      constructor(callback) { progressChanged = callback; }
      observe(target, options) {
        assert.equal(target, progress);
        assert.equal(options.attributeFilter[0], 'aria-valuenow');
      }
      takeRecords() { const records = pending; pending = []; return records; }
    }
  });
  assert.deepEqual(calls, [['begin', 'project_type']]);
  value = '2';
  progressChanged([{ oldValue: '1' }]);
  value = '1';
  progressChanged([{ oldValue: '2' }]);
  value = '4';
  pending = [{ oldValue: '1' }, { oldValue: '2' }, { oldValue: '3' }];
  terminalChanged({ detail: { view: 'result' } });
  terminalChanged({ detail: { view: 'book' } });
  assert.deepEqual(calls, [
    ['begin', 'project_type'],
    ['transition', 'project_type', 'website_size', 'forward'],
    ['transition', 'website_size', 'project_type', 'back'],
    ['transition', 'project_type', 'website_size', 'forward'],
    ['transition', 'website_size', 'brand_state', 'forward'],
    ['transition', 'brand_state', 'result', 'forward']
  ]);
});

test('inline Estimate starts tracking when its progress value becomes valid', () => {
  const calls = [];
  let value = null;
  let progressChanged;
  const root = {
    dataset: {},
    querySelector(selector) {
      if (selector === '[data-mwp="progress"]') return { getAttribute: () => value };
      if (selector === 'form [data-mwp="book-first"]') return {};
      return null;
    },
    querySelectorAll: selector => selector === '[data-stage]'
      ? ['project_type', 'features'].map(stage => ({ dataset: { stage } })) : [],
    addEventListener() {}
  };
  runInNewContext(adapter, {
    window: {
      MWPMaps: {
        beginEstimate: (...args) => calls.push(['begin', ...args]),
        estimateTransition: (...args) => calls.push(['transition', ...args])
      }
    },
    document: { querySelector: () => root },
    location: new URL('https://madewithpixels-dev.webflow.io/estimate'),
    MutationObserver: class {
      constructor(callback) { progressChanged = callback; }
      observe() {}
    }
  });
  assert.equal(root.dataset.heatmapFinalStep, 'features');
  assert.deepEqual(calls, []);

  value = '1.5';
  progressChanged([{ oldValue: null }]);
  assert.deepEqual(calls, []);

  // Webflow sets the first question and advances before the observer runs.
  value = '2';
  progressChanged([{ oldValue: '1.5' }, { oldValue: '1' }]);
  assert.deepEqual(calls, [
    ['begin', 'project_type'],
    ['transition', 'project_type', 'features', 'forward']
  ]);
});

test('Estimate startup waits for late markup once and disconnects after initialisation', () => {
  const calls = [];
  const observers = [];
  let progress = null;
  let stages = [];
  const root = {
    dataset: {}, isConnected: true,
    querySelector: selector => selector === '[data-mwp="progress"]' ? progress : null,
    querySelectorAll: selector => selector === '[data-stage]' ? stages.map(stage => ({ dataset: { stage } })) : [],
    addEventListener() {}
  };
  const document = { documentElement: {}, querySelector: () => root };
  const window = { MWPMaps: {
    beginEstimate: (...args) => calls.push(['begin', ...args]),
    estimateTransition: (...args) => calls.push(['transition', ...args])
  } };
  runInNewContext(adapter, {
    window, document, location: new URL('https://madewithpixels-dev.webflow.io/estimate'),
    setTimeout: callback => { observers.timeout = callback; return 1; }, clearTimeout() {},
    MutationObserver: class {
      constructor(callback) { this.callback = callback; this.disconnected = false; observers.push(this); }
      observe() {}
      disconnect() { this.disconnected = true; }
    }
  });
  const startup = observers[0];
  assert.equal(startup.disconnected, false);
  startup.callback([]); // Root exists; required Estimate markup is still arriving.
  progress = { getAttribute: () => '1' };
  startup.callback([]); // Progress exists; the stage list is still arriving.
  stages = ['project_type'];
  startup.callback([]);
  startup.callback([]);
  assert.equal(startup.disconnected, true);
  assert.deepEqual(calls, [['begin', 'project_type']]);
  assert.equal(observers.length, 2); // One startup observer and one progress observer.
});

test('Estimate startup observer stops after its bounded wait when required markup is absent', () => {
  const observers = [];
  let timeout;
  runInNewContext(adapter, {
    window: { MWPMaps: {} }, document: { documentElement: {}, querySelector: () => null },
    location: new URL('https://madewithpixels-dev.webflow.io/estimate'),
    setTimeout: callback => { timeout = callback; return 1; }, clearTimeout() {},
    MutationObserver: class {
      constructor(callback) { this.callback = callback; this.disconnected = false; observers.push(this); }
      observe() {}
      disconnect() { this.disconnected = true; }
    }
  });
  timeout();
  assert.equal(observers[0].disconnected, true);
});

test('repeated Estimate adapter startup does not attach duplicate listeners or counts', () => {
  const calls = [];
  const listeners = [];
  const root = {
    dataset: {},
    querySelector: selector => selector === '[data-mwp="progress"]' ? { getAttribute: () => '1' } : null,
    querySelectorAll: selector => selector === '[data-stage]' ? [{ dataset: { stage: 'project_type' } }] : [],
    addEventListener: (...args) => listeners.push(args)
  };
  const context = {
    window: { MWPMaps: { beginEstimate: (...args) => calls.push(args) } },
    document: { querySelector: () => root },
    location: new URL('https://madewithpixels-dev.webflow.io/estimate'),
    MutationObserver: class { observe() {} takeRecords() { return []; } disconnect() {} }
  };
  runInNewContext(adapter, context);
  runInNewContext(adapter, context);
  assert.deepEqual(calls, [['project_type']]);
  assert.equal(listeners.filter(([name]) => name === 'mwp:view').length, 1);
});
