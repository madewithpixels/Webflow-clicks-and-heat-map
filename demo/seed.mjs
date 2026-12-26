const projects = ['project-halstead', 'project-voice-focus', 'project-farmer-norton'];
const steps = ['project', 'scope', 'timing', 'result'];

export function seed(store, date) {
  const bps = ['desktop', 'tablet', 'mobile-landscape', 'mobile'];
  for (let days = 0; days < 7; days++) {
    const day = new Date(+date - days * 86400000).toISOString().slice(0, 10);
    for (const [layout, bp] of bps.entries()) {
      const sample = 32 - layout * 5 - days;
      const rows = [['sample', '', -1, sample]];
      const dark = Math.floor(sample * 0.4);
      rows.push(['colour-scheme', 'dark', -1, dark], ['colour-scheme', 'light', -1, sample - dark]);
      const seen = Math.floor(sample * 0.8);
      rows.push(['depth-sample', '', -1, sample], ['section-sample', 'folio', -1, sample],
        ['section-seen', 'folio', -1, seen], ['section-engaged', 'folio', -1, Math.floor(seen * 0.4)],
        ['feedback-shown', 'work-relevance', -1, seen], ['feedback-answer', 'work-relevance--yes', -1, Math.floor(seen * 0.35)],
        ['feedback-answer', 'work-relevance--partly', -1, Math.floor(seen * 0.2)], ['feedback-answer', 'work-relevance--no', -1, 1]);
      for (const [index, depth] of [10, 25, 50, 75, 90, 100].entries()) {
        rows.push(['depth', '', depth, Math.floor(sample * (1 - index * 0.11))]);
      }
      // Synthetic high/full and low/Lite settings, with pacing only for full mode.
      // profile 156 = 60 cap/full/motion off/automatic; 88 = 25 cap/Lite/motion on/forced.
      const fullGroup = 157 * 36 + (layout > 1 ? 21 : 9);
      const liteGroup = 89 * 36 + 15;
      rows.push(['perf-profile', 'settings-v1', fullGroup, sample - 4],
        ['perf-profile', 'settings-v1', liteGroup, 4]);
      const cohort = fullGroup * 100;
      rows.push(['pace-speed', 'folio-demo-v1', cohort + 3, 8], ['pace-speed', 'folio-demo-v1', cohort + 6, 3],
        ['pace-pixels', 'folio-demo-v1', cohort + 4, 8], ['pace-pixels', 'folio-demo-v1', cohort + 6, 3],
        ['pace-dwell', 'folio-demo-v1', cohort + 36, 8], ['pace-dwell', 'folio-demo-v1', cohort + 61, 3],
        ['pace-short', 'folio-demo-v1', cohort + 6, 3], ['pace-distance', 'folio-demo-v1', cohort + 3, 11],
        ['pace-return', 'folio-demo-v1', cohort, 1], ['repeat-click', 'project-halstead', -1, 1]);
      // Synthetic catcher comparisons include sparse/missing speed measurements,
      // interrupted passes and navigation-only activity without invented speeds.
      const caught = (157 * 36 + (layout > 1 ? 21 : 9) + 1) * 100;
      rows.push(['pace-dwell', 'folio-caught-demo-v1', caught + 36, 2],
        ['pace-speed', 'folio-caught-demo-v1', caught + 3, 1],
        ['pace-precatch', 'folio-caught-demo-v1', caught + 4, 1],
        ['pace-interrupted', 'folio-caught-demo-v1', caught, 1],
        ['pace-jump', 'folio-navigation-demo-v1', caught + 100, 2]);
      for (const [index, name] of projects.entries()) {
        rows.push(['click', name, -1, Math.max(1, 13 - index * 3 - layout - days)]);
        rows.push(['preview', name, -1, Math.max(1, 18 - index * 3 - layout - days)]);
      }
      rows.push(['click', 'estimate-open', -1, 8], ['dwell', 'estimate-open', -1, 7]);
      for (const [index, step] of steps.entries()) {
        const reached = Math.max(1, 19 - index * 4 - layout - days);
        rows.push(['reach', step, -1, reached]);
        if (index < steps.length - 1) rows.push(['advance', step, -1, Math.max(1, reached - 4)]);
      }
      for (const [zone, centres] of [
        ['folio', layout === 0 ? [[3, 4], [8, 4], [13, 4], [13, 8]] : [[5, 4], [11, 4], [6, 7], [12, 9]]],
        ['estimate', [[5, 5], [9, 6], [12, 9]]]
      ]) {
        for (let cell = 0; cell < 192; cell++) {
          const x = cell % 16;
          const y = Math.floor(cell / 16);
          const distance = Math.min(...centres.map(([cx, cy]) => (cx - x) ** 2 + (cy - y) ** 2));
          if (distance < 11 && layout < 3) rows.push(['move', zone, cell, Math.max(1, Math.floor(sample * Math.exp(-distance / 5) * 0.8))]);
          if (distance < 3) rows.push(['click', zone, cell, Math.max(1, 7 - distance - days)]);
          if (distance <= 1) rows.push(['hover', zone, cell, 6 - distance]);
        }
      }
      store.add(day, 'demo', '/', bp, rows);
    }
  }
}
