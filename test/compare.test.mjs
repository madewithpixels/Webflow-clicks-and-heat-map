import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const window = {};
runInNewContext(readFileSync(new URL('../public/compare.js', import.meta.url), 'utf8'), { window });
const compare = window.MWPReportCompare.compare;

test('comparison keeps denominators, zero periods, historical pacing and settings overlap explicit', () => {
  const first = [
    { kind: 'sample', count: 4 },
    { kind: 'section-sample', label: 'work', count: 4 },
    { kind: 'section-seen', label: 'work', count: 2 },
    { kind: 'section-engaged', label: 'work', count: 1 },
    { kind: 'click', label: 'project-a', cell: -1, count: 2 },
    { kind: 'reach', label: 'project_type', count: 3 },
    { kind: 'advance', label: 'project_type', count: 2 },
    { kind: 'perf-profile', label: 'settings-v1', cell: 6513, count: 4 },
    { kind: 'perf-profile', label: 'settings-v1', cell: 6514, count: 2 },
    { kind: 'pace-dwell', label: 'work-wall-v1', cell: 15, count: 5 },
    { kind: 'pace-jump', label: 'work-wall-v1', cell: 15, count: 2 }
  ];
  const result = JSON.parse(JSON.stringify(compare(first, [], { generatedAt: '2026-12-19T00:00:00.000Z',
    filters: { site: 'mwp-staging', page: '/', breakpoint: 'desktop' },
    ranges: [{ from: '2026-12-01', to: '2026-12-07' }, { from: '2026-12-08', to: '2026-12-14' }] })));
  const reach = result.metrics.find(m => m.name === 'Section reach · work');
  assert.deepEqual(reach.first, { count: 2, denominator: 4, rate: 0.5 });
  assert.deepEqual(reach.second, { count: 0, denominator: 0, rate: null });
  assert.equal(reach.difference, null);
  assert.equal(result.metrics.find(m => m.name.includes('Estimate advance')).first.rate, 2 / 3);
  assert.equal(result.periods[0].performanceSettings.length, 2);
  assert.equal(result.pacingComparison.length, 0);
  assert.equal(result.periods[0].pacing.find(r => r.kind === 'pace-dwell').settings, 'historical settings unknown');
  assert.ok(result.periods[0].pacing.some(r => r.kind === 'pace-jump'));
  assert.equal(result.generatedAt, '2026-12-19T00:00:00.000Z');
});

test('mismatched beat labels are exported as separate versions and never presented as a match', () => {
  const a = [{ kind: 'pace-dwell', label: 'work-wall-v1', cell: 15, count: 2 }];
  const b = [{ kind: 'pace-dwell', label: 'work-wall-v2', cell: 16, count: 3 }];
  const result = JSON.parse(JSON.stringify(compare(a, b, { ranges: [{ from: 'a', to: 'b' }, { from: 'c', to: 'd' }] })));
  assert.deepEqual(result.beatVersions.comparable, []);
  assert.deepEqual(result.beatVersions.unmatched, [
    { period: 'first', label: 'work-wall-v1' }, { period: 'second', label: 'work-wall-v2' }
  ]);
  assert.deepEqual(result.pacingComparison, []);
  assert.equal(result.periods[0].pacing[0].count, 2);
  assert.equal(result.periods[1].pacing[0].count, 3);
});

test('JSON and CSV exports contain only selected filters and aggregate measurements', () => {
  const result = compare([
    { kind: 'sample', count: 2, visitorId: 'private-id', formValue: 'secret answer' },
    { kind: 'click', label: 'estimate-next', cell: -1, count: 1 }
  ], [], { generatedAt: '2026-12-19T01:02:03.000Z',
    filters: { site: 'mwp-staging', page: '/estimate', breakpoint: 'desktop' },
    ranges: [{ from: '2026-12-01', to: '2026-12-07' }, { from: '2026-12-08', to: '2026-12-14' }] });
  const json = JSON.stringify(result);
  const csv = window.MWPReportCompare.csv(result);
  assert.match(json, /"generatedAt":"2026-12-19T01:02:03.000Z"/);
  assert.match(json, /"site":"mwp-staging"/);
  assert.match(json, /named activations \/ measured page loads/);
  assert.match(json, /compared \(second\) rate minus selected \(first\) rate/);
  assert.doesNotMatch(json + csv, /private-id|secret answer|Authorization|Bearer|token/i);
  assert.match(csv, /estimate-next/);
  assert.match(csv, /section,period,metric,count,denominator,rate,difference/);
});
