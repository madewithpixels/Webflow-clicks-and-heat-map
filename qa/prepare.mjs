import { copyFile, cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { validateSites } from '../webflow/validate-config.mjs';

const databaseId = process.argv[2]?.toLowerCase();
const repo = new URL('../', import.meta.url);
const source = path => new URL(path, repo);
const liveConfig = JSON.parse(await readFile(source('wrangler.jsonc'), 'utf8'));
if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(databaseId || '') ||
    liveConfig.d1_databases.some(binding => binding.database_id === databaseId)) {
  throw new Error('Pass the UUID of a separate QA database.');
}

const name = 'mwp-interaction-maps-qa';
const primary = 'https://' + name + '.madewithpixels.workers.dev';
const secondary = 'https://fixture-' + name + '.madewithpixels.workers.dev';
const destination = process.argv[3]
  ? pathToFileURL(resolve(process.argv[3]) + '/')
  : source('.maps/qa-fixture/');
const output = path => new URL(path, destination);
await mkdir(output('assets/webflow/'), { recursive: true });

const config = {
  name, main: 'worker.mjs', compatibility_date: liveConfig.compatibility_date,
  compatibility_flags: liveConfig.compatibility_flags,
  workers_dev: true, preview_urls: true,
  assets: { directory: './assets', html_handling: 'drop-trailing-slash' },
  d1_databases: [{ binding: 'DB', database_name: name, database_id: databaseId }]
};
const page = {
  zones: ['estimate'], states: ['project_type', 'features'],
  performance: true, colourScheme: true, scroll: { sections: ['estimate'] }, pace: ['estimate-fixture-v1'], feedback: { 'fixture-question': ['yes', 'no'] },
  events: {
    click: ['fixture-click', 'working', 'slow', 'unresponsive', 'repeat', 'estimate-next', 'estimate-back'],
    dwell: ['estimate-next', 'estimate-back'],
    reach: ['project_type', 'features'], advance: ['project_type'],
    'estimate-invalid': ['project_type', 'enquiry'], 'estimate-attempt': ['enquiry'],
    'estimate-failed': ['enquiry'], 'estimate-sent': ['enquiry'],
    'no-response': ['working', 'slow', 'unresponsive'], 'repeat-click': ['repeat']
  }
};
const sites = {
  'qa-main': { origins: [primary], pages: { '/estimate': page } },
  'qa-second': { origins: [secondary], pages: { '/estimate': page } }
};

const errors = validateSites(sites);
if (errors.length) throw new Error(errors.join('\n'));

const worker = await readFile(source('worker.mjs'), 'utf8');
const adapter = await readFile(source('webflow/staging.js'), 'utf8');
const policyImport = "'./webflow/sites.example.json'";
const originGuard = "location.origin !== 'https://madewithpixels-dev.webflow.io'";
if (!worker.includes(policyImport) || !adapter.includes(originGuard)) {
  throw new Error('Check that the fixture still targets the live Worker and adapter source.');
}
const client = await Promise.all(['public/pace.js', 'public/compare.js', 'public/maps.js'].map(path => readFile(source(path), 'utf8')));
const fixture = await readFile(source('qa/fixture.js'), 'utf8');

await Promise.all([
  writeFile(output('wrangler.json'), JSON.stringify(config, null, 2)),
  writeFile(output('sites.json'), JSON.stringify(sites, null, 2)),
  writeFile(output('worker.mjs'), worker.replace(policyImport, "'./sites.json'")),
  cp(source('migrations/'), output('migrations/'), { recursive: true }),
  ...['maps-api.mjs', 'reader-pins.mjs'].map(path => copyFile(source(path), output(path))),
  copyFile(source('qa/estimate.html'), output('assets/estimate.html')),
  writeFile(output('assets/_headers'), '/*\n  X-Robots-Tag: noindex, nofollow\n'),
  writeFile(output('assets/maps.js'), client.join('\n')),
  writeFile(output('assets/webflow/staging.js'), adapter.replace(originGuard, '!' + JSON.stringify([primary, secondary]) + '.includes(location.origin)')),
  writeFile(output('assets/fixture.js'), 'const primaryOrigin = ' + JSON.stringify(primary) + ';\n' +
    'const secondaryOrigin = ' + JSON.stringify(secondary) + ';\n' + fixture)
]);
console.log('Prepared the isolated QA Worker configuration in ' + destination.pathname);
