import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { estimateStages, runEstimateJourney } from './estimate-journey.mjs';

const write = process.argv.includes('--write-staging-counts');
assert.ok(write !== process.argv.includes('--diagnose'), 'Choose --diagnose or --write-staging-counts.');
const origin = 'https://madewithpixels-dev.webflow.io';
const entry = origin + '/estimate?mwp-maps-test';
const collect = 'https://mwp-interaction-maps.madewithpixels.workers.dev/v1/collect';
const layouts = [
  { bp: 'desktop', width: 1440, height: 900, input: 'keyboard' },
  { bp: 'tablet', width: 850, height: 1050, input: 'touch' },
  { bp: 'mobile-landscape', width: 670, height: 390, input: 'touch' },
  { bp: 'mobile', width: 390, height: 844, input: 'touch' },
];
const browser = await chromium.launch({
  channel: process.env.MAPS_QA_CHROME ? undefined : 'chrome',
  executablePath: process.env.MAPS_QA_CHROME
});
try {
  for (const { bp, width, height, input } of layouts) {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: input === 'touch', serviceWorkers: 'block' });
    try {
      const batches = [];
      let blockedFormRequests = 0;
      await context.route('**/*', route => {
        const req = route.request();
        if (req.url() === collect && req.method() === 'POST') {
          return write ? route.continue() : route.fulfill({ status: 204, headers: { 'access-control-allow-origin': origin } });
        }
        const url = new URL(req.url());
        if (url.pathname.startsWith('/api/v1/form/') || url.pathname === '/estimate-consultation-success') {
          blockedFormRequests += 1;
          return route.abort();
        }
        if (req.method() !== 'GET' || (req.isNavigationRequest() && req.frame().parentFrame() === null && req.url() !== entry)) return route.abort();
        return route.continue();
      });
      const page = await context.newPage();
      page.setDefaultTimeout(10000);
      page.on('response', response => {
        const req = response.request();
        if (response.url() === collect && req.method() === 'POST') {
          batches.push({ status: response.status(), body: req.postDataJSON() });
        }
      });
      await page.goto(entry, { waitUntil: 'domcontentloaded' });
      const wizard = await runEstimateJourney(page, input);
      const form = wizard.locator('form.mwp-book-form');
      if (!(await form.isVisible())) await wizard.locator('[data-mwp="bar-cta"]:visible').tap();
      await form.waitFor({ state: 'visible' });
      assert.equal(await wizard.locator('input[data-mwp="book-first"]').inputValue(), '');
      await page.evaluate(() => window.MWPMaps.flush());
      const rows = batches.flatMap(batch => batch.body.rows);
      const count = (kind, label) => rows.filter(row => row[0] === kind && row[1] === label).reduce((sum, row) => sum + row[3], 0);
      const reached = estimateStages.map(stage => count('reach', stage));
      const advanced = estimateStages.map(stage => count('advance', stage));
      const blocked = count('estimate-invalid', 'project_type');
      const stateClicks = rows.filter(([kind, label, cell]) => kind === 'state-click' && label.includes('estimate-') && cell === -1);
      assert.ok(batches.length && batches.every(({ status, body }) => status === 204 && body.bp === bp));
      assert.equal(count('sample', ''), 1);
      assert.deepEqual(reached, [1, 1, 1, 1, 1, 1]);
      assert.deepEqual(advanced, [1, 1, 1, 1, 1, 0]);
      assert.equal(blocked, 1);
      assert.equal(blockedFormRequests, 0);
      assert.ok(!rows.some(([kind, label]) => kind.startsWith('estimate-') && label === 'enquiry'));
      assert.ok(stateClicks.some(([, label]) => label === 'project_type--estimate-next'));
      assert.ok(stateClicks.some(([, label]) => label === 'website_size--estimate-back'));
      console.log(JSON.stringify({ bp, input, reached, advanced, blocked, blockedFormRequests, stateClicks,
        rows: rows.filter(([kind]) => ['reach', 'advance', 'estimate-invalid', 'sample'].includes(kind)) }));
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
