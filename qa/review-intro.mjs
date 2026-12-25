import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { useLongerIntro } from './intro-variant.mjs';

const output = process.argv[2];
assert.ok(output, 'Pass a directory for the screenshot evidence.');
await mkdir(resolve(output), { recursive: true });
const entryUrl = 'https://madewithpixels-dev.webflow.io/?perf=high';
const browser = await chromium.launch({
  channel: process.env.MAPS_QA_CHROME ? undefined : 'chrome',
  executablePath: process.env.MAPS_QA_CHROME
});
try {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 1024, height: 768 }]) {
    let originalPin;
    for (const longer of [false, true]) {
      const page = await browser.newPage({ viewport, serviceWorkers: 'block', reducedMotion: 'no-preference' });
      try {
        await page.route('**/v1/collect', route => route.abort());
        if (longer) await useLongerIntro(page, entryUrl);
        await page.goto(entryUrl);
        await page.waitForFunction(() => window.lenis && window.MWPPerf?.tier === 'high');
        const geometry = await page.evaluate(async () => {
          await document.fonts.ready;
          const section = document.querySelector('#about.intro');
          const stage = section.querySelector('.intro_sticky');
          return { start: section.getBoundingClientRect().top + scrollY,
            pin: section.offsetHeight - stage.offsetHeight, position: getComputedStyle(stage).position };
        });
        assert.equal(geometry.position, 'sticky');
        if (!longer) originalPin = geometry.pin;
        else assert.ok(Math.abs(geometry.pin - originalPin - viewport.height * 0.6) < 2);
        const prefix = `${viewport.width}-${longer ? 'longer' : 'published'}`;
        const reveals = await page.evaluate(async ({ start, pin }) => {
          const frame = () => new Promise(requestAnimationFrame);
          const setPosition = y => window.lenis.scrollTo(y, { immediate: true, force: true });
          const text = document.querySelector('#about.intro .is-twocol.top > h3, #about.intro h3.heading-16');
          const word = [...text.querySelectorAll('.gsap_split_word')].at(-1);
          if (!word) throw new Error('The published intro no longer exposes split words.');
          const first = start - innerHeight / 2;
          const end = start + pin + innerHeight;
          const results = [];
          for (const speed of [800, 3600]) {
            setPosition(first);
            for (let i = 0; i < 24; i += 1) await frame();
            let y = first;
            let previous = await frame();
            let fullSince;
            let fullyOnScreenMs = 0;
            while (y < end) {
              const now = await frame();
              const { top, bottom } = text.getBoundingClientRect();
              const color = getComputedStyle(word).color;
              const alpha = color.startsWith('rgba(') ? Number(color.slice(5, -1).split(',').at(-1)) : 1;
              if (alpha >= .98 && top >= 0 && bottom <= innerHeight) {
                fullSince ??= Math.round(scrollY - start);
                fullyOnScreenMs += now - previous;
              }
              y = Math.min(end, y + speed * Math.min(now - previous, 34) / 1000);
              setPosition(y);
              previous = now;
            }
            results.push({ speed, firstFullOffset: fullSince ?? null, fullyOnScreenMs: Math.round(fullyOnScreenMs) });
          }
          return results;
        }, geometry);
        console.log(JSON.stringify({ prefix, reveals }));
        const checkpoints = [
          ['entry', -Math.round(viewport.height * 0.35)], ['reading', Math.round(viewport.height * 0.7)],
          ['after-published-release', originalPin + Math.round(viewport.height * 0.32)],
          ['after-own-release', geometry.pin + Math.round(viewport.height * 0.65)]
        ];
        for (const [label, offset] of checkpoints) {
          const position = await page.evaluate(async y => {
            const start = window.scrollY;
            const steps = Math.ceil(Math.abs(y - start) / 140);
            for (let i = 1; i <= steps; i += 1) {
              await new Promise(requestAnimationFrame);
              window.lenis.scrollTo(start + (y - start) * i / steps, { immediate: true, force: true });
            }
            await Promise.all(Array.from(document.querySelectorAll('#about .logo-mask img'), img => img.decode().catch(() => {})));
            const section = document.querySelector('#about.intro');
            const head = section.querySelector('.is-twocol.top > h3, h3.heading-16');
            const logos = section.querySelector('.brands .logo-mask');
            const span = element => {
              const box = element.getBoundingClientRect();
              return [Math.round(box.top), Math.round(box.bottom)];
            };
            return { y: Math.round(scrollY), stage: span(section.querySelector('.intro_sticky')), text: span(head), logos: span(logos) };
          }, geometry.start + offset);
          const file = join(output, `${prefix}-${label}.png`);
          await page.screenshot({ path: file, scale: 'css' });
          console.log(JSON.stringify({ prefix, label, pin: geometry.pin, ...position, file }));
        }
      } finally {
        await page.context().close();
      }
    }
  }
} finally {
  await browser.close();
}
