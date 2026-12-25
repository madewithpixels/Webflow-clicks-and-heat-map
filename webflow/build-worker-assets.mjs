import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';

const assets = new URL('../.maps/worker-assets/', import.meta.url);
await mkdir(new URL('webflow/', assets), { recursive: true });
const browserScripts = await Promise.all(['pace.js', 'compare.js', 'maps.js']
  .map(name => readFile(new URL('../public/' + name, import.meta.url), 'utf8')));
await Promise.all([
  writeFile(new URL('maps.js', assets), browserScripts.join('\n')),
  ...['staging.js', 'live.js'].map(name =>
    copyFile(new URL('staging.js', import.meta.url), new URL('webflow/' + name, assets)))
]);
