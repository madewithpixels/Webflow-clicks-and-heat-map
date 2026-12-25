import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const project = new URL('../', import.meta.url);
const read = name => readFile(new URL(name, project), 'utf8');
const [pace, compare, tracker] = await Promise.all(['public/pace.js', 'public/compare.js', 'public/maps.js'].map(read));
const baselineRevision = 'a6f3d99';
const before = execFileSync('git', ['show', baselineRevision + ':public/maps.js'], { cwd: project, encoding: 'utf8' });
const origin = 'https://benchmark.invalid';
const trials = Number(process.env.MAPS_BENCH_TRIALS ?? 3);
const cpuRate = Number(process.env.MAPS_BENCH_CPU_RATE ?? 1);
assert.ok(Number.isInteger(trials) && trials > 0 && trials <= 12, 'MAPS_BENCH_TRIALS must be from 1 to 12');

assert.ok(Number.isFinite(cpuRate) && cpuRate >= 1 && cpuRate <= 8, 'MAPS_BENCH_CPU_RATE must be from 1 to 8');

const sections = Array.from({ length: 8 }, (_, zone) => {
  const controls = Array.from({ length: 12 }, (_, button) =>
    `<button data-track="control-${zone}-${button}">Control ${zone}-${button}</button>`).join('');
  return `<section data-heatmap-zone="zone-${zone}" data-heatmap-exposure="zone-${zone}">${controls}</section>`;
}).join('');
const rows = [{ kind: 'sample', label: '', cell: -1, count: 6 }];
for (let zone = 0; zone < 8; zone += 1) {
  rows.push({ kind: 'click', label: 'zone-' + zone, cell: 40, count: 3 });
  for (let button = 0; button < 12; button += 1) {
    rows.push({ kind: 'click', label: `control-${zone}-${button}`, cell: -1, count: 2 });
  }
}

const scenarios = [
  { label: 'No tracker', tracker: false },
  { label: 'Collection off', tracker: true },
  { label: 'Collection on', tracker: true, collecting: true },
  { label: 'Lite collection', tracker: true, collecting: true, lite: true },
  { label: 'Legacy report', tracker: true, report: true, legacy: true },
  { label: 'Current report', tracker: true, report: true }
];
const reportPasscode = 'benchmark-disposable-reader';
const browser = await chromium.launch({
  channel: process.env.MAPS_QA_CHROME ? undefined : 'chrome',
  executablePath: process.env.MAPS_QA_CHROME
});

try {
  console.log(JSON.stringify({ chrome: browser.version(), baselineRevision, trials, cpuRate, zones: 8, controls: 96 }));
  const measurements = new Map(scenarios.map(scenario => [scenario.label, []]));
  for (let trial = 0; trial < trials; trial += 1) {
    // Rotate scenario order so the same mode is not always first or last.
    const offset = trial % scenarios.length;
    for (const scenario of [...scenarios.slice(offset), ...scenarios.slice(0, offset)]) {
      measurements.get(scenario.label).push(await measure(scenario));
    }
  }
  for (const [label, samples] of measurements) {
    const middle = name => median(samples.map(s => s[name]));
    console.log(JSON.stringify({ label,
      scrollP95Ms: middle('scrollP95Ms'), idleReads: middle('idleReads'),
      heapDeltaKiB: middle('heapDeltaKiB'), listenerDelta: middle('listenerDelta'),
      repeatHeapDeltaKiB: samples[0].repeatHeapDeltaKiB == null ? null : middle('repeatHeapDeltaKiB'),
      repeatListenerDelta: samples[0].repeatListenerDelta == null ? null : middle('repeatListenerDelta'),
      uploads: middle('uploads'), submittedRows: middle('submittedRows'), bytes: middle('bytes'),
      tempoRows: middle('tempoRows'), settingsRows: middle('settingsRows')
    }));
  }
} finally {
  await browser.close();
}

async function measure(scenario) {
  const context = await browser.newContext({ viewport: { width: 1200, height: 750 }, serviceWorkers: 'block' });
  const page = await context.newPage();
  const batches = [];
  try {
    await page.addInitScript(() => {
      const getRect = Element.prototype.getBoundingClientRect;
      window.benchReads = 0;
      Element.prototype.getBoundingClientRect = function (...args) {
        if (this.matches('[data-heatmap-zone], [data-track]')) window.benchReads += 1;
        return getRect.apply(this, args);
      };
    });
    await context.route('**/*', async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname === '/') {
        const html = `<!doctype html><html lang="en"${scenario.lite ? ' data-lite' : ''}><head><meta charset="utf-8">
          <style>body{margin:0}section{box-sizing:border-box;height:900px;padding:60px}
          button{display:inline-block;margin:4px}details{position:fixed;bottom:0;right:0;z-index:2}</style>
          </head><body><details><summary>Fixture menu</summary>Menu state</details>${sections}
          <script>window.MWPPerf={tier:'${scenario.lite ? 'low' : 'high'}',fps:${scenario.lite ? '25' : '60'},input:'pointer'};</script>
          ${scenario.tracker ? '<script src="/maps.js" data-site="benchmark" data-endpoint="' + origin + '"></script>' : ''}</body></html>`;
        return route.fulfill({ contentType: 'text/html', body: html });
      }
      if (url.pathname === '/maps.js') {
        return route.fulfill({ contentType: 'text/javascript', body: [pace, compare, scenario.legacy ? before : tracker].join('\n') });
      }
      if (url.pathname === '/v1/report') {
        const valid = (await request.allHeaders()).authorization === 'Bearer ' + reportPasscode;
        return route.fulfill(valid ? { json: { rows } } : { status: 401, json: { error: 'Passcode required' } });
      }
      if (url.pathname === '/v1/collect' && request.method() === 'POST') {
        batches.push(request.postData());
        return route.fulfill({ status: 204 });
      }
      return route.abort();
    });
    const cdp = await context.newCDPSession(page);
    if (cpuRate > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpuRate });
    await page.goto(origin);
    await page.evaluate(collecting => {
      const maps = window.MWPMaps;
      maps?.enableScrollReport();
      maps?.enablePerformanceReport();
      maps?.enablePacing(() => [{
        label: 'benchmark-beat-v1', start: 350, end: 1550, visibleStart: 350, visibleEnd: 1550, shortMs: 300
      }]);
      maps?.setCollectionEnabled(collecting);
    }, Boolean(scenario.collecting));
    const beforeMemory = await memory(cdp);
    if (scenario.report) await openReport(page);
    const idleReads = await page.evaluate(async () => {
      await new Promise(requestAnimationFrame);
      const before = window.benchReads;
      for (let i = 0; i < 30; i += 1) await new Promise(requestAnimationFrame);
      return window.benchReads - before;
    });
    const times = await page.evaluate(async () => {
      const durations = [];
      let previous = await new Promise(requestAnimationFrame);
      for (let frame = 1; frame <= 48; frame += 1) {
        scrollTo(0, frame * 125);
        if (frame % 12 === 0) document.querySelector('details').open = frame % 24 === 0;
        const now = await new Promise(requestAnimationFrame);
        durations.push(now - previous);
        previous = now;
      }
      return durations;
    });
    for (const width of [980, 760, 460, 1200]) await page.setViewportSize({ width, height: 750 });
    await page.evaluate(() => {
      window.MWPPerf.tier = 'mid';
      window.MWPPerf.fps = 30;
      window.dispatchEvent(new Event('mwp:perf'));
      scrollTo(0, 0);
    });
    let warmMemory;
    if (scenario.report) {
      const close = page.getByRole('button', { name: 'Close interaction maps' });
      await close.click();
      warmMemory = await memory(cdp);
      for (let round = 0; round < 4; round += 1) {
        await openReport(page);
        await close.click();
      }
    }
    await page.evaluate(() => window.MWPMaps?.flush());
    const afterMemory = await memory(cdp);
    const aggregate = batches.flatMap(body => JSON.parse(body).rows);
    const tempoRows = aggregate.filter(row => row[0] === 'pace-dwell').length;
    const settingsRows = aggregate.filter(row => row[0] === 'perf-profile').length;
    if (!scenario.collecting) assert.equal(aggregate.length, 0, scenario.label);
    if (scenario.collecting) assert.ok(settingsRows >= 2, scenario.label + ' should record both settings');
    if (scenario.lite) assert.equal(tempoRows, 0, 'Lite must leave out pinned pacing');
    if (scenario.collecting && !scenario.lite) assert.ok(tempoRows >= 1, 'Full collection should record a pacing pass');
    if (scenario.report && !scenario.legacy) assert.equal(idleReads, 0, 'The current report should perform no idle marker reads');
    return { scrollP95Ms: percentile(times, 0.95), idleReads,
      heapDeltaKiB: (afterMemory.heap - beforeMemory.heap) / 1024,
      listenerDelta: afterMemory.listeners - beforeMemory.listeners,
      repeatHeapDeltaKiB: warmMemory ? (afterMemory.heap - warmMemory.heap) / 1024 : null,
      repeatListenerDelta: warmMemory ? afterMemory.listeners - warmMemory.listeners : null, uploads: batches.length,
      submittedRows: aggregate.length, bytes: batches.reduce((n, body) => n + Buffer.byteLength(body), 0), tempoRows, settingsRows };
  } finally {
    await context.close();
  }
}

async function openReport(page) {
  await page.evaluate(() => window.MWPMaps.open());
  await page.getByLabel('Read passcode').fill(reportPasscode);
  await page.getByRole('button', { name: 'Unlock', exact: true }).click();
  await page.getByText('6 measured page loads', { exact: true }).waitFor();
}

async function memory(cdp) {
  await cdp.send('HeapProfiler.collectGarbage');
  const [{ usedSize }, { jsEventListeners }] = await Promise.all([
    cdp.send('Runtime.getHeapUsage'),
    cdp.send('Memory.getDOMCounters')
  ]);
  return { heap: usedSize, listeners: jsEventListeners };
}

function percentile(values, fraction) {
  const ordered = [...values].sort((a, b) => a - b);
  return ordered[Math.ceil(ordered.length * fraction) - 1];
}

function median(values) {
  return Number(percentile(values, 0.5).toFixed(2));
}
