// Read-only audit of the two published MWP staging pages. It forbids collection.
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import sites from '../webflow/sites.example.json' with { type: 'json' };
import { diagnosePage } from '../webflow/diagnose-page.mjs';

const configuration = sites['mwp-staging'];
const [origin] = configuration.origins;
const worker = 'https://mwp-interaction-maps.madewithpixels.workers.dev';
const candidate = process.argv.includes('--candidate')
  ? await readFile(new URL('../webflow/staging.js', import.meta.url), 'utf8')
  : null;
const viewports = [
  ['Desktop', { width: 1440, height: 900 }],
  ['Tablet', { width: 850, height: 1050 }],
  ['Mobile landscape', { width: 670, height: 390 }],
  ['Mobile portrait', { width: 390, height: 844 }],
];
const browser = await chromium.launch({
  channel: process.env.MAPS_QA_CHROME ? undefined : 'chrome',
  executablePath: process.env.MAPS_QA_CHROME
});
try {
  for (const [layout, viewport] of viewports) {
    const context = await browser.newContext({ viewport, serviceWorkers: 'block' });
    try {
      let uploadAttempts = 0;
      await context.route('**/v1/collect', route => {
        uploadAttempts += 1;
        return route.abort();
      });
      if (candidate) await context.route(worker + '/webflow/staging.js', route =>
        route.fulfill({ contentType: 'text/javascript', body: candidate }));
      for (const [path, policy] of Object.entries(configuration.pages)) {
        const page = await context.newPage();
        try {
          await page.goto(origin + path, { waitUntil: 'domcontentloaded' });
          const ready = await page.waitForFunction(path => window.__mwpStagingAdapterInstalled &&
            (path === '/' ? !!document.querySelector('#portfolio[data-heatmap-exposure]') :
              !!document.querySelector('#mwp-adv [data-mwp="next-top"][data-track]')), path, { timeout: 9000 })
            .then(() => true, () => false);
          const result = await page.evaluate(({ policy, code, worker, path }) => {
            const diagnose = new Function('return (' + code + ')')();
            const issues = diagnose(document, policy, { adapter: path === '/' ? 'mwp-home' : 'mwp-estimate', startup: true });
            for (const asset of ['/maps.js', '/webflow/staging.js']) {
              const count = Array.from(document.scripts).filter(script => script.src === worker + asset).length;
              if (count !== 1) issues.push(`${asset}: expected one script, found ${count}`);
            }
            if (document.querySelector('script[data-site]')?.dataset.site !== 'mwp-staging') {
              issues.push('Collector site key does not match the staging policy');
            }
            return { issues, zoneCount: document.querySelectorAll('[data-heatmap-zone]').length };
          }, { policy, code: diagnosePage.toString(), worker, path });
          if (!ready) result.issues.push('Adapter did not finish labelling the page within nine seconds');
          if (new URL(page.url()).origin !== origin || new URL(page.url()).pathname !== path) {
            result.issues.push('The page resolved outside its configured staging URL');
          }
          if (uploadAttempts) result.issues.push(`Ordinary visits attempted ${uploadAttempts} collection request(s)`);
          if (result.issues.length) process.exitCode = 1;
          console.log(JSON.stringify({ layout, path, ...result, uploadAttempts }));
        } finally {
          await page.close();
        }
      }
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
