(() => {
  'use strict';

  const sum = (rows, test) => rows.reduce((n, row) => n + (test(row) ? row.count : 0), 0);
  const ratio = (n, d) => d > 0 ? n / d : null;
  const rowKey = row => [row.kind, row.label, row.cell].join('\u001f');
  const safeRows = rows => rows.map(({ kind, label, cell, count }) => ({ kind, label, cell, count }));

  function compare(first, second, metadata = {}) {
    const metrics = [];
    const add = (name, a, ad, b, bd) => {
      const firstRate = ratio(a, ad), secondRate = ratio(b, bd);
      metrics.push({ name, first: { count: a, denominator: ad, rate: firstRate },
        second: { count: b, denominator: bd, rate: secondRate },
        difference: firstRate == null || secondRate == null ? null : secondRate - firstRate });
    };
    const labels = (rows, kinds) => [...new Set(rows.filter(r => kinds.includes(r.kind)).map(r => r.label))].sort();
    const all = [...first, ...second];
    for (const label of labels(all, ['section-seen'])) {
      const seenA = sum(first, r => r.kind === 'section-seen' && r.label === label);
      const seenB = sum(second, r => r.kind === 'section-seen' && r.label === label);
      add('Section reach · ' + label, seenA,
        sum(first, r => r.kind === 'section-sample' && r.label === label), seenB,
        sum(second, r => r.kind === 'section-sample' && r.label === label));
      add('Engagement after reach · ' + label,
        sum(first, r => r.kind === 'section-engaged' && r.label === label), seenA,
        sum(second, r => r.kind === 'section-engaged' && r.label === label), seenB);
    }
    for (const label of labels(all, ['click']).filter(label => all.some(r => r.kind === 'click' && r.label === label && r.cell === -1))) {
      add('Named interaction · ' + label,
        sum(first, r => r.kind === 'click' && r.label === label && r.cell === -1),
        sum(first, r => r.kind === 'sample'),
        sum(second, r => r.kind === 'click' && r.label === label && r.cell === -1),
        sum(second, r => r.kind === 'sample'));
    }
    for (const label of labels(all, ['reach'])) {
      const reachedA = sum(first, r => r.kind === 'reach' && r.label === label);
      const reachedB = sum(second, r => r.kind === 'reach' && r.label === label);
      add('Estimate advance · ' + label,
        sum(first, r => r.kind === 'advance' && r.label === label), reachedA,
        sum(second, r => r.kind === 'advance' && r.label === label), reachedB);
    }
    const paceKinds = ['pace-speed', 'pace-pixels', 'pace-precatch', 'pace-dwell', 'pace-distance', 'pace-short', 'pace-interrupted', 'pace-return', 'pace-jump'];
    const pacing = rows => rows.filter(r => paceKinds.includes(r.kind)).map(r => ({
      kind: r.kind, label: r.label, bucket: r.cell % 100, group: Math.floor(r.cell / 100), count: r.count,
      settings: Math.floor(r.cell / 100) >= 36 ? 'recorded settings group' : 'historical settings unknown'
    })).sort((a, b) => a.label.localeCompare(b.label) || a.kind.localeCompare(b.kind) || a.group - b.group || a.bucket - b.bucket);
    const paceA = pacing(first), paceB = pacing(second);
    const versionsA = [...new Set(paceA.map(r => r.label))].sort();
    const versionsB = [...new Set(paceB.map(r => r.label))].sort();
    const commonVersions = versionsA.filter(v => versionsB.includes(v));
    const unmatchedVersions = [...versionsA.filter(v => !versionsB.includes(v)).map(label => ({ period: 'first', label })),
      ...versionsB.filter(v => !versionsA.includes(v)).map(label => ({ period: 'second', label }))];
    const paceMap = rows => new Map(rows.map(r => [rowKey({ ...r, cell: r.group * 100 + r.bucket }), r.count]));
    const paceRowsA = paceMap(paceA), paceRowsB = paceMap(paceB);
    const pacingComparison = [...new Set([...paceRowsA.keys(), ...paceRowsB.keys()])].sort().map(key => {
      const [kind, label, cell] = key.split('\u001f');
      const group = Math.floor(Number(cell) / 100);
      return { kind, label, group, bucket: Number(cell) % 100,
        settings: group >= 36 ? 'recorded settings group' : 'historical settings unknown',
        firstCount: paceRowsA.get(key) || 0, secondCount: paceRowsB.get(key) || 0 };
    }).filter(row => commonVersions.includes(row.label));
    const settings = rows => rows.filter(r => r.kind === 'perf-profile').map(row => ({ label: row.label, group: row.cell,
      settings: window.MWPScrollPace?.summarizePerformance([row])?.[0]?.settings || 'Settings group ' + row.cell, count: row.count }));
    const periods = [
      { from: metadata.ranges?.[0]?.from || '', to: metadata.ranges?.[0]?.to || '', counts: safeRows(first), performanceSettings: settings(first), pacing: paceA },
      { from: metadata.ranges?.[1]?.from || '', to: metadata.ranges?.[1]?.to || '', counts: safeRows(second), performanceSettings: settings(second), pacing: paceB }
    ];
    return { generatedAt: metadata.generatedAt || new Date().toISOString(), filters: metadata.filters || {},
      ranges: metadata.ranges || [], measurementLabels: {
        sectionReach: 'sections seen / eligible page loads', engagement: 'engaged after reach / sections seen',
        namedInteractions: 'named activations / measured page loads', estimateProgress: 'advanced / reached at each step',
        rateDifference: 'compared (second) rate minus selected (first) rate',
        pacing: 'coarse aggregate buckets; no exact percentiles; navigation jumps kept separate',
        performanceSettings: 'overlapping settings rows; counts are not unique visitors', historical: 'pacing rows without settings are marked historical settings unknown'
      }, beatVersions: { first: versionsA, second: versionsB, comparable: commonVersions, unmatched: unmatchedVersions },
      metrics, pacingComparison, periods };
  }

  function csv(data) {
    const q = value => '"' + String(value ?? '').replaceAll('"', '""') + '"';
    const out = ['section,period,metric,count,denominator,rate,difference,kind,beat,settings,bucket'];
    for (const m of data.metrics) for (const period of ['first', 'second']) {
      const value = m[period];
      out.push(['rate', period, m.name, value.count, value.denominator, value.rate, m.difference, '', '', '', ''].map(q).join(','));
    }
    for (const row of data.pacingComparison) for (const [period, count] of [['first', row.firstCount], ['second', row.secondCount]]) {
      out.push(['pacing', period, row.kind, count, '', '', '', row.kind, row.label, row.settings, row.bucket].map(q).join(','));
    }
    for (const period of data.periods.entries()) for (const setting of period[1].performanceSettings) {
      out.push(['performance settings', period[0] === 0 ? 'first' : 'second', setting.label, setting.count, '', '', '', '', '', setting.group, ''].map(q).join(','));
    }
    return out.join('\r\n');
  }
  window.MWPReportCompare = { compare, csv };
})();
