import { copyFile, mkdir } from 'node:fs/promises';

const assets = new URL('../.maps/worker-assets/', import.meta.url);
await mkdir(new URL('webflow/', assets), { recursive: true });
await Promise.all([
  copyFile(new URL('../public/maps.js', import.meta.url), new URL('maps.js', assets)),
  copyFile(new URL('staging.js', import.meta.url), new URL('webflow/staging.js', assets))
]);
