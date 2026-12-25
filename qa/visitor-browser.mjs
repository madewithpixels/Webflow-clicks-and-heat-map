import assert from 'node:assert/strict';
import { once } from 'node:events';
import { chromium } from 'playwright-core';
import { createMapsServer, demoSite } from '../server.mjs';

const host = '127.0.0.1';
const port = Number(process.env.MAPS_QA_VISITOR_PORT ?? 4178);
const origin = `http://${host}:${port}`;
const server = createMapsServer({
  demo: true,
  sites: { demo: { ...demoSite, origins: [origin] } },
  token: 'visitor-choice-fixture-only'
});
const uploads = [];
const observe = page => page.on('response', response => {
  const request = response.request();
  if (response.url() === origin + '/v1/collect' && request.method() === 'POST') {
    uploads.push({ status: response.status(), rows: request.postDataJSON().rows });
  }
});
const choice = (page, message) => page.locator('#choice-status').getByText(message, { exact: true }).waitFor();
const go = page => page.goto(origin);
const flush = page => page.evaluate(() => window.MWPMaps.flush());
const track = (page, name) => page.locator(`[data-track="project-${name}"]`).click();
const named = () => uploads.flatMap(batch => batch.rows)
  .filter(([kind, label, cell]) => kind === 'click' && label && cell === -1)
  .map(([, label, , count]) => [label, count]);

let browser;
try {
  server.listen(port, host);
  await once(server, 'listening');
  browser = await chromium.launch({
    channel: process.env.MAPS_QA_CHROME ? undefined : 'chrome',
    executablePath: process.env.MAPS_QA_CHROME
  });
  const context = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  context.setDefaultTimeout(7000);
  const first = await context.newPage();
  const second = await context.newPage();
  observe(first);
  observe(second);
  await go(first);
  await choice(first, 'Collection is off until you choose.');
  await track(first, 'halstead');
  await flush(first);
  assert.equal(uploads.length, 0, 'Default-off click uploaded');
  await first.locator('#refuse-collection').click();
  await first.reload();
  await choice(first, 'You refused. Collection is off.');
  await track(first, 'halstead');
  await flush(first);
  assert.equal(uploads.length, 0, 'Refused click uploaded after reload');

  await go(second);
  await choice(second, 'You refused. Collection is off.');
  await first.locator('#allow-collection').click();
  await choice(second, 'Permission is on for this browser.');
  await track(second, 'voice-focus');
  await flush(second);
  await first.reload();
  await choice(first, 'Permission is on for this browser.');
  await track(first, 'farmer-norton');
  await flush(first);
  const granted = [['project-voice-focus', 1], ['project-farmer-norton', 1]];
  assert.deepEqual(named(), granted);

  await first.locator('#open-maps').click();
  await first.getByRole('button', { name: 'Close interaction maps' }).click();
  await first.reload();
  await choice(first, 'Permission is on for this browser.');
  const beforePausedClick = uploads.length;
  await track(first, 'halstead');
  await flush(first);
  assert.equal(uploads.length, beforePausedClick, 'Report pause was lost on reload');
  await track(second, 'voice-focus');
  await flush(second);
  granted.push(['project-voice-focus', 1]);
  assert.deepEqual(named(), granted, 'Report pause affected the other tab');

  const third = await context.newPage();
  observe(third);
  await go(third);
  await choice(third, 'Permission is on for this browser.');
  await track(third, 'halstead');
  await track(second, 'halstead');
  await second.locator('#withdraw-choice').click();
  await choice(third, 'Permission was withdrawn or refused in another tab. Collection is off.');
  const beforeWithdrawalFlush = uploads.length;
  await flush(second);
  await flush(third);
  assert.equal(uploads.length, beforeWithdrawalFlush, 'Withdrawal left queued uploads');
  await track(third, 'halstead');
  await third.reload();
  await choice(third, 'You refused. Collection is off.');
  await flush(third);
  assert.deepEqual(named(), granted);

  const failed = await context.newPage();
  observe(failed);
  await failed.addInitScript(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (this === localStorage) throw new DOMException('Fixture storage is read-only', 'QuotaExceededError');
      return setItem.call(this, key, value);
    };
  });
  await go(failed);
  await failed.locator('#allow-collection').click();
  const unavailable = 'Preference storage is unavailable. Collection stays off.';
  await choice(failed, unavailable);
  await second.locator('#allow-collection').click();
  await choice(third, 'Permission is on for this browser.');
  await choice(failed, unavailable);
  const beforeStorageFailure = uploads.length;
  await track(failed, 'halstead');
  await flush(failed);
  assert.equal(uploads.length, beforeStorageFailure, 'Another tab enabled collection despite a storage failure');
  assert.ok(uploads.every(batch => batch.status === 204));
  console.log('Visitor choice passed: default, refusal, reload, grant, tab sync, private pause, withdrawal and storage failure.');
} finally {
  await browser?.close();
  if (server.listening) await new Promise(resolve => server.close(resolve));
}
