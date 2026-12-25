import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const diagnostic = process.argv.includes('--diagnose');
assert.ok(diagnostic !== process.argv.includes('--write-staging-counts'), 'Choose --diagnose or --write-staging-counts.');
const longerGlide = process.argv.includes('--longer-glide');
assert.ok(!longerGlide || diagnostic, 'A tuning candidate may only be used with --diagnose.');
const site = 'https://madewithpixels-dev.webflow.io';
const collect = 'https://mwp-interaction-maps.madewithpixels.workers.dev/v1/collect';
const beatLabels = ['folio-exit-v1', 'intro-text-v1', 'logo-marquee-v1'];
const browser = await chromium.launch({
  channel: process.env.MAPS_QA_CHROME ? undefined : 'chrome',
  executablePath: process.env.MAPS_QA_CHROME
});
try {
  for (const lap of [1, 2]) {
    for (const tier of ['high', 'mid']) {
      for (const delta of [280, 1800]) {
        const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
        try {
          const batches = [];
          page.on('response', response => {
            const request = response.request();
            if (response.url() === collect && request.method() === 'POST') {
              batches.push({ status: response.status(), rows: request.postDataJSON().rows, bytes: request.postDataBuffer().length });
            }
          });
          if (diagnostic) {
            await page.route(collect, route => route.fulfill({ status: 204, headers: { 'access-control-allow-origin': site } }));
          }
          await page.addInitScript(useLongerGlide => {
            if (useLongerGlide) {
              const apply = () => document.documentElement.style.setProperty('--_tuning---magnet-glide-shortest-s', '0.5', 'important');
              if (document.documentElement) apply();
              else {
                const observer = new MutationObserver(() => {
                  if (!document.documentElement) return;
                  apply();
                  observer.disconnect();
                });
                observer.observe(document, { childList: true });
              }
            }
            window.wheelTrial = { wheel: [], catches: [] };
            window.addEventListener('wheel', e => window.wheelTrial.wheel.push({ delta: e.deltaY, trusted: e.isTrusted }), { capture: true, passive: true });
            window.addEventListener('mwp:scroll-motion', e => {
              if (e.detail.kind === 'catch') window.wheelTrial.catches.push(e.detail);
            });
          }, longerGlide);
          await page.goto(`${site}/?mwp-maps-test&perf=${tier}`, { waitUntil: 'load' });
          await page.waitForFunction(expected => window.__mwpStagingAdapterInstalled && window.lenis && window.MWPPerf?.tier === expected, tier);
          const bounds = await page.evaluate(() => {
            const wall = document.querySelector('.folio-wall');
            const about = document.querySelector('#about.intro');
            const sticky = wall.querySelector('.folio-wall_sticky');
            const wallEnd = scrollY + wall.getBoundingClientRect().bottom - sticky.offsetHeight;
            const start = Math.round(wallEnd - innerHeight - 180);
            const end = about.getBoundingClientRect().bottom + scrollY;
            window.lenis.scrollTo(start, { immediate: true, force: true });
            return { start, end };
          });
          await page.waitForFunction(start => Math.abs(scrollY - start) <= 2, bounds.start);
          await page.mouse.move(1000, 420);
          const positions = [bounds.start];
          for (let pulse = 0; pulse < 24 && positions.at(-1) < bounds.end; pulse += 1) {
            await page.mouse.wheel(0, delta);
            // Longer gaps let the preceding Lenis catch or wheel movement finish.
            await new Promise(resolve => setTimeout(resolve, delta > 1000 ? 1330 : 320));
            positions.push(await page.evaluate(() => scrollY));
          }
          await page.evaluate(() => window.MWPMaps.flush());
          const { wheel, catches } = await page.evaluate(() => window.wheelTrial);
          const rows = batches.flatMap(batch => batch.rows).filter(([kind]) => /^pace-(dwell|speed|precatch)$/.test(kind));
          const uploads = batches.map(batch => ({ status: batch.status, rows: batch.rows.length, bytes: batch.bytes }));
          const result = { diagnostic, longerGlide, lap, tier, delta, bounds, positions, catches, rows, uploads };
          console.log(JSON.stringify(result));
          assert.ok(wheel.length && wheel.every(event => event.trusted && event.delta === delta));
          assert.ok(positions.at(-1) >= bounds.end, 'Wheel sequence did not cross the intro');
          assert.ok(batches.length && batches.every(batch => batch.status === 204));
          assert.ok(catches.length, 'The published scroll magnet did not catch a wheel input');
          if (longerGlide) assert.ok(catches.every(catchEvent => catchEvent.durationMs >= 500));
          for (const kind of ['pace-dwell', 'pace-precatch']) {
            const labels = [...new Set(rows.filter(row => row[0] === kind).map(([, label]) => label))];
            assert.deepEqual(labels.sort(), beatLabels, `Expected all three beats to emit ${kind}`);
          }
        } finally {
          await page.close();
        }
      }
    }
  }
} finally {
  await browser.close();
}
