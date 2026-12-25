// Explicit opt-in: this exercises the published staging page and writes test aggregates.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const diagnostic = process.argv.includes('--diagnose');
assert.ok(diagnostic !== process.argv.includes('--write-staging-counts'), 'Choose --diagnose or --write-staging-counts.');
const candidate = process.argv.includes('--candidate');
assert.ok(!candidate || diagnostic, 'The local candidate may only be used with --diagnose.');
const longerIntro = process.argv.includes('--longer-intro');
assert.ok(!longerIntro || diagnostic, 'The intro tuning candidate may only be used with --diagnose.');
const candidateSource = candidate
  ? (await Promise.all(['pace.js', 'compare.js', 'maps.js'].map(file =>
      readFile(new URL('../public/' + file, import.meta.url), 'utf8')))).join('\n')
  : undefined;
const countsUrl = 'https://mwp-interaction-maps.madewithpixels.workers.dev';
const site = 'https://madewithpixels-dev.webflow.io';
const entryUrl = site + '/?mwp-maps-test&perf=high';
const collect = 'https://mwp-interaction-maps.madewithpixels.workers.dev/v1/collect';
const trials = Number(process.env.MAPS_STAGING_TRIALS ?? 3);
assert.ok(Number.isInteger(trials) && trials > 0 && trials <= 5);
const viewport = { width: 1440, height: 900 };
const cases = [];
for (let lap = 1; lap <= trials; lap += 1) {
  cases.push({ name: 'steady', lap, speed: 800, returned: lap === 1 }, { name: 'fast', lap, speed: 3600 });
}
cases.push({ name: 'reduced-motion', reducedMotion: 'reduce' }, { name: 'changed-mid-pass', change: true });

const browser = await chromium.launch({
  channel: process.env.MAPS_QA_CHROME ? undefined : 'chrome',
  executablePath: process.env.MAPS_QA_CHROME
});
try {
  for (const scenario of cases) {
    const context = await browser.newContext({ viewport, reducedMotion: scenario.reducedMotion ?? 'no-preference' });
    try {
      const page = await context.newPage();
      const batches = [];
      page.on('response', response => {
        const req = response.request();
        if (response.url() === collect && req.method() === 'POST') {
          batches.push({ status: response.status(), rows: req.postDataJSON().rows });
        }
      });
      if (diagnostic) {
        await page.route(collect, route => route.fulfill({ status: 204, headers: { 'access-control-allow-origin': site } }));
        await page.route(countsUrl + '/maps.js', async route => {
          const current = await route.fetch();
          const source = candidateSource ?? await current.text();
          const mark = '    pace.step(window.scrollY, now, viewportHeight';
          assert.equal(source.split(mark).length, 2, 'Could not locate the pacing sample in the served asset');
          await route.fulfill({ response: current, body: source.replace(mark,
            '    (window.__pacingTrace ??= []).push([window.scrollY, now, performance.now()]);\n' + mark) });
        });
      }
      if (longerIntro) {
        await page.route(entryUrl, async route => {
          const current = await route.fetch();
          const html = await current.text();
          assert.ok(html.includes('<head>'));
          await route.fulfill({ response: current, body: html.replace('<head>',
            '<head><style>@media (min-width: 992px) { #about.intro { min-height: 410svh !important; } }</style>') });
        });
      }
      await page.goto(entryUrl, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.__mwpStagingAdapterInstalled && window.MWPPerf?.tier === 'high');
      const result = await page.evaluate(async ({ speed, returned, change }) => {
        if (!speed && !change) return { reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches };
        const frame = () => new Promise(requestAnimationFrame);
        const setScroll = top => {
          if (window.lenis?.scrollTo) window.lenis.scrollTo(top, { immediate: true, force: true });
          else scrollTo({ top, behavior: 'instant' });
        };
        const sticky = selector => {
          const root = document.querySelector(selector);
          const stage = root?.querySelector(':scope > :is(.folio-wall_sticky,.intro_sticky)') ||
            root?.querySelector('.folio-wall_sticky,.intro_sticky');
          if (!stage || getComputedStyle(stage).position !== 'sticky') throw new Error('Expected sticky Home section: ' + selector);
          const box = stage.getBoundingClientRect();
          const outer = root.getBoundingClientRect();
          const top = Number.parseFloat(getComputedStyle(stage).top);
          return { stageTop: box.top, start: outer.top + scrollY - top, pin: outer.height - box.height, top };
        };
        const wall = sticky('.folio-wall');
        const intro = sticky('#about.intro');
        const height = document.documentElement.clientHeight;
        const wallEnd = wall.start + wall.pin;
        const wallStart = Math.max(wall.start, wallEnd - height);
        const introBox = document.querySelector('#about.intro .intro_sticky .is-twocol.top > h3, #about.intro h3.heading-16').getBoundingClientRect();
        const logo = document.querySelector('#about.intro .brands .logo-mask').getBoundingClientRect();
        function boundaries(box) {
          const initial = intro.start + intro.top + box.top - intro.stageTop;
          const start = initial - height;
          const end = initial + box.height;
          return [start + (start > intro.start ? intro.pin : 0), end + (end > intro.start ? intro.pin : 0)];
        }
        const beats = [[wallStart, wallEnd], boundaries(introBox), boundaries(logo)];
        const start = Math.min(...beats.map(beat => beat[0])) - 180;
        const end = Math.max(...beats.map(beat => beat[1])) + 150;
        setScroll(start);
        for (let i = 0; i < 5; i += 1) await frame();
        const begin = scrollY;
        let previousFrame = await frame();
        const rate = speed || 1400;
        const target = change ? wallEnd - Math.min(220, (wallEnd - wallStart) / 3) : end;
        let position = begin;
        while (position < target) {
          const now = await frame();
          // A browser stall must not turn into one large artificial wheel jump.
          position = Math.min(target, position + rate * Math.min(34, now - previousFrame) / 1000);
          setScroll(position);
          previousFrame = now;
        }
        for (let i = 0; i < 5; i += 1) await frame();
        const landed = scrollY;
        if (change) {
          window.MWPPerf.set('mid', 'set by staging QA');
          for (let i = 0; i < 7; i += 1) await frame();
          setScroll(wallEnd + 150);
          for (let i = 0; i < 5; i += 1) await frame();
        } else if (returned) {
          setScroll(end - 450);
          for (let i = 0; i < 5; i += 1) await frame();
        }
        return { beats, introPin: intro.pin, begin, landed, changedTo: change ? window.MWPPerf.tier : undefined };
      }, scenario);
      await page.evaluate(() => window.MWPMaps.flush());
      assert.ok(batches.length && batches.every(batch => batch.status === 204), JSON.stringify({ scenario, batches }));
      const rows = batches.flatMap(batch => batch.rows).filter(([kind]) => /^(pace-|perf-profile|sample$)/.test(kind));
      const modes = rows.filter(row => row[0] === 'perf-profile').map(row => row[2]);
      const dwell = rows.filter(row => row[0] === 'pace-dwell');
      if (scenario.speed) {
        assert.equal(new Set(dwell.map(row => row[1])).size, 3, JSON.stringify({ scenario, result, rows }));
        if (scenario.returned) assert.ok(rows.some(([kind]) => kind === 'pace-return'));
      } else if (scenario.change) {
        assert.equal(result.changedTo, 'mid');
        assert.ok(modes.some(cell => Math.floor(cell % 36 / 3) % 4 === 3));
        assert.ok(modes.some(cell => Math.floor(cell % 36 / 3) % 4 === 2));
        assert.ok(rows.some(([kind, label]) => kind === 'pace-interrupted' && label === 'folio-exit-v1'));
        assert.ok(!dwell.some(([, label]) => label === 'folio-exit-v1'));
      } else {
        assert.ok(result.reducedMotion);
        assert.ok(modes.some(cell => Math.floor((Math.floor(cell / 36) - 1) / 5) % 3 === 2));
      }
      const entry = diagnostic && result.beats ? await page.evaluate(beats => beats.map(([start]) => {
        const steps = window.__pacingTrace ?? [];
        const index = steps.findIndex(([y], i) => i > 0 && steps[i - 1][0] <= start && y >= start && y > steps[i - 1][0]);
        return index >= 1 ? { start, samples: steps.slice(Math.max(0, index - 2), index + 3) } : { start };
      }), result.beats) : undefined;
      console.log(JSON.stringify({ diagnostic, longerIntro, scenario, viewport, result, rows, entry }));
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
