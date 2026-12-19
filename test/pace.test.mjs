import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const window = {};
runInNewContext(readFileSync(new URL('../public/pace.js', import.meta.url), 'utf8'), { window });
const { create, summarize } = window.MWPScrollPace;
const beat = { label: 'intro-text-v1', start: 100, end: 200, visibleStart: 120, visibleEnd: 180, shortMs: 300 };

test('pacing reports the first complete pass, catch speeds and a quick return from aggregate bands', () => {
  const rows = [];
  const pace = create((bp, kind, label, cell) => rows.push({ bp, kind, label, cell, count: 1 }));
  pace.configure([beat]);
  const scroll = (y, time) => pace.step(y, time, 800, 'desktop', 'pointer', 'high');
  scroll(0, 0);
  scroll(85, 100);
  pace.motion('catch', 100, 110, 1500);
  scroll(110, 150);
  scroll(245, 250);
  scroll(190, 340);
  scroll(85, 450);
  scroll(245, 520);
  const [summary] = summarize(rows);
  assert.equal(summary.group, 'pointer · high · catch');
  assert.equal(summary.completed, 1);
  assert.equal(summary.precatch, '1–2');
  assert.equal(summary.precatchSamples, 1);
  assert.equal(summary.entry[0], '0.5–1');
  assert.equal(summary.entry[3], '—');
  assert.equal(summary.returns, 1);
  assert.equal(summary.short[0].short, 1);
});

test('pacing excludes interruptions from short exposures and includes time held while the content is visible', () => {
  const rows = [];
  const pace = create((bp, kind, label, cell) => rows.push({ bp, kind, label, cell, count: 1 }));
  pace.configure([beat]);
  const scroll = (y, time) => pace.step(y, time, 800, 'mobile', 'touch', 'mid');
  scroll(0, 0);
  scroll(150, 100);
  pace.reset(true);
  scroll(0, 150);
  scroll(150, 250);
  scroll(230, 1450);
  const [summary] = summarize(rows);
  assert.equal(summary.completed, 1);
  assert.equal(summary.interrupted, 1);
  assert.equal(summary.short[0].short, 0);
  assert.equal(summary.dwell, '1000–2000');
  const before = rows.length;
  pace.reset();
  scroll(0, 1500);
  scroll(230, 1550);
  assert.equal(rows.length, before);
});

test('a catch already inside a beat does not relabel a nearby beat outside the catch destination', () => {
  const rows = [];
  const pace = create((bp, kind, label, cell) => rows.push({ bp, kind, label, cell, count: 1 }));
  pace.configure([beat, { ...beat, label: 'logo-marquee-v1', start: 170, end: 260, visibleStart: 190, visibleEnd: 240 }]);
  const scroll = (y, time) => pace.step(y, time, 800, 'desktop', 'pointer', 'high');
  scroll(0, 0);
  scroll(180, 100);
  pace.motion('catch', 245, 120, 600);
  scroll(245, 230);
  scroll(270, 520);
  const byLabel = Object.fromEntries(summarize(rows).map(result => [result.label, result]));
  assert.equal(byLabel['intro-text-v1'].group, 'pointer · high');
  assert.equal(byLabel['logo-marquee-v1'].group, 'pointer · high · catch');
  assert.equal(byLabel['logo-marquee-v1'].precatch, '2–3');
});

test('a catch marks beats entered during its glide and keeps the speed from the magnet', () => {
  const rows = [];
  const pace = create((bp, kind, label, cell) => rows.push({ bp, kind, label, cell, count: 1 }));
  pace.configure([beat, { ...beat, label: 'logo-marquee-v1', start: 260, end: 360, visibleStart: 260, visibleEnd: 360 }]);
  const scroll = (y, time) => pace.step(y, time, 800, 'desktop', 'pointer', 'high');
  scroll(0, 0);
  scroll(40, 80);
  pace.motion('catch', 240, 100, 600, { from: 50, incomingPxPerSecond: 3600 });
  scroll(115, 120);
  scroll(240, 510);
  scroll(280, 650);
  scroll(390, 750);
  const byLabel = Object.fromEntries(summarize(rows).map(result => [result.label, result]));
  assert.equal(byLabel['intro-text-v1'].group, 'pointer · high · catch');
  assert.equal(byLabel['intro-text-v1'].precatch, '3–5');
  assert.equal(byLabel['logo-marquee-v1'].group, 'pointer · high');
});

test('report shows a conservative entry-speed spread and counts short exposures with unknown speed', () => {
  const rows = [
    ['pace-speed', 1, 12], ['pace-speed', 6, 2],
    ['pace-dwell', 16, 12], ['pace-dwell', 61, 2], ['pace-dwell', 92, 3],
    ['pace-short', 6, 2], ['pace-short', 9, 1]
  ].map(([kind, cell, count]) => ({ label: beat.label, kind, cell, count }));
  const [summary] = summarize(rows);
  assert.equal(summary.completed, 17);
  assert.equal(summary.speedSamples, 14);
  assert.equal(summary.spread, 4.5);
  assert.equal(summary.shortCount, 3);
  assert.equal(summary.short.at(-1).band, 'Speed unknown');
  assert.equal(summarize(rows.map(row => ({ ...row, count: 1 })))[0].spread, 0);
});

test('navigation jumps count separately and leave the first real pass and its quick return measurable', () => {
  const rows = [];
  const pace = create((bp, kind, label, cell) => rows.push({ bp, kind, label, cell, count: 1 }));
  pace.configure([beat]);
  const scroll = (y, time) => pace.step(y, time, 800, 'desktop', 'pointer', 'high');
  scroll(0, 0);
  pace.motion('jump', 4000, 10, 500);
  scroll(4000, 50);
  pace.motion('jump', 40, 100, 500);
  scroll(40, 150);
  assert.deepEqual(rows.map(row => row.kind), ['pace-jump']);
  scroll(145, 190);
  scroll(245, 250);
  scroll(195, 290);
  const [jump, pass] = summarize(rows);
  assert.equal(jump.group, 'pointer · high · navigation jump');
  assert.equal(jump.jumps, 1);
  assert.equal(jump.completed, 0);
  assert.equal(jump.speedSamples, 0);
  assert.equal(pass.completed, 1);
  assert.equal(pass.returns, 1);
});

test('catch summaries count only measured pre-catch speeds and keep missing values out of zero', () => {
  const rows = [
    { label: beat.label, kind: 'pace-dwell', cell: 100 + 36, count: 2 },
    { label: beat.label, kind: 'pace-precatch', cell: 100 + 4, count: 2 },
    { label: beat.label, kind: 'pace-interrupted', cell: 100, count: 2 },
    { label: beat.label, kind: 'pace-return', cell: 100, count: 1 }
  ];
  const [summary] = summarize(rows);
  assert.equal(summary.completed, 2);
  assert.equal(summary.precatchSamples, 2);
  assert.equal(summary.precatch, '2–3');
  assert.equal(summary.interrupted, 2);
  assert.equal(summary.returns, 1);
  const noMeasurements = summarize(rows.filter(row => row.kind !== 'pace-precatch'))[0];
  assert.equal(noMeasurements.precatchSamples, 0);
  assert.equal(noMeasurements.precatch, '—');
});

test('a backward menu jump clears a recent exit without creating a quick return', () => {
  const rows = [];
  const pace = create((bp, kind, label, cell) => rows.push({ bp, kind, label, cell, count: 1 }));
  pace.configure([beat]);
  const scroll = (y, time) => pace.step(y, time, 800, 'desktop', 'pointer', 'high');
  scroll(40, 0);
  scroll(145, 70);
  scroll(240, 110);
  pace.motion('jump', 50, 130, 0, { from: 240 });
  scroll(80, 150);
  scroll(50, 180);
  assert.deepEqual(rows.filter(row => row.kind === 'pace-jump').map(row => row.label), [beat.label]);
  assert.equal(rows.some(row => row.kind === 'pace-return'), false);
});


test('settings distinguish cap, Lite, preference and selection source, and preserve historical pacing', () => {
  const { readPerformance, summarizePerformance } = window.MWPScrollPace;
  const full = readPerformance({ tier: 'high', input: 'pointer', fps: 60, reason: 'signals: nothing weak' }, { hasAttribute: () => false }, false);
  const lite = readPerformance({ tier: 'low', input: 'touch', fps: 25, reason: 'forced by ?perf=low' }, { hasAttribute: () => true }, true);
  const summaries = summarizePerformance([full, lite].map(p => ({ kind: 'perf-profile', label: 'settings-v1', cell: p.group, count: 1 })));
  assert.match(summaries[0].settings, /high · 60 fps cap · Full mode · Reduced motion off · Automatic/);
  assert.match(summaries[1].settings, /low · 25 fps cap · Lite mode · Reduced motion on · Forced test/);
  assert.equal(summarize([{ kind: 'pace-dwell', label: beat.label, cell: 900, count: 1 }])[0].group, 'pointer · high');
  const unknown = readPerformance({ tier: 'secret', fps: 144, reason: 'private text' }, { hasAttribute: () => false });
  assert.match(summarizePerformance([{ kind: 'perf-profile', label: 'settings-v1', cell: unknown.group, count: 1 }])[0].settings, /Cap unknown/);
});

test('a settings change interrupts an active pass and a later complete pass uses the new settings', () => {
  const rows = [];
  const pace = create((bp, kind, label, cell) => rows.push({ bp, kind, label, cell, count: 1 }));
  pace.configure([beat]);
  const { readPerformance } = window.MWPScrollPace;
  const root = { hasAttribute: () => false };
  const high = readPerformance({ tier: 'high', fps: 60 }, root, false);
  const mid = readPerformance({ tier: 'mid', fps: 30 }, root, false);
  pace.step(0, 0, 800, 'desktop', 'pointer', 'high', high.profile);
  pace.step(130, 100, 800, 'desktop', 'pointer', 'high', high.profile);
  pace.step(160, 150, 800, 'desktop', 'pointer', 'mid', mid.profile);
  pace.step(220, 200, 800, 'desktop', 'pointer', 'mid', mid.profile);
  assert.equal(rows.filter(r => r.kind === 'pace-dwell').length, 0);
  pace.step(0, 300, 800, 'desktop', 'pointer', 'mid', mid.profile);
  pace.step(250, 400, 800, 'desktop', 'pointer', 'mid', mid.profile);
  const summary = summarize(rows);
  assert.equal(summary[0].interrupted, 1);
  assert.match(summary[0].group, /60 fps cap/);
  assert.equal(summary[1].completed, 1);
  assert.match(summary[1].group, /30 fps cap/);
});
