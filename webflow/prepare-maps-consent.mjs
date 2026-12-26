import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const require = createRequire(import.meta.url);
const publicHosts = ['madewithpixels.co.uk', 'www.madewithpixels.co.uk'];
const mapsEndpoint = 'https://mwp-interaction-maps.madewithpixels.workers.dev';

export async function prepareMapsConsent(cookieRepo = '../MWP-Cookie-Consent-Banner') {
  const root = resolve(cookieRepo);
  const siteFile = name => resolve(root, 'sites/madewithpixels', name);
  const load = async name => JSON.parse(await readFile(siteFile(name), 'utf8'));
  const [current, candidate] = await Promise.all([load('site.json'), load('next-maps.json')]);
  const build = require(resolve(root, 'sites/build-pack.cjs'));

  assert.ok(current.ga4 && candidate.ga4 === current.ga4, 'Expected the same GA4 measurement ID for both phases');
  assert.ok(!current.interactionMaps && !current.googleAds && !candidate.googleAds, 'Expected GA4 launch and GA4 plus maps only');
  assert.deepEqual(current.config.categories, ['analytics']);
  assert.deepEqual(candidate.config.categories, ['analytics']);
  assert.notEqual(candidate.config.version, current.config.version, 'Maps must prompt visitors for the new consent version');
  assert.deepEqual([...current.productionHosts].sort(), publicHosts);
  assert.deepEqual([...candidate.productionHosts].sort(), publicHosts);
  assert.deepEqual(candidate.interactionMaps.pages, ['/', '/estimate']);
  assert.equal(candidate.interactionMaps.endpoint, mapsEndpoint);
  candidate.interactionMaps.site = 'mwp-live';
  candidate.interactionMaps.adapter = mapsEndpoint + '/webflow/live.js';

  const launch = build(current, resolve(root, 'dist'));
  const maps = build(candidate, resolve(root, 'dist'));
  assert.deepEqual(launch.pending, []);
  assert.deepEqual(maps.pending, []);
  return {
    launch: launch.files, maps: maps.files, endpoint: mapsEndpoint,
    launchVersion: current.config.version, mapsVersion: candidate.config.version, ga4: current.ga4
  };
}

export function replacePublishedConsent(html, { launch, maps }) {
  for (const [name, original] of Object.entries(launch)) {
    const sections = html.split(original.trim());
    assert.equal(sections.length, 2, `Expected exactly one published copy of ${name}`);
    html = sections.join(maps[name].trim());
  }
  return html;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { launch, maps, launchVersion, mapsVersion } = await prepareMapsConsent(process.argv[2]);
  const output = resolve(process.argv[3] ?? '.maps/public-maps-release');
  const rollback = resolve(output, 'ga4-only-rollback');
  await mkdir(rollback, { recursive: true });
  await Promise.all([
    ...Object.entries(maps).map(([name, code]) => writeFile(resolve(output, name), code)),
    ...Object.entries(launch).map(([name, code]) => writeFile(resolve(rollback, name), code))
  ]);
  console.log(`${mapsVersion} release snippets in ${output}; ${launchVersion} rollback snippets in ${rollback}`);
}
