import { readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';
import { MAP_LABEL, NAMED_EVENTS } from '../maps-api.mjs';

export function validateSites(sites) {
  const errors = [];
  const origins = new Set();
  const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const label = value => typeof value === 'string' && MAP_LABEL.test(value);
  const keys = (value, allowed, at) => {
    for (const key of Object.keys(value)) {
      if (!allowed.includes(key)) errors.push(`${at}: unsupported field "${key}"`);
    }
  };
  const list = (value, at, valid = label) => {
    if (!Array.isArray(value)) {
      errors.push(`${at}: expected an array`);
      return [];
    }
    const seen = new Set();
    for (const entry of value) {
      if (!valid(entry)) errors.push(`${at}: invalid value ${JSON.stringify(entry)}`);
      if (seen.has(entry)) errors.push(`${at}: duplicate value ${JSON.stringify(entry)}`);
      seen.add(entry);
    }
    return [...seen];
  };
  const combined = (prefix, targets, at) => {
    if (typeof prefix !== 'string') return;
    if (prefix.includes('--')) errors.push(`${at}: "${prefix}" contains the reserved -- separator`);
    for (const target of targets) {
      if (typeof target === 'string' && !label(`${prefix}--${target}`)) {
        errors.push(`${at}: "${prefix}--${target}" exceeds the accepted label format`);
      }
    }
  };
  const httpsOrigin = value => {
    if (typeof value !== 'string') return false;
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && url.origin === value;
    } catch {
      return false;
    }
  };
  if (!object(sites) || !Object.keys(sites).length) return ['Expected at least one configured site'];

  for (const [site, spec] of Object.entries(sites)) {
    if (!label(site)) errors.push(`${site}: malformed site key`);
    if (!object(spec)) {
      errors.push(`${site}: expected a site object`);
      continue;
    }
    keys(spec, ['origins', 'pages'], site);
    const siteOrigins = list(spec.origins, `${site}.origins`, httpsOrigin);
    if (!siteOrigins.length) errors.push(`${site}: expected at least one origin`);
    for (const origin of siteOrigins) {
      if (origins.has(origin)) errors.push(`${site}: origin ${origin} belongs to more than one site`);
      origins.add(origin);
    }
    if (!object(spec.pages) || !Object.keys(spec.pages).length) {
      errors.push(`${site}: expected at least one page policy`);
      continue;
    }
    for (const [path, page] of Object.entries(spec.pages)) {
      const at = `${site}${path}`;
      if (!/^\/(?:[a-z0-9_-]+(?:\/[a-z0-9_-]+)*)?$/.test(path)) errors.push(`${at}: malformed page path`);
      if (!object(page)) {
        errors.push(`${at}: expected a page policy object`);
        continue;
      }
      keys(page, ['colourScheme', 'performance', 'states', 'pace', 'scroll', 'zones', 'events', 'feedback'], at);
      const zones = list(page.zones, `${at}.zones`);
      const states = page.states === undefined ? [] : list(page.states, `${at}.states`);
      if (page.pace !== undefined) list(page.pace, `${at}.pace`);
      if (page.performance !== undefined && typeof page.performance !== 'boolean') {
        errors.push(`${at}.performance: expected a boolean`);
      }
      if (page.colourScheme !== undefined && typeof page.colourScheme !== 'boolean') {
        errors.push(`${at}.colourScheme: expected a boolean`);
      }
      if (page.scroll !== undefined) {
        if (object(page.scroll)) {
          keys(page.scroll, ['sections'], `${at}.scroll`);
          list(page.scroll.sections, `${at}.scroll.sections`);
        } else errors.push(`${at}.scroll: expected a scroll policy object`);
      }
      const events = {};
      if (object(page.events)) {
        keys(page.events, NAMED_EVENTS, `${at}.events`);
        for (const [kind, values] of Object.entries(page.events)) {
          events[kind] = list(values, `${at}.events.${kind}`);
        }
        for (const [kind, required] of [['advance', 'reach'], ['repeat-click', 'click'], ['no-response', 'click'], ['dwell', 'click']]) {
          for (const value of events[kind] ?? []) {
            if (!events[required]?.includes(value)) errors.push(`${at}.events.${kind}: "${value}" also needs ${required}`);
          }
        }
      } else errors.push(`${at}.events: expected an event policy object`);
      for (const state of states) combined(state, [...zones, ...(events.click ?? [])], `${at}.states`);
      if (page.feedback !== undefined) {
        if (object(page.feedback)) {
          for (const [question, values] of Object.entries(page.feedback)) {
            const target = `${at}.feedback.${question}`;
            if (!label(question)) errors.push(`${target}: malformed question label`);
            const answers = list(values, target);
            if (!answers.length) errors.push(`${target}: expected at least one answer`);
            combined(question, answers, target);
          }
        } else errors.push(`${at}.feedback: expected a feedback policy object`);
      }
    }
  }
  return errors;
}

export function validateMwpInstall(site, template) {
  const script = /<script>([\s\S]*?)<\/script>/.exec(template)?.[1];
  if (!script) return ['Missing install script in webflow/install.html'];
  const errors = [];
  function inspect(origin, pathname) {
    const loaded = [];
    runInNewContext(script, {
      location: new URL(pathname, origin), URLSearchParams, window: { addEventListener() {} },
      document: {
        createElement: () => ({ dataset: {}, addEventListener() {} }),
        head: { append: element => loaded.push(element) }
      }
    }, { timeout: 1000 });
    return loaded;
  }
  const steps = site.pages['/estimate']?.events.reach?.join(',');
  for (const origin of site.origins) {
    for (const page of Object.keys(site.pages)) {
      const [loader, ...extra] = inspect(origin, page);
      if (!loader || extra.length || loader.dataset.site !== 'mwp-staging') {
        errors.push(`Install loader does not match the staging site policy at ${origin}${page}`);
      } else if (page === '/estimate' && loader.dataset.estimateSteps !== steps) {
        errors.push('Install loader Estimate steps do not match the ordered reach policy');
      }
    }
    if (inspect(origin, '/unconfigured-page').length) errors.push('Install loader accepts a page outside the policy');
  }
  if (inspect('https://example.invalid', '/').length) errors.push('Install loader accepts an origin outside the policy');
  return errors;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const bundled = new URL('./sites.example.json', import.meta.url);
  const files = process.argv.length > 2 ? process.argv.slice(2) : [bundled];
  for (const file of files) {
    try {
      const sites = JSON.parse(await readFile(file, 'utf8'));
      const errors = validateSites(sites);
      if (!errors.length && file === bundled) {
        const template = await readFile(new URL('./install.html', import.meta.url), 'utf8');
        errors.push(...validateMwpInstall(sites['mwp-staging'], template));
      }
      if (errors.length) throw new Error(errors.join('\n'));
      console.log(`${file instanceof URL ? fileURLToPath(file) : file}: valid (${Object.keys(sites).join(', ')})`);
    } catch (error) {
      console.error(`${file}: ${error.message}`);
      process.exitCode = 1;
    }
  }
}
