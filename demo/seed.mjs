const projects = ['project-halstead', 'project-voice-focus', 'project-farmer-norton'];
const steps = ['project', 'scope', 'timing', 'result'];

export function seed(store, date) {
  const bps = ['desktop', 'tablet', 'mobile-landscape', 'mobile'];
  for (let days = 0; days < 7; days++) {
    const day = new Date(+date - days * 86400000).toISOString().slice(0, 10);
    for (const [layout, bp] of bps.entries()) {
      const sample = 32 - layout * 5 - days;
      const rows = [['sample', '', -1, sample]];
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
