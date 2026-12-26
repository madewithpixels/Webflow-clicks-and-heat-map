import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { chromium } from 'playwright-core';
import { sqliteD1 } from './sqlite-d1.mjs';
import stagingWorker from '../worker.mjs';
import { diagnosePage } from '../webflow/diagnose-page.mjs';

const root = new URL('../', import.meta.url);
const fixturePath = await mkdtemp(join(tmpdir(), 'maps-browser-'));
const fixture = pathToFileURL(fixturePath + '/');
execFileSync(process.execPath, ['qa/prepare.mjs', '00000000-0000-4000-8000-000000000001', fixturePath], { cwd: root });
const { default: worker } = await import(new URL('worker.mjs', fixture));
const { default: sites } = await import(new URL('sites.json', fixture), { with: { type: 'json' } });
const [originA, originB] = Object.values(sites).map(site => site.origins[0]);
const assets = new Map([
  ['/estimate', ['estimate.html', 'text/html']],
  ['/maps.js', ['maps.js', 'text/javascript']],
  ['/fixture.js', ['fixture.js', 'text/javascript']],
  ['/webflow/staging.js', ['webflow/staging.js', 'text/javascript']]
]);
const db = new DatabaseSync(':memory:');
for (const file of ['0001_interaction_maps.sql', '0002_reader_devices.sql']) {
  db.exec(await readFile(new URL('migrations/' + file, fixture), 'utf8'));
}
const token = randomBytes(24).toString('hex');
const env = { DB: sqliteD1(db), MAPS_READ_TOKEN: token };
const collect = [];
const reads = [];
const receipts = [];
let loseCollectResponse = false;
let failReport = false;
let holdReport;
let holdUpload;
function pauseResponse() {
  let started, release, settled;
  const ready = new Promise(resolve => { started = resolve; });
  const wait = new Promise(resolve => { release = resolve; });
  const done = new Promise(resolve => { settled = resolve; });
  return { ready, wait, done, started, release, settled };
}
const work = db.prepare('SELECT total_changes() AS count');
let browser;
try {
  browser = await chromium.launch({
    channel: process.env.MAPS_QA_CHROME ? undefined : 'chrome',
    executablePath: process.env.MAPS_QA_CHROME
  });
  const context = await browser.newContext({ viewport: { width: 1200, height: 750 }, colorScheme: 'light', serviceWorkers: 'block' });
  await context.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (![originA, originB].includes(url.origin)) return route.abort();
    const [file, contentType] = assets.get(url.pathname) ?? [];
    if (file) {
      return route.fulfill({ contentType, body: await readFile(new URL('assets/' + file, fixture)) });
    }
    const method = request.method();
    if (failReport && url.pathname === '/v1/report' && method === 'GET') {
      failReport = false;
      return route.fulfill({ status: 503, headers: {
        'access-control-allow-origin': (await request.allHeaders()).origin
      }, json: { error: 'Fixture report temporarily unavailable' } });
    }
    const body = request.postDataBuffer();
    const incoming = new Request(url, { method, body: body ?? undefined, headers: await request.allHeaders() });
    const before = work.get().count;
    const delayedReport = holdReport && url.pathname === '/v1/report' && method === 'GET' ? holdReport : null;
    if (delayedReport) {
      holdReport = undefined;
      delayedReport.started();
    }
    const response = await worker.fetch(incoming, env);
    const changed = work.get().count - before;
    const result = await response.text();
    if (url.pathname === '/v1/collect' && method === 'POST') {
      const { batch, rows } = JSON.parse(body);
      receipts.push(batch);
      if (!response.ok) console.error('Fixture upload refused', response.status, result, incoming.headers.get('origin'), JSON.stringify(rows));
      collect.push({ status: response.status, bytes: body.length, rows: rows.length, changed });
      if (holdUpload && response.status === 204) {
        const pending = holdUpload;
        holdUpload = undefined;
        pending.started();
        await pending.wait;
        return route.abort('failed');
      }
      if (loseCollectResponse && response.status === 204) {
        loseCollectResponse = false;
        return route.abort('failed');
      }
    }
    if (url.pathname === '/v1/report' && method === 'GET' && response.ok) reads.push(JSON.parse(result).rows.length);
    if (delayedReport) {
      await delayedReport.wait;
      await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: result })
        .catch(() => {}); // Chrome may already have aborted the superseded request.
      delayedReport.settled();
    } else {
      await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: result });
    }
  });
  context.setDefaultTimeout(7000);
  const page = await context.newPage();
  const pendingErrors = [];
  page.on('pageerror', error => pendingErrors.push(error.message));
  const at = (origin, suffix = '') => origin + '/estimate' + suffix;
  const ready = text => page.getByText(text, { exact: true }).waitFor();
  const flush = () => page.evaluate(() => window.MWPMaps.flush());
  const control = name => page.locator(`[data-track="${name}"]`);
  const count = (site, kind, label = '', cell = -1) => db.prepare(
    'SELECT COALESCE(SUM(count),0) AS count FROM totals WHERE site=? AND kind=? AND label=? AND (? IS NULL OR cell=?)'
  ).get(site, kind, label, cell, cell).count;
  const expectCount = (kind, label, expected, cell, site = 'qa-main') => {
    const observed = count(site, kind, label, cell);
    assert.equal(observed, expected, `${site} ${kind} ${label}: expected ${expected}, observed ${observed}`);
  };
  async function diagnostic(site) {
    const policy = sites[site].pages['/estimate'];
    const issues = await page.evaluate(({ code, policy }) => {
      const run = new Function('return (' + code + ')')();
      return run(document, policy);
    }, { code: diagnosePage.toString(), policy });
    assert.deepEqual(issues, [], `${site} rendered policy issues: ${issues.join(', ')}`);
  }

  await page.goto(at(originA));
  await ready('Collection off');
  await control('fixture-click').click();
  await flush();
  assert.equal(collect.length, 0, 'ordinary click created an upload');
  expectCount('sample', '', 0);
  console.log('PASS ordinary visit produces no upload');

  await page.goto(at(originA, '?mwp-maps-test&late'));
  await ready('Test collection ready');
  await page.locator('[data-track="estimate-next"]').waitFor();
  await diagnostic('qa-main');
  await page.getByRole('button', { name: 'Yes', exact: true }).click();
  await control('fixture-click').click();
  await control('working').click();
  await control('slow').click();
  await page.locator('#slow').waitFor();
  await control('unresponsive').click();
  // The collector gives the control one second to show a response.
  await page.waitForTimeout(1100);
  for (let i = 0; i < 3; i += 1) await control('repeat').click();
  await control('estimate-next').click({ force: true });
  await page.locator('#qa-answer').check();
  await control('estimate-next').click();
  await control('estimate-back').click();
  await control('estimate-next').click();
  const submit = page.getByRole('button', { name: 'Submit test enquiry' });
  await submit.click();
  await page.getByLabel('Email').fill('fixture@example.invalid');
  await submit.click();
  await page.locator('.w-form-fail').waitFor();
  await submit.click();
  await page.locator('.w-form-done').waitFor();
  // Advance across the bounded synthetic beat over multiple browser frames.
  await page.evaluate(() => scrollTo(0, 0));
  await page.locator('[data-heatmap-zone="estimate"]').waitFor();
  await page.evaluate(async () => {
    const maximum = document.documentElement.scrollHeight - innerHeight;
    for (let y = 0; y <= maximum; y += 70) {
      scrollTo(0, y);
      await new Promise(requestAnimationFrame);
    }
  });
  await flush();
  for (const [kind, label, expected, cell] of [
    ['sample', '', 1], ['colour-scheme', 'light', 1], ['click', 'fixture-click', 1],
    ['state-click', 'project_type--estimate-next', 3], ['reach', 'project_type', 1],
    ['reach', 'features', 1], ['advance', 'project_type', 1],
    ['feedback-shown', 'fixture-question', 1], ['feedback-answer', 'fixture-question--yes', 1],
    ['repeat-click', 'repeat', 1], ['no-response', 'working', 0],
    ['no-response', 'slow', 0], ['no-response', 'unresponsive', 1],
    ['estimate-invalid', 'project_type', 1], ['estimate-invalid', 'enquiry', 1],
    ['estimate-attempt', 'enquiry', 1], ['estimate-failed', 'enquiry', 1], ['estimate-sent', 'enquiry', 1],
    ['section-seen', 'estimate', 1], ['pace-dwell', 'estimate-fixture-v1', 1, null]
  ]) expectCount(kind, label, expected, cell);
  assert.ok(collect.length && collect.every(batch => batch.status === 204), JSON.stringify(collect));
  console.log('PASS delayed markup, clicks, feedback, friction, reach, pacing, validation, backtracking, failure and retry');

  await page.goto(at(originB, '?mwp-maps-test'));
  await ready('Test collection ready');
  await diagnostic('qa-second');
  await control('fixture-click').click();
  loseCollectResponse = true;
  const receiptBaseline = receipts.length;
  await flush();
  assert.equal(receipts.length, receiptBaseline + 1);
  expectCount('click', 'fixture-click', 1, -1, 'qa-second');
  await flush();
  assert.equal(receipts.length, receiptBaseline + 2);
  assert.equal(receipts.at(-1), receipts.at(-2), 'Retry must reuse the receipt after a committed response is lost');
  assert.equal(collect.at(-1).changed, 0, 'A retried receipt must not write or increment stored rows');
  expectCount('click', 'fixture-click', 1, -1, 'qa-second');
  expectCount('click', 'fixture-click', 1);
  console.log('PASS site isolation and one stored click after a committed upload loses its response');

  const report = await context.newPage();
  await report.goto(at(originA, '?mwp-maps'));
  await report.getByLabel('Read passcode').fill(token);
  await report.getByRole('button', { name: 'Unlock', exact: true }).click();
  const refresh = report.getByRole('button', { name: 'Refresh' });
  await refresh.waitFor();
  const estimateRows = report.locator('.funnel tbody tr');
  assert.equal(await estimateRows.count(), 2, 'Estimate step table should show two independent rows');
  assert.match(await estimateRows.first().innerText(), /1\s+1/);
  failReport = true;
  await refresh.click();
  await report.getByText('Report unavailable. Showing the last report.', { exact: true }).waitFor();
  assert.equal(await estimateRows.count(), 2, 'A failed Refresh should preserve the last report');
  await refresh.click();
  await report.getByText('Collection paused in this tab.', { exact: true }).waitFor();
  assert.equal(await estimateRows.count(), 2, 'A recovered Refresh should keep rendering the selected report');
  const from = report.getByLabel('From date', { exact: true });
  const baselineDate = await from.inputValue();
  const fetches = reads.length;
  await refresh.click();
  await report.waitForFunction(() => !Array.from(document.documentElement.children).some(el =>
    el.shadowRoot?.querySelector('button.refresh:disabled')));
  assert.equal(reads.length, fetches + 1, 'Refresh should read the same report once');
  assert.equal(await from.inputValue(), baselineDate);

  const today = new Date().toISOString().slice(0, 10);
  const previous = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  await from.fill(today);
  await report.getByLabel('To date', { exact: true }).fill(today);
  await report.getByLabel('Compare with', { exact: true }).check();
  await report.getByLabel('Comparison from date', { exact: true }).fill(previous);
  await report.getByLabel('Comparison to date', { exact: true }).fill(previous);
  await refresh.click();
  const exportButton = report.getByRole('button', { name: 'Download report data' });
  await exportButton.waitFor();
  const [download] = await Promise.all([report.waitForEvent('download'), exportButton.click()]);
  const data = JSON.parse(await readFile(await download.path(), 'utf8'));
  assert.deepEqual(data.filters, { site: 'qa-main', page: '/estimate', breakpoint: 'desktop' });
  assert.deepEqual(data.ranges, [{ from: today, to: today }, { from: previous, to: previous }]);
  const metric = data.metrics.find(row => row.name === 'Estimate advance · project_type');
  assert.deepEqual(metric.first, { count: 1, denominator: 1, rate: 1 });
  assert.deepEqual(metric.second, { count: 0, denominator: 0, rate: null });
  assert.ok(!JSON.stringify(data).includes(token) && !JSON.stringify(data).includes('example.invalid'));
  await report.getByLabel('Compare with', { exact: true }).uncheck();
  await report.setViewportSize({ width: 1040, height: 680 });
  await report.evaluate(() => scrollTo(0, 85));
  await report.waitForFunction(() => {
    const zone = document.querySelector('[data-heatmap-zone="estimate"]')?.getBoundingClientRect();
    const mark = Array.from(document.documentElement.children)
      .map(el => el.shadowRoot?.querySelector('.mark')).find(Boolean)?.getBoundingClientRect();
    return zone && mark && ['x', 'y', 'width', 'height'].every(key => Math.abs(zone[key] - mark[key]) <= 1);
  });
  await report.setViewportSize({ width: 390, height: 844 });
  await report.locator('.mark').waitFor({ state: 'hidden' });
  const previousReport = holdReport = pauseResponse();
  try {
    await refresh.click();
    await previousReport.ready;
    await report.getByLabel('Breakpoint').selectOption('mobile');
    await report.getByText('0 measured page loads', { exact: true }).waitFor();
    previousReport.release();
    await previousReport.done;
    await report.evaluate(() => new Promise(requestAnimationFrame));
    assert.equal(await report.getByLabel('Breakpoint').inputValue(), 'mobile');
    assert.equal(await estimateRows.count(), 0, 'a late desktop response must not overwrite the empty mobile report');
  } finally {
    previousReport.release();
  }
  assert.deepEqual(pendingErrors, []);
  console.log('PASS report failure recovery, Estimate rows, date-comparison download, alignment and empty mobile filter');
  const withdrawal = await context.newPage();
  await withdrawal.goto(at(originA, '?mwp-maps-test'));
  await withdrawal.getByText('Test collection ready', { exact: true }).waitFor();
  const testClick = withdrawal.locator('[data-track="fixture-click"]');
  await testClick.click();
  const pendingUpload = holdUpload = pauseResponse();
  const firstSend = withdrawal.evaluate(() => window.MWPMaps.flush());
  try {
    await pendingUpload.ready;
    await withdrawal.evaluate(() => window.MWPMaps.setCollectionEnabled(false));
    pendingUpload.release();
    await firstSend;
    const requestCount = receipts.length;
    await withdrawal.evaluate(() => window.MWPMaps.flush());
    assert.equal(receipts.length, requestCount, 'withdrawal prevented retry of the already-committed request');
    expectCount('click', 'fixture-click', 2);
    await withdrawal.evaluate(() => window.MWPMaps.setCollectionEnabled(true));
    await testClick.click();
    await withdrawal.evaluate(() => window.MWPMaps.flush());
    expectCount('click', 'fixture-click', 3);
    assert.equal(receipts.length, requestCount + 1);
  } finally {
    pendingUpload.release();
    await firstSend.catch(() => {});
    await withdrawal.close();
  }
  console.log('PASS no retry after withdrawal and one new click after opting in again');
  await verifyEarlyStartup(context, stagingWorker, db, env);
  console.log('PASS actual Head loader, delayed adapter, early preview and completed legacy jump');
  console.log(JSON.stringify({ batches: collect, reportRowsReturned: reads }));
} finally {
  await browser?.close();
  db.close();
  await rm(fixturePath, { recursive: true, force: true });
}

async function verifyEarlyStartup(context, worker, db, env) {
  const page = await context.newPage();
  const staging = 'https://madewithpixels-dev.webflow.io';
  const api = 'https://mwp-interaction-maps.madewithpixels.workers.dev';
  const adapter = await readFile(new URL('webflow/staging.js', root), 'utf8');
  const browserAssets = await readFile(new URL('assets/maps.js', fixture));
  const { install, preview } = Object.fromEntries(await Promise.all([
    ['install', 'webflow/install.html'], ['preview', 'webflow/folio-preview-hook.js']
  ].map(async ([key, path]) => [key, await readFile(new URL(path, root), 'utf8')])));
  const html = `<!doctype html><html lang="en"><head>${install}</head><body>
    <main id="portfolio" data-heatmap-zone="folio" style="height:4000px">
      <a class="folio-list-link" href="/portfolio/shepherd-machinery">Fixture portfolio link</a>
      <div data-heatmap-beat="folio-exit-v1" data-heatmap-trigger="fixture"></div>
    </main>
    <script>
      window.ScrollTrigger = { getById: () => ({ start: 300, end: 1100 }) };
      window.MWPPerf = { tier: 'high', fps: 60, input: 'pointer' };
      window.dispatchEvent(new CustomEvent('mwp:navigation-jump', { detail: { from: 0, position: 1500 } }));
      window.scrollTo(0, 1500);
      const active = document.querySelector('.folio-list-link'), mouseX = 15, mouseY = 15;
      ${preview}
    </script>
    </body></html>`;
  let release;
  const hold = new Promise(resolve => { release = resolve; });
  let adapterLoads = 0;
  await page.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === staging && url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: html });
    if (url.origin !== api) return route.abort();
    if (url.pathname === '/maps.js') {
      await hold;
      return route.fulfill({ contentType: 'text/javascript', body: browserAssets });
    }
    if (url.pathname === '/webflow/staging.js') {
      adapterLoads += 1;
      return route.fulfill({ contentType: 'text/javascript', body: adapter });
    }
    if (url.pathname !== '/v1/collect') return route.abort();
    const method = request.method();
    const response = await worker.fetch(new Request(url, {
      method, body: request.postDataBuffer() ?? undefined, headers: await request.allHeaders()
    }), env);
    await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() });
  });
  try {
    await page.goto(staging + '/?mwp-maps-test', { waitUntil: 'domcontentloaded' });
    assert.deepEqual(await page.evaluate(() => window.__mwpStartupQueue.records.map(item => item.record.type)),
      ['navigation-jump', 'preview']);
    assert.equal(await page.evaluate(() => window.scrollY), 1500);
    release();
    await page.waitForFunction(() => window.__mwpStagingAdapterInstalled &&
      document.querySelector('.folio-list-link').dataset.track && window.__mwpStartupQueue.records.length === 0);
    await page.evaluate(() => window.MWPMaps.flush());
    assert.equal(adapterLoads, 1);
    const stored = (kind, label) => db.prepare(
      "SELECT COALESCE(SUM(count),0) AS count FROM totals WHERE site='mwp-staging' AND page='/' AND kind=? AND label=?"
    ).get(kind, label).count;
    assert.equal(stored('pace-jump', 'folio-exit-v1'), 1);
    assert.equal(stored('pace-dwell', 'folio-exit-v1'), 0);
    assert.equal(stored('preview', 'project-shepherd-machinery'), 1);
    await page.evaluate(() => window.MWPMaps.setCollectionEnabled(false));
    assert.equal(await page.evaluate(() => window.__mwpStartupQueue.emit('preview', {
      label: 'project-shepherd-machinery', x: 15, y: 15
    })), false);
  } finally {
    release();
    await page.close();
  }
}
