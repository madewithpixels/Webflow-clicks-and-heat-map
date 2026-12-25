// Compare the real staging page with the collector off and opted in. Uploads stay in Chrome.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const site = 'https://madewithpixels-dev.webflow.io';
const collect = 'https://mwp-interaction-maps.madewithpixels.workers.dev/v1/collect';
const browser = await chromium.launch({
  channel: process.env.MAPS_QA_CHROME ? undefined : 'chrome',
  executablePath: process.env.MAPS_QA_CHROME
});
try {
  for (const profile of [{ name: 'desktop', width: 1440, height: 900, cpu: 1 },
    { name: 'tablet-size-throttled', width: 768, height: 1024, cpu: 4 }]) {
    for (let lap = 0; lap < 3; lap += 1) {
      for (const on of lap % 2 ? [true, false] : [false, true]) {
        const context = await browser.newContext({ viewport: { width: profile.width, height: profile.height },
          serviceWorkers: 'block', reducedMotion: 'no-preference', hasTouch: profile.width < 992 });
        try {
          const page = await context.newPage();
          const uploads = [];
          await context.route(collect, route => {
            if (route.request().method() === 'POST') uploads.push(route.request().postDataJSON().rows);
            return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': site } });
          });
          if (profile.cpu !== 1) {
            const client = await context.newCDPSession(page);
            await client.send('Emulation.setCPUThrottlingRate', { rate: profile.cpu });
          }
          await page.goto(site + '/?perf=high' + (on ? '&mwp-maps-test' : ''), { waitUntil: 'load' });
          await page.waitForFunction(() => window.__mwpStagingAdapterInstalled && window.MWPPerf?.tier === 'high');
          const sample = await page.evaluate(async () => {
            await document.fonts.ready;
            const frame = () => new Promise(requestAnimationFrame);
            const setPosition = top => {
              if (window.lenis) window.lenis.scrollTo(top, { immediate: true, force: true });
              else scrollTo({ top, behavior: 'instant' });
            };
            const intro = document.querySelector('#about.intro');
            const initial = intro.getBoundingClientRect();
            const top = scrollY + initial.top - innerHeight * 0.85;
            const end = scrollY + initial.bottom + 100;
            const distance = end - top;
            for (let i = 0; i <= 24; i += 1) {
              await frame();
              setPosition(top + distance * i / 24);
            }
            setPosition(top);
            for (let i = 0; i < 12; i += 1) await frame();
            const started = await frame();
            const intervals = [];
            let last = started;
            while (last - started < 4000) {
              const now = await frame();
              intervals.push(now - last);
              setPosition(top + distance * Math.min(1, (now - started) / 4000));
              last = now;
            }
            const sorted = intervals.slice().sort((a, b) => a - b);
            return { frames: intervals.length, over25ms: intervals.filter(ms => ms > 25).length,
              over50ms: intervals.filter(ms => ms > 50).length, p95ms: sorted[Math.ceil(sorted.length * .95) - 1],
              maxMs: sorted.at(-1), distance: Math.round(distance), landed: Math.abs(scrollY - end) <= 2,
              tier: window.MWPPerf.tier, lite: document.documentElement.hasAttribute('data-lite'),
              hidden: document.hidden };
          });
          await page.evaluate(() => window.MWPMaps.flush());
          const rows = uploads.flat();
          assert.equal(sample.tier, 'high');
          assert.ok(sample.landed && !sample.hidden && !sample.lite);
          if (on) {
            assert.ok(rows.some(([kind]) => kind === 'sample'));
            assert.ok(rows.some(([kind]) => kind === 'pace-dwell'));
          } else assert.equal(uploads.length, 0);
          console.log(JSON.stringify({ profile: profile.name, lap: lap + 1, collection: on ? 'on' : 'off', ...sample,
            uploads: uploads.length, rows: rows.length }));
        } finally {
          await context.close();
        }
      }
    }
  }
} finally {
  await browser.close();
}
