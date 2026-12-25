// Check that the staging query switch cannot turn on collection on the public site.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const staging = 'https://madewithpixels-dev.webflow.io';
const production = 'https://madewithpixels.co.uk';
const worker = 'https://mwp-interaction-maps.madewithpixels.workers.dev';
const origins = process.argv.includes('--staging-only') ? [staging] : [staging, production];
const browser = await chromium.launch({
  channel: process.env.MAPS_QA_CHROME ? undefined : 'chrome',
  executablePath: process.env.MAPS_QA_CHROME
});
try {
  for (const origin of origins) {
    for (const path of ['/', '/estimate']) {
      for (const query of ['', '?mwp-maps-test', '?mwp-maps-test&mwp-maps']) {
        const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
        try {
          const requestLog = [];
          const counts = [];
          await context.route('**/v1/collect', route => {
            const request = route.request();
            requestLog.push({ method: request.method(), url: request.url() });
            if (origin === staging && request.url() === worker + '/v1/collect' && request.method() === 'POST') {
              const { rows } = request.postDataJSON();
              counts.push(...rows);
              return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': staging } });
            }
            return route.abort();
          });
          const page = await context.newPage();
          const response = await page.goto(origin + path + query, { waitUntil: 'load' });
          assert.ok(response.ok(), `Page failed to load: ${origin}${path}${query}`);
          assert.equal(new URL(page.url()).pathname, path);
          const publicVisit = origin === production;
          const observedOrigin = new URL(page.url()).origin;
          assert.ok(publicVisit ? [production, 'https://www.madewithpixels.co.uk'].includes(observedOrigin) : observedOrigin === staging);
          if (!publicVisit) await page.waitForFunction(() => window.__mwpStagingAdapterInstalled);
          const state = await page.evaluate(async () => {
            window.scrollTo(0, Math.min(innerHeight * 2, document.documentElement.scrollHeight - innerHeight));
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            await window.MWPMaps?.flush();
            return { collector: Boolean(window.MWPMaps) };
          });
          const report = await page.getByRole('complementary', { name: 'Interaction maps' }).isVisible();
          assert.equal(state.collector, !publicVisit);
          assert.equal(report, !publicVisit && query.includes('&mwp-maps'));
          const enabled = !publicVisit && query === '?mwp-maps-test';
          const samples = counts.filter(([kind]) => kind === 'sample').length;
          assert.equal(samples, Number(enabled));
          assert.equal(requestLog.length > 0, enabled);
          console.log(JSON.stringify({ origin: observedOrigin, path, query, ...state, report, attempted: requestLog.length, samples }));
        } finally {
          await context.close();
        }
      }
    }
  }
} finally {
  await browser.close();
}
