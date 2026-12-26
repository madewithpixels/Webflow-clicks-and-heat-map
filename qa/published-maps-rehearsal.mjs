// Run the maps-enabled consent bundle against the actual published markup and disposable storage.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { chromium } from 'playwright-core';
import { prepareMapsConsent, replacePublishedConsent } from '../webflow/prepare-maps-consent.mjs';
import worker from '../worker.mjs';
import { runEstimateJourney } from './estimate-journey.mjs';
import { sqliteD1 } from './sqlite-d1.mjs';

const origin = 'https://www.madewithpixels.co.uk';
const project = '/portfolio/shepherd-machinery';
const paths = ['/', '/estimate', project];
const pack = await prepareMapsConsent(process.argv[2]);
const published = new Map(await Promise.all(paths.map(async path => {
  const response = await fetch(origin + path, { redirect: 'error', signal: AbortSignal.timeout(15000) });
  assert.equal(response.status, 200, path);
  const html = await response.text();
  assert.ok(!html.includes('/webflow/live.js'), `Public maps are already installed on ${path}`);
  return [path, { launch: html, candidate: replacePublishedConsent(html, pack) }];
})));
const assets = new Map(await Promise.all(['/maps.js', '/webflow/live.js'].map(async path =>
  [path, await readFile(new URL('../.maps/worker-assets' + path, import.meta.url), 'utf8')]
)));
const staticHosts = new Set(['cdn.prod.website-files.com', 'webflow-files-prod.global.ssl.fastly.net',
  'assets.website-files.com', 'uploads-ssl.webflow.com', 'cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com']);
const schema = (await Promise.all(['0001_interaction_maps.sql', '0002_reader_devices.sql', '0003_live_totals_retention.sql']
  .map(name => readFile(new URL('../migrations/' + name, import.meta.url), 'utf8')))).join('\n');
const reader = 'test-only-published-maps-reader';
const browser = await chromium.launch(process.env.MAPS_QA_CHROME
  ? { executablePath: process.env.MAPS_QA_CHROME } : { channel: 'chrome' });

async function rehearse(viewport, input, breakpoint, colorScheme) {
  const db = new DatabaseSync(':memory:');
  db.exec(schema);
  const env = { DB: sqliteD1(db), MAPS_READ_TOKEN: 'test-only-published-master-reader',
    MAPS_LIVE_READ_TOKEN: reader, MAPS_ENABLE_MWP_LIVE: 'true' };
  const context = await browser.newContext({ viewport, hasTouch: input === 'touch',
    reducedMotion: 'reduce', colorScheme, serviceWorkers: 'block' });
  let phase = 'launch';
  const seen = [];
  const uploads = [];
  const forms = [];
  try {
    await context.route('**/*', async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin === origin && request.method() === 'GET' && request.isNavigationRequest() && published.has(url.pathname)) {
        return route.fulfill({ contentType: 'text/html', body: published.get(url.pathname)[phase] });
      }
      if (url.origin === 'https://www.googletagmanager.com' && url.pathname === '/gtag/js') {
        return route.fulfill({ contentType: 'text/javascript', body: '' });
      }
      if (url.origin === pack.endpoint) {
        seen.push(url.pathname);
        if (request.method() === 'GET' && assets.has(url.pathname)) {
          return route.fulfill({ contentType: 'text/javascript', body: assets.get(url.pathname) });
        }
        const response = await worker.fetch(new Request(url, { method: request.method(),
          headers: await request.allHeaders(), body: request.postData() ?? undefined }), env);
        if (request.method() === 'POST' && url.pathname === '/v1/collect') {
          uploads.push({ status: response.status, ...request.postDataJSON() });
        }
        return route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers),
          body: await response.text() });
      }
      if (request.method() === 'POST' && url.pathname.startsWith('/api/v1/form/')) forms.push(url.pathname);
      if (request.method() === 'GET' && url.protocol === 'https:' && staticHosts.has(url.hostname)) return route.continue();
      return route.abort();
    });

    const open = async path => {
      const page = await context.newPage();
      page.setDefaultTimeout(20000);
      const response = await page.goto(origin + path, { waitUntil: 'load' });
      assert.equal(response.status(), 200);
      return page;
    };
    const count = (page, kind, label) => db.prepare(`SELECT coalesce(SUM(count), 0) AS count
      FROM totals WHERE site = 'mwp-live' AND page = ? AND bp = ? AND kind = ? AND label = ? AND cell = -1`)
      .get(page, breakpoint, kind, label).count;
    const tap = locator => input === 'touch' ? locator.tap() : locator.click();
    const accept = page => tap(page.locator('#cc-accept-btn'));
    const flush = page => page.evaluate(() => window.MWPMaps.flush());
    const version = page => page.evaluate(() => window.CookieConsentConfig.version);
    const noMaps = async page => assert.equal(await page.evaluate(() => Boolean(window.MWPMaps)), false);

    const home = await open('/');
    assert.equal(await version(home), pack.launchVersion);
    await accept(home);
    await home.waitForFunction(id => window.dataLayer?.some(entry => entry?.[0] === 'config' && entry?.[1] === id), pack.ga4);
    assert.deepEqual(seen, [], 'GA4-only acceptance loaded a maps asset');

    phase = 'candidate';
    await home.reload({ waitUntil: 'load' });
    assert.equal(await version(home), pack.mapsVersion);
    await home.locator('#cc-accept-btn').waitFor();
    const projectLink = home.locator(`#portfolio .folio-list-link[href="${project}"]`);
    // Keep the captured Home document open while exercising the real portfolio link.
    await projectLink.evaluate(link => link.addEventListener('click', event => event.preventDefault()));
    await tap(projectLink);
    await noMaps(home);
    assert.deepEqual(seen, [], 'The new version must ask again before loading maps');

    await accept(home);
    await home.waitForFunction(() => window.__mwpLiveAdapterInstalled);
    await flush(home);
    assert.equal(count('/', 'click', 'project-shepherd-machinery'), 0, 'A pre-consent click was replayed');
    await tap(projectLink);
    await flush(home);
    assert.equal(count('/', 'click', 'project-shepherd-machinery'), 1);
    assert.equal(count('/', 'section-seen', 'folio'), 1, 'Work section reach');
    assert.equal(count('/', 'colour-scheme', colorScheme), 1, 'Home browser colour preference');

    const estimate = await open('/estimate');
    await estimate.waitForFunction(() => window.__mwpLiveAdapterInstalled);
    await runEstimateJourney(estimate, input);
    await flush(estimate);
    for (const [index, step] of ['project_type', 'website_size', 'brand_state', 'content_state', 'visual_assets', 'features'].entries()) {
      assert.equal(count('/estimate', 'reach', step), 1, step);
      assert.equal(count('/estimate', 'advance', step), Number(index < 5), step);
    }
    assert.equal(count('/estimate', 'colour-scheme', colorScheme), 1, 'Estimate browser colour preference');
    assert.ok(uploads.length && uploads.every(batch => batch.status === 204 && batch.site === 'mwp-live' && batch.bp === breakpoint));
    assert.deepEqual(forms, []);

    const report = new URL('/v1/report', pack.endpoint);
    const day = uploads.find(batch => batch.page === '/estimate').day;
    report.search = new URLSearchParams({ site: 'mwp-live', page: '/estimate', bp: breakpoint, from: day, to: day });
    const readReport = token => worker.fetch(new Request(report, { headers: {
      Origin: origin, ...(token ? { Authorization: `Bearer ${token}` } : {})
    } }), env);
    assert.equal((await readReport()).status, 401);
    const authorised = await readReport(reader);
    assert.equal(authorised.status, 200);
    assert.ok((await authorised.json()).rows.some(row => row.kind === 'advance' && row.label === 'project_type' && row.count === 1));
    const beforeReport = uploads.length;
    const overlay = await open('/estimate?mwp-maps');
    await overlay.getByLabel('Read passcode').fill(reader);
    await tap(overlay.getByRole('button', { name: 'Unlock', exact: true }));
    const firstStep = overlay.locator('.funnel tbody tr').filter({ hasText: 'project type' });
    await firstStep.getByText('1 / 1 (100%)', { exact: true }).waitFor();
    const preference = colorScheme === 'dark' ? 'Dark' : 'Light';
    const schemeRow = overlay.locator('.colour-scheme-rows tr').filter({ hasText: preference });
    await schemeRow.getByText('1 / 1 (100%)', { exact: true }).waitFor();
    await flush(overlay);
    assert.equal(uploads.length, beforeReport, 'The private report tab must not collect');
    await overlay.close();

    const beforeProject = seen.length;
    const portfolio = await open(project);
    await noMaps(portfolio);
    assert.equal(seen.length, beforeProject);
    await portfolio.close();

    const preferences = estimate.locator('[data-cc-open]:visible');
    if (!(await preferences.count())) await tap(estimate.locator('summary.mwp-css-nav_summary[aria-controls]'));
    await tap(preferences.first());
    const beforeWithdrawal = seen.length;
    await Promise.all([estimate.waitForEvent('load'), home.waitForEvent('load'),
      tap(estimate.locator('#cc-modal-reject-btn'))]);
    await noMaps(home);
    await noMaps(estimate);
    assert.equal(seen.length, beforeWithdrawal, 'Withdrawal should stop any further map requests');

    const workload = Object.fromEntries(paths.slice(0, 2).map(path => {
      const batches = uploads.filter(batch => batch.page === path);
      return [path, { batches: batches.length, rows: batches.reduce((total, batch) => total + batch.rows.length, 0) }];
    }));
    console.log(JSON.stringify({ viewport, input, breakpoint, colorScheme, workload,
      passed: 'renewed consent, Home click and Work reach, six Estimate reaches and five advances, private overlay, project exclusion and withdrawal' }));
  } finally {
    await context.close();
    db.close();
  }
}

try {
  await rehearse({ width: 1440, height: 900 }, 'click', 'desktop', 'dark');
  await rehearse({ width: 390, height: 844 }, 'touch', 'mobile', 'light');
} finally {
  await browser.close();
}
