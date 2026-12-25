import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import test from 'node:test';
import sites from '../webflow/sites.example.json' with { type: 'json' };
import { validateMwpInstall, validateSites } from '../webflow/validate-config.mjs';

test('configured MWP sites pass and deliberate policy errors identify the location', () => {
  assert.deepEqual(validateSites(sites), []);
  const broken = structuredClone(sites);
  const spec = broken['mwp-staging'];
  spec.origins.push(spec.origins[0], 'https://example.test/path');
  spec.pages['/'].zones.push('folio');
  spec.pages['/'].states.push('bad--state');
  spec.pages['/'].events.advnace = ['TYPO'];
  spec.pages['/estimate'].events.advance.push('missing-stage');
  spec.pages['/estimate'].feedback = { q: ['yes', 'yes'] };
  const issues = validateSites(broken).join('\n');
  for (const expected of [
    /origins: duplicate/, /origins: invalid/, /zones: duplicate/, /reserved --/,
    /unsupported field "advnace"/, /invalid value "TYPO"/, /missing-stage.*also needs reach/,
    /feedback.q: duplicate/
  ]) assert.match(issues, expected);
});


test('the checked-in install agrees with the staging page policy', async () => {
  const template = await readFile(new URL('../webflow/install.html', import.meta.url), 'utf8');
  assert.deepEqual(validateMwpInstall(sites['mwp-staging'], template), []);
  assert.match(validateMwpInstall(sites['mwp-staging'], template.replace(',result', '')).join(' '), /Estimate steps/);
});
