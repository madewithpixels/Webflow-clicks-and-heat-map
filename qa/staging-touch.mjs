import assert from 'node:assert/strict';
import { chromium, devices } from 'playwright-core';

const write = process.argv.includes('--write-staging-counts');
assert.ok(write !== process.argv.includes('--diagnose'), 'Choose --diagnose or --write-staging-counts.');
const origin = 'https://madewithpixels-dev.webflow.io';
const collect = 'https://mwp-interaction-maps.madewithpixels.workers.dev/v1/collect';
const project = 'project-shepherd-machinery';
const browser = await chromium.launch({
  channel: process.env.MAPS_QA_CHROME ? undefined : 'chrome',
  executablePath: process.env.MAPS_QA_CHROME
});
try {
  for (const profile of ['iPhone 15', 'Pixel 7']) {
    // Both profiles use Chromium. The iPhone profile exercises its viewport and touch features only.
    const { defaultBrowserType, ...emulation } = devices[profile];
    const context = await browser.newContext({ ...emulation, serviceWorkers: 'block' });
    try {
      const page = await context.newPage();
      const client = await context.newCDPSession(page);
      const batches = [];
      context.on('request', req => {
        if (req.url() !== collect || req.method() !== 'POST') return;
        const text = req.postData();
        const batch = { body: JSON.parse(text), bytes: Buffer.byteLength(text) };
        batches.push(batch);
        void req.response().then(response => { batch.status = response?.status(); });
      });
      if (!write) await context.route(collect, route => route.fulfill({ status: 204, headers: { 'access-control-allow-origin': origin } }));
      await page.goto(origin + '/?mwp-maps-test&perf=high');
      await page.waitForFunction(() => window.__mwpStagingAdapterInstalled && window.MWPPerf?.tier === 'high');
      await page.evaluate(() => {
        const root = document.querySelector('.folio-wall');
        const sticky = root.querySelector('.folio-wall_sticky');
        const start = scrollY + root.getBoundingClientRect().bottom - sticky.offsetHeight - innerHeight - 120;
        if (window.lenis) window.lenis.scrollTo(start, { immediate: true, force: true });
        else scrollTo(0, start);
      });
      const start = await page.evaluate(() => scrollY);
      for (let pulse = 0; pulse < 6; pulse += 1) {
        await client.send('Input.synthesizeScrollGesture', {
          x: 210, y: 610, yDistance: -580, speed: pulse < 3 ? 700 : 1700, gestureSourceType: 'touch', preventFling: true
        });
      }
      const end = await page.evaluate(() => scrollY);
      await page.evaluate(() => window.MWPMaps.flush());
      const link = page.locator(`[data-track="${project}"]`).filter({ visible: true }).first();
      await link.scrollIntoViewIfNeeded();
      const expectedCell = await link.evaluate(el => {
        const rect = el.getBoundingClientRect();
        const zone = el.closest('[data-heatmap-zone]').getBoundingClientRect();
        const x = Math.round(rect.left + rect.width / 2);
        const y = Math.round(rect.top + rect.height / 2);
        return { x, y, cell: Math.floor((y - zone.top) / zone.height * 12) * 16 + Math.floor((x - zone.left) / zone.width * 16) };
      });
      await page.touchscreen.tap(expectedCell.x, expectedCell.y);
      if (new URL(page.url()).pathname === '/') await page.evaluate(() => window.MWPMaps.flush());
      const rows = batches.flatMap(batch => batch.body.rows);
      const pacing = rows.filter(([kind]) => kind === 'pace-dwell').map(([, label, cell]) => [label, Math.floor(cell / 100) % 36]);
      console.log(JSON.stringify({ profile, start, end, pacing, expectedCell: expectedCell.cell,
        uploads: batches.map(({ status, bytes, body }) => ({ status, bytes, rows: body.rows.length })),
        click: rows.filter(([kind]) => kind === 'click') }));
      assert.ok(end > start + 1500, 'Touch gestures did not traverse the Home beats');
      assert.ok(pacing.some(([, group]) => Math.floor(group / 12) === 1), 'No completed pass used the touch input category');
      assert.equal(rows.filter(([kind, label, cell]) => kind === 'click' && label === project && cell === -1).length, 1);
      assert.ok(rows.some(([kind, label, cell]) => kind === 'click' && label === 'folio' && cell === expectedCell.cell));
      assert.ok(batches.every(batch => batch.status === 204 && batch.body.bp === 'mobile'));
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
