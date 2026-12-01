import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const script = readFileSync(new URL('../public/maps.js', import.meta.url), 'utf8');
const attrs = new Map([['data-heatmap-zone', 'folio'], ['data-track', 'project-halstead']]);

function collector() {
  const events = new Map();
  const batches = [];
  const storage = new Map();
  const page = new URL('https://example.org/?campaign=secret#private');
  let viewport = 1280;
  const document = {
    currentScript: { src: page.origin + '/maps.js', dataset: { site: 'demo' } },
    addEventListener: (event, listener) => events.set(event, listener)
  };
  const window = { addEventListener: (event, listener) => events.set(event, listener) };
  class Element {
    isConnected = true;
    closest() { return this; }
    getAttribute(key) { return attrs.get(key); }
    getBoundingClientRect() { return { left: 10, top: 20, right: 170, bottom: 140, width: 160, height: 120 }; }
  }
  const context = {
    URL, URLSearchParams, Element, window, document, crypto, location: page,
    sessionStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
    setInterval() {}, setTimeout(fn) { fn(); }, clearTimeout() {},
    matchMedia: query => ({ matches: viewport <= Number(query.match(/\d+/)[0]) }),
    fetch: async (_, options) => { batches.push(JSON.parse(options.body)); return { status: 204 }; }
  };
  runInNewContext(script, context);
  const target = new Element();
  return {
    maps: window.MWPMaps, batches, storage, target,
    fire: (name, props) => events.get(name)({ target, isTrusted: true, clientX: 25, clientY: 35, ...props }),
    resize: width => { viewport = width; events.get('resize')(); }
  };
}

function total(batches, bp, kind, label, cell = -1) {
  return batches.filter(batch => batch.bp === bp).flatMap(batch => batch.rows)
    .filter(row => row[0] === kind && row[1] === label && row[2] === cell)
    .reduce((sum, row) => sum + row[3], 0);
}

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
