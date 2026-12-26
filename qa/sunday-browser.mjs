// Exercise the published build without submitting another enquiry.
import assert from 'node:assert/strict';
import { chromium, firefox, webkit } from 'playwright-core';
import { runEstimateJourney } from './estimate-journey.mjs';

const live = process.argv.includes('--live');
const base = live ? 'https://www.madewithpixels.co.uk' : 'https://madewithpixels-dev.webflow.io';
const engine = process.env.MAPS_QA_ENGINE ?? 'chromium';
const engines = new Map([['chromium', chromium], ['firefox', firefox], ['webkit', webkit]]);
assert.ok(engines.has(engine), 'MAPS_QA_ENGINE must be chromium, firefox or webkit');
const expectedReducedMotionMessages = new Set([
  'Skipped ViewTransition due to skipTransition() call',
  'AbortError: Skipping view transition because skipTransition() was called.'
]);
const browser = await engines.get(engine).launch(engine === 'chromium'
  ? (process.env.MAPS_QA_CHROME ? { executablePath: process.env.MAPS_QA_CHROME } : { channel: 'chrome' }) : {});

async function checkJourney(viewport, touch, omitLocalDev) {
  const context = await browser.newContext({ viewport, hasTouch: touch, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const localDev = new Set();
  const blocked = [];
  const pageErrors = [];
  try {
    const isLocalDev = url => new URL(url).pathname.includes('localdev-1.0.0.js');
    context.on('request', request => {
      if (isLocalDev(request.url())) localDev.add(request.url());
    });
    if (omitLocalDev) {
      await context.route(isLocalDev, route => route.fulfill({ contentType: 'text/javascript', body: '' }));
    }
    await context.route(url => url.pathname === '/v1/collect' || url.pathname.startsWith('/api/v1/form/'), route => {
      const { pathname } = new URL(route.request().url());
      if (pathname === '/v1/collect' || route.request().method() === 'POST') {
        blocked.push(pathname);
        return route.abort();
      }
      return route.continue();
    });
    if (live) {
      await context.route(url => /(?:^|\.)(?:googletagmanager|google-analytics|doubleclick)\.com$/.test(url.hostname), route => {
        blocked.push(new URL(route.request().url()).hostname);
        return route.abort();
      });
    }
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.on('pageerror', error => pageErrors.push({ path: new URL(page.url()).pathname, message: error.message }));
    const open = async path => {
      const response = await page.goto(base + path, { waitUntil: 'load', timeout: 35000 });
      assert.equal(response?.status(), 200, path);
      assert.equal(new URL(page.url()).pathname, path);
    };
    const activate = locator => touch ? locator.tap() : locator.press('Enter');
    const menu = page.locator('summary.mwp-css-nav_summary[aria-controls]');
    const menuLink = async (name, destination) => {
      await menu.waitFor();
      await activate(menu);
      const link = page.getByRole('navigation').getByRole('link', { name, exact: true });
      await activate(link);
      await page.waitForURL(base + destination, { waitUntil: 'domcontentloaded' });
    };

    await open('/');
    if (live) {
      const reject = page.locator('#cc-reject-btn');
      await reject.waitFor();
      await activate(reject);
      await page.locator('#cc-banner').waitFor({ state: 'hidden' });
    }
    await menuLink('Contact', '/#contact');
    const form = page.getByRole('form', { name: 'Email Form', exact: true });
    await form.getByPlaceholder('Your name', { exact: true }).focus();
    assert.deepEqual(await form.evaluate(element => ({
      route: element.getAttribute('data-redirect'), email: element.querySelector('input[type=email]').required,
      phone: element.querySelector('input[type=tel]').required, comment: element.querySelector('textarea').required
    })), { route: '/contact-success', email: true, phone: false, comment: true });
    const contactInViewport = () => form.getByPlaceholder('Your name', { exact: true }).evaluate(input => {
      const bounds = input.getBoundingClientRect();
      return bounds.bottom > 0 && bounds.top < innerHeight && bounds.left >= 0 && bounds.right <= innerWidth + 1;
    });
    assert.equal(await contactInViewport(), true, 'Contact field falls outside the viewport');

    await menuLink('Work', '/#portfolio');
    await activate(page.getByRole('link', { name: 'Shepherd Machinery', exact: true }));
    await page.waitForURL(base + '/portfolio/shepherd-machinery', { waitUntil: 'domcontentloaded' });
    assert.equal(await page.evaluate(() => document.querySelector('h1')?.textContent.trim()), 'Shepherd Machinery');

    await open('/estimate');
    const estimate = await runEstimateJourney(page, touch ? 'touch' : 'keyboard', { waitForTracker: !live });
    const estimateForm = estimate.locator('form[data-redirect="/estimate-consultation-success"]');
    if (!(await estimateForm.isVisible())) await activate(estimate.locator('[data-mwp="bar-cta"]:visible'));
    await estimateForm.waitFor();
    assert.equal(await estimateForm.locator('input[data-mwp="book-first"]').inputValue(), '');
    await open('/privacy-policy');
    await page.getByRole('heading', { name: 'Privacy', exact: true }).waitFor();
    await open('/contact-success');
    await page.getByRole('heading', { name: 'Thanks', exact: true }).waitFor();
    await open('/estimate-consultation-success');
    assert.equal(await page.locator('meta[name="robots"][content*="noindex"]').count(), 1);
    if (omitLocalDev) assert.ok(localDev.size > 0, 'No LocalDev request was seen during the omission rehearsal');
    assert.deepEqual(blocked, [], 'The read-only journey attempted a form or tracker write');
    console.log(JSON.stringify({ target: live ? 'live' : 'staging', browser: engine, version: browser.version(), viewport,
      input: touch ? 'touch emulation' : 'keyboard', omitLocalDev,
      flow: 'Contact, Work, project, six Estimate questions, Privacy Policy, both success pages', localDev: [...localDev], pageErrors }));
    assert.deepEqual(pageErrors.filter(error => !expectedReducedMotionMessages.has(error.message)), [],
      'The page threw an uncaught JavaScript exception');
    return localDev.size > 0;
  } finally {
    await context.close();
  }
}

try {
  const hasLocalDev = await checkJourney({ width: 1440, height: 900 }, false, false);
  await checkJourney({ width: 390, height: 844 }, engine !== 'firefox', false);
  if (engine === 'chromium' && hasLocalDev) {
    await checkJourney({ width: 670, height: 390 }, true, true);
    await checkJourney({ width: 1440, height: 900 }, false, true);
  }
} finally {
  await browser.close();
}
