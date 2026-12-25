// Exercise the published staging build without submitting another enquiry.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { runEstimateJourney } from './estimate-journey.mjs';

const base = 'https://madewithpixels-dev.webflow.io';
const browser = await chromium.launch(process.env.MAPS_QA_CHROME
  ? { executablePath: process.env.MAPS_QA_CHROME } : { channel: 'chrome' });

async function checkJourney(viewport, touch, omitLocalDev) {
  const context = await browser.newContext({ viewport, hasTouch: touch, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const localDev = new Set();
  const blocked = [];
  const pageErrors = [];
  try {
    await context.route('**/*', route => {
      const request = route.request();
      const pathname = new URL(request.url()).pathname;
      if (pathname.includes('localdev-1.0.0.js')) {
        localDev.add(request.url());
        if (omitLocalDev) return route.fulfill({ contentType: 'text/javascript', body: '' });
      }
      if (pathname === '/v1/collect' || (request.method() === 'POST' && pathname.startsWith('/api/v1/form/'))) {
        blocked.push(pathname);
        return route.abort();
      }
      return route.continue();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    page.on('pageerror', error => pageErrors.push(error.message));
    const open = async path => {
      const response = await page.goto(base + path, { waitUntil: 'load' });
      assert.equal(response?.status(), 200, path);
      assert.equal(new URL(page.url()).pathname, path);
    };
    const activate = locator => touch ? locator.tap() : locator.press('Enter');
    const menu = page.locator('summary.mwp-css-nav_summary[aria-controls]');
    const menuLink = async (name, destination) => {
      await activate(menu);
      const link = page.getByRole('navigation').getByRole('link', { name, exact: true });
      await activate(link);
      await page.waitForURL(base + destination);
    };

    await open('/');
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
    await page.waitForURL(base + '/portfolio/shepherd-machinery');
    await page.getByRole('heading', { name: /Shepherd Machinery/ }).first().waitFor();

    await open('/estimate');
    const estimate = await runEstimateJourney(page, touch ? 'touch' : 'keyboard');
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
    assert.ok(localDev.size > 0, 'LocalDev was not seen on the published release');
    assert.deepEqual(blocked, [], 'The read-only journey attempted a form or tracker write');
    assert.deepEqual(pageErrors, [], 'The page threw an uncaught JavaScript exception');
    console.log(JSON.stringify({ viewport, input: touch ? 'touch emulation' : 'keyboard', omitLocalDev,
      flow: 'Contact, Work, project, six Estimate questions, Privacy Policy, both success pages', localDev: [...localDev], pageErrors }));
  } finally {
    await context.close();
  }
}

try {
  await checkJourney({ width: 1440, height: 900 }, false, false);
  await checkJourney({ width: 390, height: 844 }, true, false);
  await checkJourney({ width: 670, height: 390 }, true, true);
  await checkJourney({ width: 1440, height: 900 }, false, true);
} finally {
  await browser.close();
}
