import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const client = readFileSync(new URL('../public/maps.js', import.meta.url), 'utf8');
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
  focus() {}
  replaceChildren() { this.children = []; }
  insertRow() { const row = new Node(); this.append(row); return row; }
  insertCell() { const cell = new Node(); this.append(cell); return cell; }
  addEventListener(name, listener) { this.listeners[name] = listener; }
  removeEventListener(name) { delete this.listeners[name]; }
}

test('overlay refreshes reports and follows zone and control rectangles after scroll and resize', async () => {
  let width = 1320;
  let scroll = 0;
  let rectWidth = 480;
  let reportRows = report;
  const requests = [];
  const frame = new Map();
  let frameId = 0;
  const resizeHandlers = [];
  const nodes = new Map();
  const root = new Node();
  const zone = new Node();
  const button = new Node();
  zone.getAttribute = () => 'folio';
  button.getAttribute = () => 'project-halstead';
  zone.getBoundingClientRect = () => ({
    left: 100, right: 100 + rectWidth, top: 400 - scroll, bottom: 640 - scroll, width: rectWidth, height: 240
  });
  button.getBoundingClientRect = () => ({
    left: 110, right: 210, top: 450 - scroll, bottom: 485 - scroll, width: 100, height: 35
  });
  const get = selector => {
    if (!nodes.has(selector)) nodes.set(selector, new Node());
    return nodes.get(selector);
  };
  const document = {
    body: new Node(), documentElement: root,
    currentScript: { src: 'https://example.org/maps.js', dataset: { site: 'demo' } },
    addEventListener() {},
    querySelector: selector => selector === '[data-heatmap-final-step]' ? { getAttribute: () => 'features' } : null,
    querySelectorAll: selector => selector === '[data-track]' ? [button] : [zone],
    createElement: () => Object.assign(new Node(), {
      attachShadow: () => Object.assign(new Node(), { querySelector: get })
    })
  };
  const window = {
    addEventListener(name, callback) { if (name === 'resize') resizeHandlers.push(callback); },
    removeEventListener() {}
  };
  runInNewContext(client, {
    window, document, Element: Node, HTMLElement: Node, location: new URL('https://example.org/'),
    URL, URLSearchParams, AbortController, sessionStorage: { getItem() {}, setItem() {} },
    matchMedia: query => ({ matches: width <= Number(query.match(/\d+/)[0]) }),
    get innerWidth() { return width; }, innerHeight: 900,
    setInterval() {}, setTimeout() {}, clearTimeout() {},
    requestAnimationFrame(cb) { frame.set(++frameId, cb); return frameId; },
    cancelAnimationFrame(id) { frame.delete(id); },
    fetch: async url => {
      requests.push(url);
      return { ok: true, json: async () => ({ rows: reportRows }) };
    }
  });
  const tick = () => {
    const callbacks = [...frame.values()];
    frame.clear();
    for (const cb of callbacks) cb();
  };

  window.MWPMaps.open();
  get('input[type=password]').value = 'test-token';
  get('.login').listeners.submit({ preventDefault() {} });
  await new Promise(setImmediate);
  const [mark, tag] = get('.maps').children;
  assert.equal(get('.sample').textContent, '10 measured page loads');
  assert.deepEqual(get('tbody').children[0].children.map(cell => cell.textContent), ['features', 2, 'Final step']);
  assert.equal(mark.style.transform, 'translate(100px,400px)');
  assert.equal(mark.style.width, '480px');
  assert.equal(mark.children[0].style.gridColumn, 2);
  assert.equal(mark.children[0].style.gridRow, 2);
  assert.equal(tag.style.transform, 'translate(150px,434px)');

  scroll = 280;
  tick();
  assert.equal(mark.style.transform, 'translate(100px,120px)');
  assert.equal(tag.style.transform, 'translate(150px,154px)');

  rectWidth = 600;
  width = 1440;
  resizeHandlers.forEach(callback => callback());
  tick();
  assert.equal(mark.style.width, '600px');

  width = 390;
  resizeHandlers.forEach(callback => callback());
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
  assert.deepEqual(get('tbody').children[0].children.map(cell => cell.textContent), ['features', 2, 1]);
});
