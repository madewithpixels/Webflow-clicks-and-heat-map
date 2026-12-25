import assert from 'node:assert/strict';
import test from 'node:test';
import { createVisitorChoice } from '../demo/visitor-choice.mjs';

function tab(storage, bus) {
  const calls = [];
  const listeners = {};
  const status = { textContent: '' };
  const buttons = Object.fromEntries(['allow', 'refuse', 'withdraw'].map(name => [name, {
    disabled: false, addEventListener: (_, fn) => { listeners[name] = fn; }
  }]));
  const maps = { setCollectionEnabled: value => calls.push(value) };
  createVisitorChoice({ storage, maps, status, buttons, subscribe: fn => bus.push(fn) });
  return { calls, buttons, listeners, status };
}

test('visitor choice refuses by default, persists refusal and restores it on reload', () => {
  const values = new Map();
  const store = { get: () => ({ getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) }) };
  const bus = [];
  const first = tab(store, bus);
  assert.equal(first.calls.at(-1), false);
  first.listeners.refuse();
  assert.equal(first.calls.at(-1), false);
  assert.match(first.status.textContent, /refused/i);
  first.listeners.allow(); // A later grant takes effect only after it is saved.
  assert.equal(first.calls.at(-1), true);
  const reloaded = tab(store, []);
  assert.equal(reloaded.calls.at(-1), true);
});

test('grant, withdrawal and storage events synchronize tabs and reloads', () => {
  const values = new Map();
  const key = 'mwp-demo-visitor-choice-v1';
  const store = { get: () => ({ getItem: k => values.get(k), setItem: (k, value) => values.set(k, value) }) };
  const bus = [];
  const one = tab(store, bus);
  const two = tab(store, bus);
  one.listeners.allow();
  assert.equal(one.calls.at(-1), true);
  bus[1]({ key, newValue: 'granted' });
  assert.equal(two.calls.at(-1), true);
  two.listeners.withdraw();
  assert.equal(two.calls.at(-1), false);
  bus[0]({ key, newValue: 'refused' });
  assert.equal(one.calls.at(-1), false);
  assert.equal(tab(store, []).calls.at(-1), false);
});

test('unavailable preference storage keeps collection off and prevents later grant', () => {
  for (const storage of [
    { get() { throw new Error('blocked'); } },
    { get: () => ({ getItem: () => null, setItem() { throw new Error('blocked'); } }) }
  ]) {
    const bus = [];
    const ui = tab(storage, bus);
    assert.equal(ui.calls.at(-1), false);
    if (!ui.buttons.allow.disabled) {
      assert.doesNotMatch(ui.status.textContent, /unavailable/i);
    }
    ui.listeners.allow();
    assert.equal(ui.calls.at(-1), false);
    assert.equal(ui.buttons.allow.disabled, true);
    assert.match(ui.status.textContent, /unavailable/i);
    bus[0]({ key: 'mwp-demo-visitor-choice-v1', newValue: 'granted' });
    assert.equal(ui.calls.at(-1), false);
    assert.match(ui.status.textContent, /unavailable/i);
  }
});
