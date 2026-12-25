(() => {
  'use strict';

  const speeds = [0.25, 0.5, 1, 2, 3, 5, 8, 12];
  const pixels = [125, 250, 500, 1000, 2000, 4000, 8000, 16000];
  const times = [100, 200, 300, 500, 750, 1000, 2000, 4000, 8000];
  const distances = [0.25, 0.5, 1, 2, 3, 5, 8, 12];
  const inputs = ['pointer', 'touch', 'unknown'];
  const tiers = ['unknown', 'low', 'mid', 'high'];
  const motions = ['normal', 'catch', 'jump'];
  const types = {
    'pace-speed': { bins: speeds, stride: 1 },
    'pace-pixels': { bins: pixels, stride: 1 },
    'pace-precatch': { bins: speeds, stride: 1 },
    'pace-dwell': { bins: times, stride: 10 },
    'pace-distance': { bins: distances, stride: 1 }
  };
  const band = (bounds, value) => {
    const index = bounds.findIndex(limit => value < limit);
    return index < 0 ? bounds.length : index;
  };
  // Version 1 settings groups follow the 36 legacy input/tier/motion groups.
  // Fixed categories only; never upload MWPPerf.signals or its free-text reason.
  const caps = ['Cap unknown', '25 fps cap', '30 fps cap', '60 fps cap'];
  const modes = ['Mode unknown', 'Full mode', 'Lite mode'];
  const preferences = ['Motion preference unknown', 'Reduced motion off', 'Reduced motion on'];
  const sources = ['Selection unknown', 'Automatic', 'Remembered', 'Forced test', 'Script selected'];
  function readPerformance(perf, root, reduced) {
    const tier = tiers.includes(perf?.tier) ? perf.tier : 'unknown';
    const input = inputs.includes(perf?.input) ? perf.input : 'unknown';
    const cap = Math.max(0, [null, 25, 30, 60].indexOf(perf?.fps));
    const mode = root.hasAttribute('data-lite') || perf?.stats?.lite?.on === true ? 2 : perf ? 1 : 0;
    const preference = typeof reduced === 'boolean' ? (reduced ? 2 : 1) : 0;
    const reason = typeof perf?.reason === 'string' ? perf.reason : '';
    const source = /^forced by \?perf=/.test(reason) ? 3 : /remembered|earlier this session/.test(reason) ? 2
      : /^(signals:|measured |software)/.test(reason) ? 1 : /^set/.test(reason) ? 4 : 0;
    const profile = ((cap * 3 + mode) * 3 + preference) * 5 + source;
    return { tier, input, profile, group: groupFor(input, tier, 'normal', profile) };
  }
  const groupFor = (input, tier, motion, profile) => {
    const inputIndex = inputs.includes(input) ? inputs.indexOf(input) : inputs.indexOf('unknown');
    const tierIndex = Math.max(0, tiers.indexOf(tier));
    const legacy = (inputIndex * tiers.length + tierIndex) * motions.length + motions.indexOf(motion);
    return legacy + (Number.isInteger(profile) && profile >= 0 && profile < 180 ? (profile + 1) * 36 : 0);
  };
  function groupName(group) {
    const base = group % 36;
    const name = [inputs[Math.floor(base / 12)], tiers[Math.floor(base / 3) % 4],
      base % 3 === 2 ? 'navigation jump' : motions[base % 3]]
      .filter(value => value !== 'unknown' && value !== 'normal').join(' · ') || 'Input unknown';
    if (group < 36) return name;
    const profile = Math.floor(group / 36) - 1;
    return [name, caps[Math.floor(profile / 45)], modes[Math.floor(profile / 15) % 3],
      preferences[Math.floor(profile / 5) % 3], sources[profile % 5]].join(' · ');
  }
  function summarizePerformance(rows) {
    return rows.filter(row => row.kind === 'perf-profile' && row.label === 'settings-v1')
      .map(row => ({ settings: groupName(row.cell), count: row.count }));
  }
  const speedBand = pass => pass.speed == null ? 9 : band(speeds, pass.speed / pass.height);

  function readTagged(elements, triggers, y, viewport) {
    const beats = [];
    for (const element of elements) {
      if (!element.getClientRects().length) continue;
      const id = element.dataset.heatmapTrigger;
      const trigger = id && triggers?.getById?.(id);
      if (id && !trigger) continue;
      const spacer = element.parentElement?.classList.contains('pin-spacer') ? element.parentElement : element;
      const box = trigger ? null : spacer.getBoundingClientRect();
      const offset = element.dataset.heatmapBeatMode === 'viewport' ? viewport : 0;
      const start = Math.max(0, trigger ? trigger.start : y + box.top - offset);
      const end = trigger ? trigger.end : y + box.bottom;
      const value = (key, fallback) => element.dataset[key] === undefined ? fallback : Number(element.dataset[key]);
      beats.push({
        label: element.dataset.heatmapBeat, start, end,
        visibleStart: start + (end - start) * value('heatmapVisibleFrom', 0),
        visibleEnd: start + (end - start) * value('heatmapVisibleTo', 1),
        shortMs: value('heatmapShortMs', 300)
      });
    }
    return beats;
  }

  function create(record) {
    let beats = [];
    let previous;
    let motion;
    let velocity;
    const completed = new Set();
    const jumped = new Set();

    function emit(beat, pass, kind, index = 0) {
      record(pass.bp, kind, beat.label, pass.group * 100 + index);
    }

    function markJump(beat, bp, input, tier, profile) {
      const id = bp + ':' + beat.label;
      if (!jumped.has(id)) {
        emit(beat, { bp, group: groupFor(input, tier, 'jump', profile) }, 'pace-jump');
        jumped.add(id);
      }
    }

    function reset(interrupted = false) {
      for (const beat of beats) {
        if (interrupted && beat.pass) emit(beat, beat.pass, 'pace-interrupted');
        beat.pass = beat.exit = undefined;
      }
      previous = motion = velocity = undefined;
    }

    function configure(next) {
      const valid = next.filter(beat => /^[a-z0-9][a-z0-9_-]{0,63}$/.test(beat.label || '') &&
        Number.isFinite(beat.shortMs) && beat.shortMs > 0 && Number.isFinite(beat.start) && Number.isFinite(beat.end) && beat.end > beat.start &&
        beat.visibleStart >= beat.start && beat.visibleEnd <= beat.end && beat.visibleStart < beat.visibleEnd);
      const unchanged = valid.length === beats.length && valid.every((beat, index) =>
        ['label', 'start', 'end', 'visibleStart', 'visibleEnd', 'shortMs'].every(key => beat[key] === beats[index][key]));
      if (unchanged) return;
      reset(true);
      beats = valid.map(beat => ({ ...beat }));
    }

    function step(y, now, height, bp, input, tier, profile) {
      if (!height || !Number.isFinite(y) || !Number.isFinite(now)) return;
      const from = previous;
      if (from && now <= from.now) return;
      previous = { y, now, bp, profile, tier };
      if (!from) return;
      if (from.bp !== bp || from.profile !== profile || from.tier !== tier) {
        reset(true);
        previous = { y, now, bp, profile, tier };
        return;
      }
      if (motion && now > motion.until) motion = undefined;
      const delta = y - from.y;
      const jump = motion?.kind === 'jump' ? motion : undefined;
      const jumpDirection = jump && Math.sign(jump.position - jump.origin);
      const onJump = jumpDirection && Math.sign(delta) === jumpDirection;
      if (jump && delta && (!onJump || (y - jump.position) * jumpDirection >= -1)) motion = undefined;
      const jumpStart = onJump ? Math.min(jump.origin, jump.position) : 0;
      const jumpEnd = onJump ? Math.max(jump.origin, jump.position) : 0;
      const elapsed = now - from.now;
      const speed = !onJump && elapsed <= 120 && delta > 0 ? delta * 1000 / elapsed : null;
      if (onJump) velocity = undefined;
      else if (speed != null) velocity = { value: speed, now };
      const travel = Math.min(elapsed, 80);
      const overlap = (low, high) => Math.max(0, Math.min(Math.max(y, from.y), high) - Math.max(Math.min(y, from.y), low));

      for (const beat of beats) {
        const id = bp + ':' + beat.label;
        if (onJump && overlap(Math.max(beat.start, jumpStart), Math.min(beat.end, jumpEnd)) > 0) {
          markJump(beat, bp, input, tier, profile);
          if (beat.pass) emit(beat, beat.pass, 'pace-interrupted');
          beat.pass = beat.exit = undefined;
          continue;
        }
        if (beat.exit && now - beat.exit.now <= 2000 && from.y >= beat.end && y < beat.end) {
          if (!onJump) emit(beat, beat.exit, 'pace-return');
          beat.exit = undefined;
        }
        if (completed.has(id)) continue;
        const caught = motion?.kind === 'catch' && motion.position > motion.origin &&
          motion.position >= beat.start - 1 &&
          (motion.position <= beat.end + 1 || motion.origin <= beat.start);
        const mode = caught ? 'catch' : 'normal';
        if (!beat.pass && delta > 0 && from.y <= beat.start && y >= beat.start) {
          beat.pass = { bp, height, speed, group: groupFor(input, tier, mode, profile), time: 0, distance: 0,
            before: mode === 'catch' ? motion.before : undefined };
        }
        const pass = beat.pass;
        if (!pass) continue;
        const modeIndex = motions.indexOf(mode);
        const previousMode = pass.group % motions.length;
        if (modeIndex > previousMode) {
          pass.group += modeIndex - previousMode;
          pass.before = caught ? motion.before : undefined;
        }
        const wasVisible = from.y >= beat.visibleStart && from.y < beat.visibleEnd;
        pass.time += delta ? overlap(beat.visibleStart, beat.visibleEnd) / Math.abs(delta) * travel +
          (wasVisible ? elapsed - travel : 0) : (wasVisible ? elapsed : 0);
        pass.distance += overlap(beat.start, beat.end);
        if (y < beat.start) {
          emit(beat, pass, 'pace-interrupted');
          beat.pass = undefined;
        } else if (y >= beat.end) {
          const entryBand = speedBand(pass);
          if (pass.speed != null) {
            emit(beat, pass, 'pace-speed', entryBand);
            emit(beat, pass, 'pace-pixels', band(pixels, pass.speed));
          }
          if (pass.before != null) emit(beat, pass, 'pace-precatch', band(speeds, pass.before / pass.height));
          emit(beat, pass, 'pace-dwell', entryBand * 10 + band(times, pass.time));
          emit(beat, pass, 'pace-distance', band(distances, pass.distance / pass.height));
          if (pass.time < beat.shortMs) emit(beat, pass, 'pace-short', entryBand);
          beat.exit = { ...pass, now };
          beat.pass = undefined;
          completed.add(id);
        }
      }
    }

    return {
      configure, step, reset,
      completedJump(from, to, bp, input, tier, profile) {
        const start = Math.min(from, to);
        const end = Math.max(from, to);
        for (const beat of beats) {
          if (Math.min(beat.end, end) > Math.max(beat.start, start)) markJump(beat, bp, input, tier, profile);
        }
      },
      motion(kind, position, now, duration, approach) {
        if ((kind !== 'catch' && kind !== 'jump') || !Number.isFinite(position)) return;
        const { from, incomingPxPerSecond } = approach || {};
        const origin = Number.isFinite(from) ? from : previous?.y;
        const durationMs = Number.isFinite(duration) ? duration : 1000;
        const incoming = Number.isFinite(incomingPxPerSecond) && incomingPxPerSecond > 0 ? incomingPxPerSecond : undefined;
        const before = incoming ?? (velocity && now - velocity.now < 180 ? velocity.value : undefined);
        motion = { kind, position, origin, until: now + Math.min(5000, Math.max(250, durationMs)), before };
      },
      forget(bp, label, kind) {
        const recorded = kind === 'pace-jump' ? jumped : completed;
        recorded.delete(bp + ':' + label);
      }
    };
  }

  function rangeText(bounds, index) {
    const low = bounds[index - 1] ?? 0;
    return index < bounds.length ? low + '–' + bounds[index] : '≥' + low;
  }

  const sum = values => values.reduce((total, count) => total + count, 0);

  function percentileBand(histogram, fraction, total = sum(histogram)) {
    if (!total || (fraction === 0.95 && total < 100)) return -1;
    let remaining = Math.ceil(total * fraction);
    for (const [index, count] of histogram.entries()) {
      remaining -= count;
      if (remaining <= 0) return index;
    }
    return -1;
  }

  function percentile(histogram, bounds, fraction) {
    const index = percentileBand(histogram, fraction);
    return index < 0 ? '—' : rangeText(bounds, index);
  }

  function summarize(rows) {
    const groups = new Map();
    for (const { kind, label, count, cell } of rows) {
      if (!kind.startsWith('pace-')) continue;
      const group = Math.floor(cell / 100);
      const index = cell % 100;
      const key = label + ':' + group;
      if (!groups.has(key)) groups.set(key, { label, group: groupName(group), metrics: {} });
      const metrics = groups.get(key).metrics;
      (metrics[kind] ||= [])[index] = count;
    }
    return [...groups.values()].map(({ label, group, metrics }) => {
      const read = key => metrics[key] || [];
      const hist = key => Array.from({ length: types[key].bins.length + 1 }, (_, index) => read(key)[index] || 0);
      const passes = Array(10).fill(0);
      const dwell = Array(times.length + 1).fill(0);
      for (const [index, count] of read('pace-dwell').entries()) {
        if (!count) continue;
        passes[Math.floor(index / types['pace-dwell'].stride)] += count;
        dwell[index % types['pace-dwell'].stride] += count;
      }
      const quantiles = (key, fractions) => fractions.map(fraction => percentile(hist(key), types[key].bins, fraction));
      const entryHistogram = hist('pace-speed');
      const speedSamples = sum(entryHistogram);
      const precatchSamples = sum(hist('pace-precatch'));
      const precatchMedian = quantiles('pace-precatch', [0.5])[0];
      const entryBands = [0.1, 0.5, 0.9, 0.95].map(fraction => percentileBand(entryHistogram, fraction, speedSamples));
      const spread = speedSamples >= 10
        ? Math.max(0, (speeds[entryBands[2] - 1] ?? 0) - (speeds[entryBands[0]] ?? Infinity))
        : 0;
      const short = passes.flatMap((count, index) => count ? [{
        band: index === 9 ? 'Speed unknown' : rangeText(speeds, index), count, short: read('pace-short')[index] || 0
      }] : []);
      return {
        label, group,
        completed: sum(passes),
        returnsDenominator: sum(passes) + (read('pace-interrupted')[0] || 0),
        speedSamples, precatchSamples, spread,
        entry: entryBands.map(index => index < 0 ? '—' : rangeText(speeds, index)),
        px: quantiles('pace-pixels', [0.5])[0],
        precatch: precatchSamples ? precatchMedian : '—',
        dwell: percentile(dwell, times, 0.5),
        distance: quantiles('pace-distance', [0.5])[0],
        interrupted: read('pace-interrupted')[0] || 0,
        returns: read('pace-return')[0] || 0,
        jumps: read('pace-jump')[0] || 0,
        shortCount: sum(short.map(group => group.short)),
        short
      };
    });
  }

  window.MWPScrollPace = { create, readTagged, summarize, readPerformance, summarizePerformance };
})();
