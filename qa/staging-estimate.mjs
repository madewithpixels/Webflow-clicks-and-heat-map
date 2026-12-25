// Rehearse the published Estimate with an isolated form transport and disposable totals.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { chromium } from 'playwright-core';
import worker from '../worker.mjs';
import { sqliteD1 } from './sqlite-d1.mjs';

const origin = 'https://madewithpixels-dev.webflow.io';
const entry = origin + '/estimate?mwp-maps-test';
const success = origin + '/estimate-consultation-success';
const api = 'https://mwp-interaction-maps.madewithpixels.workers.dev';
const fixtureText = 'synthetic-estimate-fixture';
const formPath = '/api/v1/form/683cced100c63d0f60a847a3';
const candidate = process.argv.includes('--candidate') ? await readFile(new URL('../webflow/staging.js', import.meta.url)) : null;
const db = new DatabaseSync(':memory:');
db.exec(await readFile(new URL('../migrations/0001_interaction_maps.sql', import.meta.url), 'utf8'));
const env = { DB: sqliteD1(db), MAPS_READ_TOKEN: 'isolated-estimate-fixture-only' };
const total = db.prepare('SELECT COALESCE(SUM(count),0) AS n FROM totals WHERE kind=? AND label=?');
const changed = db.prepare('SELECT total_changes() AS n');
const batches = [];
const formResponses = [];
const blocked = [];
const browser = await chromium.launch({
  channel: process.env.MAPS_QA_CHROME ? undefined : 'chrome',
  executablePath: process.env.MAPS_QA_CHROME
});
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
  await context.route('**/*', async route => {
    const req = route.request();
    const url = new URL(req.url());
    const method = req.method();
    if (req.url() === api + '/v1/collect' && method === 'POST') {
      const body = req.postData();
      assert.ok(!body.includes(fixtureText), 'Synthetic enquiry fields reached the collector');
      const before = changed.get().n;
      const response = await worker.fetch(new Request(url, { method, body, headers: await req.allHeaders() }), env);
      batches.push({ status: response.status, rows: JSON.parse(body).rows.length, bytes: Buffer.byteLength(body), writes: changed.get().n - before });
      return route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers) });
    }
    if (url.origin === 'https://webflow.com' && url.pathname === formPath && method === 'POST') {
      const code = formResponses.length === 0 ? 400 : 200;
      formResponses.push(code);
      return route.fulfill({ json: { code }, headers: { 'access-control-allow-origin': origin } });
    }
    if (req.url() === success && method === 'GET') {
      return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Simulated Estimate confirmation</title><h1>Simulated Estimate confirmation</h1>' });
    }
    if (req.url() === entry && method === 'GET') {
      const response = await route.fetch({ maxRedirects: 0 });
      const html = await response.text();
      assert.match(html, /data-turnstile-sitekey=/);
      // The isolated transport above handles both outcomes. The live challenge is never used in this copy.
      return route.fulfill({ response, body: html.replace(/\sdata-turnstile-(?:sitekey|reset)="[^"]*"/g, '') });
    }
    if (req.url() === api + '/webflow/staging.js' && candidate) {
      return route.fulfill({ contentType: 'text/javascript', body: candidate });
    }
    if (method !== 'GET' || req.isNavigationRequest() || req.url().includes(fixtureText)) {
      blocked.push([method, url.origin, url.pathname]);
      return route.abort();
    }
    return route.continue();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  await page.goto(entry);
  const wizard = page.locator('#mwp-adv');
  const active = wizard.locator('[data-stage][data-active="true"]');
  const forward = wizard.locator('[data-track="estimate-next"]:visible').first();
  await page.waitForFunction(() => document.querySelector('#mwp-adv')?.dataset.mwpMapsInitialised === 'true');
  const stages = ['project_type', 'website_size', 'brand_state', 'content_state', 'visual_assets', 'features'];
  const answers = ['new-site', 'small', 'established', 'everything', 'pro', 'blog'];
  const at = stage => wizard.locator(`[data-stage="${stage}"][data-active="true"]`).waitFor();
  await at(stages[0]);
  await forward.click({ force: true }); // Exercise the published aria-disabled link as a real click.
  await at(stages[0]);
  for (let i = 0; i < stages.length; i += 1) {
    await at(stages[i]);
    await active.locator(`[data-answer-id="${answers[i]}"]`).click();
    if (i === stages.length - 1) break;
    await forward.click();
    if (i === 0) {
      await at(stages[1]);
      await wizard.locator('[data-track="estimate-back"]:visible').first().click();
      await at(stages[0]);
      await active.locator(`[data-answer-id="${answers[0]}"]`).click();
      await forward.click();
    }
  }
  const form = wizard.locator('form.mwp-book-form');
  const submit = form.locator('.instant-quote-btn');
  await submit.click();
  assert.deepEqual(formResponses, [], 'A blank enquiry reached the network fixture');
  await form.locator('[data-mwp="book-first"]').fill(fixtureText);
  await form.locator('input[type="email"]').fill(fixtureText + '@example.invalid');
  await form.locator('textarea').fill(fixtureText);
  await submit.click();
  await wizard.locator('.w-form-fail').waitFor();
  await page.evaluate(() => window.MWPMaps.flush());
  assert.equal(total.get('estimate-failed', 'enquiry').n, 1);
  assert.equal(total.get('estimate-sent', 'enquiry').n, 0);
  await Promise.all([page.waitForURL(success), submit.click()]);
  const reached = stages.map(stage => total.get('reach', stage).n);
  const advanced = stages.map(stage => total.get('advance', stage).n);
  const outcomes = Object.fromEntries(['attempt', 'invalid', 'failed', 'sent'].map(kind => [kind, total.get('estimate-' + kind, 'enquiry').n]));
  console.log(JSON.stringify({ candidate: Boolean(candidate), reached, advanced, outcomes, batches, formResponses, blocked }));
  assert.deepEqual(formResponses, [400, 200]);
  assert.deepEqual(reached, [1, 1, 1, 1, 1, 1]);
  assert.deepEqual(advanced, [1, 1, 1, 1, 1, 0]);
  assert.deepEqual(outcomes, { attempt: 1, invalid: 1, failed: 1, sent: 1 });
  assert.ok(batches.length && batches.every(batch => batch.status === 204 && batch.writes === batch.rows + 1));
} finally {
  await browser.close();
  db.close();
}
