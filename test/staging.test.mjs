import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const adapter = readFileSync(new URL('../webflow/staging.js', import.meta.url), 'utf8');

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
