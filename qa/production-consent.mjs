// Test the published GA4-only launch banner without loading Google's code or sending data.
import assert from 'node:assert/strict';
import { chromium, firefox, webkit } from 'playwright-core';

const origin = 'https://www.madewithpixels.co.uk';
const measurementId = 'G-VRSMQ9CNPH';
const mapsHost = 'mwp-interaction-maps.madewithpixels.workers.dev';
const analyticsHosts = ['googletagmanager.com', 'google-analytics.com', 'analytics.google.com', 'googleadservices.com', 'doubleclick.net'];
const engine = process.env.MAPS_QA_ENGINE ?? 'chromium';
const engines = { chromium, firefox, webkit };
assert.ok(Object.hasOwn(engines, engine), 'MAPS_QA_ENGINE must be chromium, firefox or webkit');
const browser = await engines[engine].launch(engine === 'chromium'
  ? (process.env.MAPS_QA_CHROME ? { executablePath: process.env.MAPS_QA_CHROME } : { channel: 'chrome' }) : {});

function trackingResource(url) {
  const analytics = analyticsHosts.some(host => url.hostname === host || url.hostname.endsWith('.' + host));
  return analytics || url.hostname === mapsHost || url.pathname === '/v1/collect' ||
    url.pathname.startsWith('/api/v1/form/');
}

async function withSession(run) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce', serviceWorkers: 'block'
  });
  const seen = [];
  const choose = async (page, id) => page.locator(id).click();
  try {
    await context.route(trackingResource, route => {
      const url = new URL(route.request().url());
      seen.push({ host: url.hostname, path: url.pathname, id: url.searchParams.get('id') });
      if (url.hostname === 'www.googletagmanager.com' && url.pathname === '/gtag/js') {
        return route.fulfill({ contentType: 'text/javascript', body: '' });
      }
      return route.abort();
    });
    const open = async path => {
      const page = await context.newPage();
      page.setDefaultTimeout(20000);
      const response = await page.goto(origin + path, { waitUntil: 'load' });
      assert.equal(response.status(), 200);
      assert.equal(new URL(page.url()).origin, origin);
      return page;
    };
    await run({ open, seen, choose });
  } finally {
    await context.close();
  }
}

const configCount = page => page.evaluate(id => (window.dataLayer ?? [])
  .filter(entry => entry?.[0] === 'config' && entry?.[1] === id).length, measurementId);
const noMaps = async page => assert.equal(await page.evaluate(() => Boolean(window.MWPMaps)), false);
const waitForTag = page => page.waitForFunction(id => (window.dataLayer ?? [])
  .some(entry => entry?.[0] === 'config' && entry?.[1] === id), measurementId);
const expectedTag = { host: 'www.googletagmanager.com', path: '/gtag/js', id: measurementId };
const bannerReady = page => page.locator('#cc-accept-btn').waitFor();

try {
  await withSession(async ({ open, seen, choose }) => {
    const home = await open('/?mwp-maps-test&mwp-maps');
    await bannerReady(home);
    assert.deepEqual(seen, [], 'Home made tracking requests before a choice');
    await noMaps(home);
    await choose(home, '#cc-reject-btn');
    await home.reload({ waitUntil: 'load' });
    const estimate = await open('/estimate');
    assert.equal(await home.locator('#cc-banner').isVisible(), false);
    assert.equal(await estimate.locator('#cc-banner').isVisible(), false);
    assert.deepEqual(seen, [], 'Saved refusal allowed a tracking request');
    await noMaps(estimate);
  });

  await withSession(async ({ open, seen, choose }) => {
    const estimate = await open('/estimate?mwp-maps-test');
    await bannerReady(estimate);
    assert.deepEqual(seen, [], 'Estimate made tracking requests before a choice');
    await choose(estimate, '#cc-accept-btn');
    await waitForTag(estimate);
    assert.equal(await configCount(estimate), 1);
    await noMaps(estimate);

    const home = await open('/');
    await waitForTag(home);
    assert.equal(await configCount(home), 1);
    await noMaps(home);
    assert.deepEqual(seen, [expectedTag, expectedTag], 'Expected just one GA4 tag per consenting page');

    const preferences = estimate.locator('[data-cc-open]:visible');
    if (await preferences.count() === 0) {
      await estimate.locator('summary.mwp-css-nav_summary[aria-controls]').click();
    }
    await preferences.first().click();
    const modal = estimate.locator('#cc-modal');
    await modal.getByText('Necessary', { exact: true }).waitFor();
    await modal.getByText('Analytics', { exact: true }).waitFor();
    await Promise.all([
      estimate.waitForEvent('load'),
      home.waitForEvent('load'),
      choose(estimate, '#cc-modal-reject-btn')
    ]);
    assert.equal(await configCount(estimate), 0);
    assert.equal(await configCount(home), 0);
    assert.deepEqual(seen, [expectedTag, expectedTag], 'Withdrawal loaded extra tracking tags');
    await noMaps(estimate);
    await noMaps(home);
  });
  console.log(`${engine} ${browser.version()}: public Home and Estimate passed initial refusal, saved refusal, one GA4 tag after consent, menu labels, withdrawal in two tabs, and maps stayed off.`);
} finally {
  await browser.close();
}
