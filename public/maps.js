(() => {
  'use strict';

  const script = document.currentScript;
  if (!script || window.MWPMaps || !script.dataset.site) return;
  const endpoint = new URL(script.dataset.endpoint || new URL(script.src).origin, location.href).href.replace(/\/$/, '');
  const site = script.dataset.site;
  const page = location.pathname;
  const live = site === 'mwp-live';
  if (live && (!['https://madewithpixels.co.uk', 'https://www.madewithpixels.co.uk'].includes(location.origin) ||
      !['/', '/estimate'].includes(page))) return;
  const key = /^[a-z0-9][a-z0-9_-]{0,63}$/;
  const trackSelector = '[data-track]';
  const zoneSelector = '[data-heatmap-zone]';
  const stateSelector = '[data-heatmap-state]';
  const width = 16;
  const height = 12;
  const mobile = matchMedia('(max-width:479px)');
  const mobileLandscape = matchMedia('(max-width:767px)');
  const tablet = matchMedia('(max-width:991px)');
  const breakpoint = () => mobile.matches ? 'mobile' : mobileLandscape.matches ? 'mobile-landscape'
    : tablet.matches ? 'tablet' : 'desktop';
  const overlayParam = new URLSearchParams(location.search).has('mwp-maps');
  const pauseKey = 'mwp-maps-qa:' + site;
  let qa = overlayParam;
  try { qa ||= sessionStorage.getItem(pauseKey) === '1'; } catch {}
  let allowed = script.dataset.collect === 'on';
  let panel;
  let dwellTimer;
  let lastMove = -Infinity;
  let run;
  const pending = new Map();
  const measured = new Map();
  let colourSchemeEnabled = false;
  let colourSchemeRecorded = false;
  let collectionVersion = 0;
  const crossed = new Set();
  const scrollRecorded = new Set();
  const scrollKinds = new Set(['depth-sample', 'depth', 'section-sample', 'section-seen', 'section-engaged']);
  const depthBands = [10, 25, 50, 75, 90, 100];
  const exposureSelector = '[data-heatmap-exposure]';
  const feedbackSelector = '[data-heatmap-feedback]';
  const feedbackPrompts = new Map();
  let feedbackObserver;
  let scrollEnabled = false;
  let performanceEnabled = false;
  let performanceObserver;
  let reducedMotion;
  let lastPerformanceGroup;
  const performanceRecorded = new Set();
  function performanceSettings() {
    return window.MWPScrollPace?.readPerformance(window.MWPPerf, document.documentElement, reducedMotion?.matches);
  }
  function samplePerformance() {
    if (!performanceEnabled || !collecting() || document.hidden) return;
    const settings = performanceSettings();
    if (!settings) return;
    if (lastPerformanceGroup !== undefined && lastPerformanceGroup !== settings.group) pace?.reset(true);
    lastPerformanceGroup = settings.group;
    const bp = breakpoint();
    const id = bp + ':' + settings.group;
    if (performanceRecorded.has(id)) return settings;
    performanceRecorded.add(id);
    add(bp, 'perf-profile', 'settings-v1', settings.group);
    return settings;
  }
  function startPerformance() {
    if (!performanceEnabled || !collecting()) return;
    if (!performanceObserver && typeof MutationObserver === 'function') {
      performanceObserver = new MutationObserver(samplePerformance);
      performanceObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-perf', 'data-lite'] });
    }
    samplePerformance();
  }
  let depthFrame = 0;
  let pageHeight = 0;
  let viewportHeight = 0;
  let sectionObserver;
  let sizeObserver;
  let exposureLayout;
  const pace = window.MWPScrollPace?.create(add);
  let readPaceBeats;
  let boundTriggers;
  let pacingLite = false;
  let scrollInput;
  let repeatClicks = new WeakMap();
  const responses = new Map();
  const inFlight = new Set();
  let retry = [];
  const maxPendingRows = 1200;
  const maxInFlight = 20;
  const collecting = () => allowed && !qa;

  function discardPending() {
    collectionVersion++;
    for (const [bp, rows] of pending) {
      if (rows.has('sample')) measured.delete(bp);
      for (const [kind, label, cell] of rows.values()) {
        if (kind === 'colour-scheme') colourSchemeRecorded = false;
        if (kind === 'perf-profile') performanceRecorded.delete(bp + ':' + cell);
        if (kind === 'move') crossed.delete(bp + ':' + label + ':' + cell);
        if (scrollKinds.has(kind)) scrollRecorded.delete(scrollKey(bp, kind, label, cell));
        if (kind === 'pace-dwell' || kind === 'pace-jump') pace?.forget(bp, label, kind);
        if (kind === 'feedback-shown' && feedbackPrompts.has(label)) feedbackPrompts.get(label).bp = undefined;
      }
    }
    if (run) {
      for (const [steps, step] of run.queued) steps.delete(step);
      run.queued.length = 0;
    }
    pending.clear();
    retry = [];
    clearTimeout(dwellTimer);
    repeatClicks = new WeakMap();
    for (const cancel of responses.values()) cancel();
    stopScroll();
    performanceObserver?.disconnect();
    performanceObserver = undefined;
    updateFeedback();
  }

  function add(bp, kind, label, cell = -1) {
    if (!collecting()) return;
    if (!pending.has(bp)) pending.set(bp, new Map());
    const bucket = pending.get(bp);
    if (!measured.has(bp)) {
      measured.set(bp, new Date().toISOString().slice(0, 10));
      bucket.set('sample', ['sample', '', -1, 1]);
    }
    if (kind === 'sample') return;
    const id = kind + ':' + label + ':' + cell;
    const row = bucket.get(id);
    if (row) row[3] = Math.min(1000, row[3] + 1);
    else if ([...pending.values()].reduce((count, rows) => count + rows.size, 0) < maxPendingRows) {
      bucket.set(id, [kind, label, cell, 1]);
    }
    return bucket.has(id);
  }

  function sample(bp = breakpoint()) {
    if (!collecting()) return;
    if (!measured.has(bp)) add(bp, 'sample', '');
    if (!colourSchemeEnabled || colourSchemeRecorded || document.hidden) return;
    const scheme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark'
      : matchMedia('(prefers-color-scheme: light)').matches ? 'light' : '';
    if (scheme) colourSchemeRecorded = add(bp, 'colour-scheme', scheme);
  }

  const scrollKey = (bp, kind, label, cell = -1) => [bp, kind, label, cell].join(':');

  function recordScroll(bp, kind, label = '', cell = -1) {
    const id = scrollKey(bp, kind, label, cell);
    if (!collecting() || scrollRecorded.has(id)) return;
    scrollRecorded.add(id);
    add(bp, kind, label, cell);
  }

  function sampleDepth() {
    if (!scrollEnabled || !collecting() || !pageHeight || !viewportHeight) return;
    const bp = breakpoint();
    const visibleEnd = Math.max(0, window.scrollY) + viewportHeight;
    const progress = visibleEnd >= pageHeight - 1 ? 100 : visibleEnd / pageHeight * 100;
    recordScroll(bp, 'depth-sample');
    for (const depth of depthBands) {
      if (depth <= progress) recordScroll(bp, 'depth', '', depth);
    }
  }

  function queueDepth() {
    if ((!scrollEnabled && !readPaceBeats) || !collecting() || document.hidden || depthFrame) return;
    depthFrame = requestAnimationFrame(() => {
      depthFrame = 0;
      sampleDepth();
      samplePace();
    });
  }

  function samplePace() {
    if (!readPaceBeats || !collecting()) return;
    const settings = samplePerformance() || (performanceEnabled ? performanceSettings() : undefined);
    if (document.documentElement.hasAttribute('data-lite')) {
      if (!pacingLite) pace.reset(true);
      pacingLite = true;
      return;
    }
    pacingLite = false;
    const perf = window.MWPPerf;
    // Read the clock when we read the position, including in delayed frame callbacks.
    const now = performance.now();
    pace.step(window.scrollY, now, viewportHeight, breakpoint(), scrollInput || perf?.input || 'unknown', perf?.tier, settings?.profile);
  }

  function refreshScroll() {
    samplePerformance();
    if ((!scrollEnabled && !readPaceBeats) || !collecting() || document.hidden) return;
    const root = document.scrollingElement || document.documentElement;
    pageHeight = root.scrollHeight;
    viewportHeight = root.clientHeight;
    sampleDepth();
    if (readPaceBeats) {
      const lite = document.documentElement.hasAttribute('data-lite');
      const triggers = lite ? undefined : window.ScrollTrigger || window.gsap?.plugins?.ScrollTrigger;
      bindTriggers(triggers);
      pace.configure(lite ? [] : readPaceBeats(triggers, window.scrollY, viewportHeight));
      samplePace();
    }
    const bp = breakpoint();
    if (!scrollEnabled || exposureLayout === bp || typeof IntersectionObserver !== 'function') return;
    sectionObserver?.disconnect();
    exposureLayout = bp;
    const observer = new IntersectionObserver(entries => {
      if (!collecting() || document.hidden || sectionObserver !== observer || bp !== breakpoint()) return;
      for (const entry of entries) {
        if (!entry.isIntersecting || !entry.intersectionRect.width || !entry.intersectionRect.height) continue;
        recordScroll(bp, 'section-seen', entry.target.getAttribute('data-heatmap-exposure'));
        observer.unobserve(entry.target);
      }
    }, { threshold: [0, 0.001] });
    sectionObserver = observer;
    for (const section of document.querySelectorAll(exposureSelector)) {
      const label = section.getAttribute('data-heatmap-exposure');
      if (!key.test(label || '') || !section.getClientRects().length) continue;
      recordScroll(bp, 'section-sample', label);
      observer.observe(section);
    }
  }

  function bindTriggers(triggers) {
    if (triggers === boundTriggers) return;
    boundTriggers?.removeEventListener?.('refresh', refreshScroll);
    triggers?.addEventListener?.('refresh', refreshScroll);
    boundTriggers = triggers;
  }

  function startScroll() {
    startPerformance();
    if ((!scrollEnabled && !readPaceBeats) || !collecting()) return;
    if (!sizeObserver && typeof ResizeObserver === 'function') {
      sizeObserver = new ResizeObserver(refreshScroll);
      sizeObserver.observe(document.body || document.documentElement);
    }
    refreshScroll();
  }

  function stopScroll() {
    if (depthFrame) cancelAnimationFrame(depthFrame);
    depthFrame = pageHeight = viewportHeight = 0;
    sizeObserver?.disconnect();
    sectionObserver?.disconnect();
    sizeObserver = sectionObserver = exposureLayout = undefined;
    bindTriggers(undefined);
    pace?.reset();
    scrollInput = undefined;
  }

  function coordinate(el, x, y) {
    const zone = el?.closest(zoneSelector);
    const label = zone?.getAttribute('data-heatmap-zone');
    if (!key.test(label || '')) return null;
    const rect = zone.getBoundingClientRect();
    if (!rect.width || !rect.height || x < rect.left || y < rect.top || x >= rect.right || y >= rect.bottom) return null;
    return [label, Math.floor((y - rect.top) / rect.height * height) * width + Math.floor((x - rect.left) / rect.width * width)];
  }

  function point(kind, el, x, y, bp = breakpoint()) {
    const cell = coordinate(el, x, y);
    if (!cell) return;
    if (kind === 'move') {
      const id = bp + ':' + cell.join(':');
      if (crossed.has(id)) return;
      crossed.add(id);
    }
    add(bp, kind, ...cell);
    return cell;
  }

  function named(el) {
    return el?.getAttribute('data-track') || '';
  }

  function markCentre(el) {
    const rect = el.getBoundingClientRect();
    return [rect.left + rect.width / 2, rect.top + rect.height / 2];
  }

  function trackFriction(control, label, bp, time) {
    if (control.hasAttribute?.('data-heatmap-repeat')) {
      const previous = repeatClicks.get(control);
      const burst = previous && bp === previous.bp && time - previous.last <= 700
        ? previous : { bp, times: [], last: time, counted: false };
      if (!burst.counted) {
        burst.times = burst.times.filter(start => time - start <= 700);
        burst.times.push(time);
        if (burst.times.length === 3) {
          add(bp, 'repeat-click', label);
          burst.counted = true;
        }
      }
      burst.last = time;
      repeatClicks.set(control, burst);
    }

    if (control.getAttribute('data-heatmap-response') !== 'aria-expanded' ||
        typeof MutationObserver !== 'function' || responses.has(control)) return;
    const before = control.getAttribute('aria-expanded');
    if (before !== 'true' && before !== 'false') return;
    let timer;
    const cancel = () => {
      observer.disconnect();
      clearTimeout(timer);
      responses.delete(control);
    };
    const changed = records => control.getAttribute('aria-expanded') !== before ||
      records.some(record => record.oldValue !== before);
    const observer = new MutationObserver(records => { if (changed(records)) cancel(); });
    observer.observe(control, { attributes: true, attributeFilter: ['aria-expanded'], attributeOldValue: true });
    responses.set(control, cancel);
    timer = setTimeout(() => {
      if (control.isConnected && !document.hidden && !changed(observer.takeRecords())) add(bp, 'no-response', label);
      cancel();
    }, 1000);
  }

  function showFeedback(prompt, label) {
    if (!collecting() || prompt.finished || prompt.bp) return;
    prompt.bp = breakpoint();
    add(prompt.bp, 'feedback-shown', label);
  }

  function updateFeedback() {
    if (!feedbackPrompts.size) return;
    feedbackObserver?.disconnect();
    for (const [label, prompt] of feedbackPrompts) {
      prompt.element.hidden = !collecting() || prompt.finished;
      if (!prompt.element.hidden && !prompt.bp) {
        if (feedbackObserver) feedbackObserver.observe(prompt.element);
        else showFeedback(prompt, label);
      }
    }
  }

  function enableFeedback() {
    if (feedbackPrompts.size) return;
    for (const element of document.querySelectorAll(feedbackSelector)) {
      const label = element.getAttribute('data-heatmap-feedback');
      if (key.test(label || '') && !feedbackPrompts.has(label)) feedbackPrompts.set(label, { element, finished: false });
    }
    if (!feedbackPrompts.size) return;
    if (typeof IntersectionObserver === 'function') {
      feedbackObserver = new IntersectionObserver(entries => {
        for (const entry of entries) {
          if (!entry.isIntersecting || !entry.intersectionRect.width || !entry.intersectionRect.height || document.hidden) continue;
          const label = entry.target.getAttribute('data-heatmap-feedback');
          if (feedbackPrompts.has(label)) showFeedback(feedbackPrompts.get(label), label);
          feedbackObserver.unobserve(entry.target);
        }
      }, { threshold: [0, 0.001] });
    }
    for (const [label, prompt] of feedbackPrompts) {
      prompt.element.addEventListener('click', event => {
        if (!event.isTrusted || !collecting() || prompt.finished) return;
        const answer = event.target.closest?.('[data-heatmap-answer]')?.getAttribute('data-heatmap-answer');
        const dismiss = event.target.closest?.('[data-heatmap-dismiss]');
        if (!dismiss && (!key.test(answer || '') || !key.test(label + '--' + answer))) return;
        showFeedback(prompt, label);
        if (!dismiss) add(prompt.bp, 'feedback-answer', label + '--' + answer);
        prompt.finished = true;
        const confirmation = prompt.element.querySelector('[data-heatmap-feedback-confirmation]');
        const options = prompt.element.querySelector('[data-heatmap-feedback-options]');
        if (!dismiss && confirmation && options) {
          options.hidden = true;
          confirmation.hidden = false;
          confirmation.focus();
        } else prompt.element.hidden = true;
        feedbackObserver?.unobserve(prompt.element);
      });
    }
    updateFeedback();
  }

  function makeBatch(bp, rows) {
    const random = crypto.getRandomValues(new Uint8Array(16));
    const batch = Array.from(random, value => value.toString(16).padStart(2, '0')).join('');
    return JSON.stringify({ site, page, bp, day: measured.get(bp), batch, rows });
  }

  function flush() {
    if (!collecting()) return Promise.resolve();
    const version = collectionVersion;
    const capacity = Math.max(0, maxInFlight - inFlight.size);
    const batches = retry.splice(0, capacity);
    for (const [bp, bucket] of pending) {
      const rows = Array.from(bucket.values());
      for (let i = 0; i < rows.length && batches.length < capacity; i += 300) {
        batches.push(makeBatch(bp, rows.slice(i, i + 300)));
        for (const row of rows.slice(i, i + 300)) bucket.delete(row[0] === 'sample' ? 'sample' : row[0] + ':' + row[1] + ':' + row[2]);
      }
      if (!bucket.size) pending.delete(bp);
    }
    // Submitted events may already be counted even if their response is lost.
    if (run) run.queued.length = 0;
    return Promise.all(batches.map((body) => {
      const request = fetch(endpoint + '/v1/collect', {
        method: 'POST', credentials: 'omit', keepalive: true, referrerPolicy: 'no-referrer',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, body
      })
        .then(response => { if (response.status >= 500 || response.status === 429) throw new Error('Retry batch'); })
        .catch(() => { if (collecting() && version === collectionVersion && retry.length < maxInFlight) retry.push(body); })
        .finally(() => inFlight.delete(request));
      inFlight.add(request);
      return request;
    }));
  }

  document.addEventListener('click', (event) => {
    const el = event.target;
    if (!collecting() || !event.isTrusted || !(el instanceof Element)) return;
    const control = el.closest(trackSelector);
    const label = named(control);
    const state = el.closest(stateSelector)?.getAttribute('data-heatmap-state');
    const bp = breakpoint();
    if (key.test(label)) {
      add(bp, 'click', label);
      trackFriction(control, label, bp, event.timeStamp);
      const stateLabel = state + '--' + label;
      if (key.test(state || '') && key.test(stateLabel)) add(bp, 'state-click', stateLabel);
      const section = scrollEnabled && control.closest(exposureSelector)?.getAttribute('data-heatmap-exposure');
      if (section && scrollRecorded.has(scrollKey(bp, 'section-seen', section))) {
        recordScroll(bp, 'section-engaged', section);
      }
    }
    if (event.detail > 0 || event.pointerType === 'touch' || event.pointerType === 'pen') {
      const cell = point('click', el, event.clientX, event.clientY, bp);
      if (cell && key.test(state || '') && key.test(state + '--' + cell[0])) {
        add(bp, 'state-click', state + '--' + cell[0], cell[1]);
      }
    }
  }, { capture: true, passive: true });

  document.addEventListener('pointermove', (event) => {
    if (!collecting() || !event.isTrusted || event.pointerType !== 'mouse' ||
        event.timeStamp - lastMove < 125 || !(event.target instanceof Element)) return;
    lastMove = event.timeStamp;
    point('move', event.target, event.clientX, event.clientY);
  }, { capture: true, passive: true });

  document.addEventListener('pointerover', (event) => {
    if (!collecting() || !event.isTrusted || event.pointerType !== 'mouse' || !(event.target instanceof Element)) return;
    const el = event.target.closest(trackSelector);
    if (!el || ['explicit', 'off'].includes(el.getAttribute('data-track-hover')) || el.contains(event.relatedTarget)) return;
    const label = named(el);
    if (!key.test(label)) return;
    clearTimeout(dwellTimer);
    dwellTimer = setTimeout(() => {
      if (!collecting() || document.hidden || !el.isConnected || !el.matches(':hover')) return;
      add(breakpoint(), 'dwell', label);
      point('hover', el, ...markCentre(el));
    }, 300);
  }, { capture: true, passive: true });

  document.addEventListener('pointerout', (event) => {
    if (event.pointerType !== 'mouse' || !(event.target instanceof Element)) return;
    const el = event.target.closest(trackSelector);
    if (el && !el.contains(event.relatedTarget)) clearTimeout(dwellTimer);
  }, { capture: true, passive: true });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearTimeout(dwellTimer);
      for (const cancel of responses.values()) cancel();
      sampleDepth();
      samplePace();
      pace?.reset(true);
      stopScroll();
      void flush();
    } else {
      if (colourSchemeEnabled && !colourSchemeRecorded) sample();
      startScroll();
    }
  });
  window.addEventListener('pagehide', () => {
    sampleDepth();
    samplePace();
    pace?.reset(true);
    stopScroll();
    void flush();
  });
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted || qa) return;
    try { qa = sessionStorage.getItem(pauseKey) === '1'; } catch {}
    if (qa) discardPending();
    else startScroll();
  });
  window.addEventListener('scroll', queueDepth, { passive: true });
  window.addEventListener('load', refreshScroll, { once: true });
  window.addEventListener('online', () => { void flush(); });
  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { sample(); refreshScroll(); }, 180);
  }, { passive: true });
  setInterval(() => { void flush(); }, 10000);

  function trackStep(kind, step) {
    if (!collecting() || !run) return;
    if (!run.metrics.has(kind)) run.metrics.set(kind, new Set());
    const steps = run.metrics.get(kind);
    if (steps.has(step)) return;
    steps.add(step);
    run.queued.push([steps, step]);
    add(run.bp, kind, step);
  }

  function beginEstimate(firstStep) {
    if (!key.test(firstStep)) return;
    run = { bp: breakpoint(), metrics: new Map(), queued: [], step: firstStep };
    trackStep('reach', firstStep);
  }

  function syncStartupQueue() {
    if (live) return;
    const queue = window.__mwpStartupQueue;
    if (queue?.setEnabled) queue.setEnabled(collecting());
    else if (!collecting()) queue?.clear?.();
  }

  function openOverlay() {
    qa = true;
    syncStartupQueue();
    discardPending();
    try { sessionStorage.setItem(pauseKey, '1'); } catch {}
    if (document.body) panel ||= makeOverlay(() => { panel = undefined; });
    else document.addEventListener('DOMContentLoaded', openOverlay, { once: true });
  }

  window.MWPMaps = Object.freeze({
    site,
    setCollectionEnabled(value) {
      allowed = value === true;
      syncStartupQueue();
      if (!collecting()) {
        discardPending();
      } else {
        sample();
        updateFeedback();
        startScroll();
        if (run) trackStep('reach', run.step);
      }
    },
    enableColourSchemeReport() {
      colourSchemeEnabled = true;
      sample();
    },
    enablePerformanceReport() {
      if (performanceEnabled || !window.MWPScrollPace?.readPerformance) return;
      performanceEnabled = true;
      reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
      reducedMotion.addEventListener?.('change', samplePerformance);
      window.addEventListener('mwp:perf', samplePerformance);
      startPerformance();
    },
    enableScrollReport() {
      scrollEnabled = true;
      startScroll();
    },
    enablePacing(read, sampleRate = 1) {
      if (!pace || readPaceBeats || typeof read !== 'function' ||
          !Number.isFinite(sampleRate) || sampleRate <= 0 || sampleRate > 1 || Math.random() >= sampleRate) return;
      readPaceBeats = read;
      window.addEventListener('wheel', () => { if (collecting()) scrollInput = 'pointer'; }, { passive: true });
      window.addEventListener('touchstart', () => { if (collecting()) scrollInput = 'touch'; }, { passive: true });
      startScroll();
    },
    refreshPacing: refreshScroll,
    enableFeedback,
    paceMotion(kind, position, durationMs = 1000, approach) {
      if (readPaceBeats && collecting() && !document.hidden && !document.documentElement.hasAttribute('data-lite')) {
        pace.motion(kind, position, performance.now(), durationMs, approach);
      }
    },
    completeStartupJump(from, position) {
      if (!readPaceBeats || !collecting() || document.hidden || document.documentElement.hasAttribute('data-lite') ||
          !Number.isFinite(from) || !Number.isFinite(position)) return false;
      const target = Math.min(Math.max(0, position), Math.max(0, pageHeight - viewportHeight));
      if (!viewportHeight || Math.abs(window.scrollY - target) > 2) return false;
      const perf = window.MWPPerf;
      const settings = performanceEnabled ? performanceSettings() : undefined;
      pace.completedJump(from, target, breakpoint(), scrollInput || perf?.input || 'unknown', perf?.tier, settings?.profile);
      return true;
    },
    async flush() {
      await flush();
      await Promise.all(inFlight);
    },
    preview(label, el, position) {
      if (!collecting() || !key.test(label) || !(el instanceof Element) || !el.isConnected) return;
      add(breakpoint(), 'preview', label);
      const coords = Number.isFinite(position?.x) && Number.isFinite(position?.y)
        ? [position.x, position.y] : markCentre(el);
      point('hover', el, ...coords);
    },
    beginEstimate,
    estimateBlocked(step) {
      if (step && step === run?.step) trackStep('estimate-invalid', step);
    },
    estimateEnquiry(outcome, attemptVersion) {
      if (!collecting() || !run || !['attempt', 'invalid', 'failed', 'sent'].includes(outcome)) return;
      if ((outcome === 'failed' || outcome === 'sent') && attemptVersion !== collectionVersion) return;
      trackStep('estimate-' + outcome, 'enquiry');
      return collectionVersion;
    },
    estimateTransition(from, to, direction) {
      if (!key.test(from) || !key.test(to) || from === to ||
          (direction !== 'forward' && direction !== 'back')) return;
      // An engine can keep running while consent changes. Count from the next observed step.
      if (!run) beginEstimate(from);
      if (run.step !== from) return;
      run.step = to;
      if (direction === 'forward') trackStep('advance', from);
      trackStep('reach', to);
    },
    open: openOverlay
  });
  if (script.dataset.mapsScroll === 'on' || script.dataset.mapsFeedback === 'on' || script.dataset.mapsPacingSample !== undefined) {
    const enableReports = () => {
      const maps = window.MWPMaps;
      if (script.dataset.mapsScroll === 'on') maps.enableScrollReport();
      if (script.dataset.mapsFeedback === 'on') maps.enableFeedback();
      if (script.dataset.mapsPacingSample !== undefined) {
        maps.enablePacing((triggers, y, viewport) => window.MWPScrollPace.readTagged(
          document.querySelectorAll('[data-heatmap-beat]'), triggers, y, viewport),
        Number(script.dataset.mapsPacingSample));
      }
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', enableReports, { once: true });
    else enableReports();
  }
  sample();
  if (overlayParam) window.MWPMaps.open();

  function makeOverlay(onClose) {
    const host = document.createElement('div');
    host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none;';
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>
        :host {color-scheme:dark}
        * {box-sizing:border-box}
        aside {pointer-events:auto;position:absolute;top:12px;right:12px;width:min(438px,calc(100% - 24px));max-height:calc(100% - 24px);overflow:auto;
          color:#fff;background:#171b21;border:1px solid #46515c;border-radius:12px;box-shadow:0 8px 32px #0008;font:14px/1.4 system-ui,sans-serif;padding:15px}
        header,.views,.filters,.login,.session {display:flex;gap:8px;align-items:center}
        header,.session {justify-content:space-between}
        .report-actions {display:flex;flex-wrap:wrap;gap:8px}
        h2,h3,p {margin:0} h2 {font-size:18px} h3 {font-size:14px;margin-top:12px}
        .views,.login,.filters,.session {margin-top:10px;flex-wrap:wrap}
        .pin-login {display:grid;gap:8px;margin-top:10px}
        .keypad {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
        .keypad button {min-height:44px}
        .pin-actions {display:flex;flex-wrap:wrap;gap:8px}
        label {display:grid;gap:3px;min-width:0;font-size:12px;color:#d4dce4}
        .compare-toggle {display:flex;align-items:center;gap:6px;min-height:34px}
        .compare-toggle input[type=checkbox] {width:auto;min-height:auto;margin:0}
        .login label {flex:1}
        input,select,button {font:inherit;color:#fff;background:#222a32;border:1px solid #657280;border-radius:5px;min-height:34px;padding:5px 8px;min-width:0}
        input {width:100%} input[type=date] {width:129px;max-width:100%}
        button {cursor:pointer} button[aria-pressed=true] {background:#bcecf4;color:#14262b;border-color:#bcecf4;font-weight:650}
        :focus-visible {outline:2px solid #aaf4ff;outline-offset:2px}
        p {margin-top:8px;color:#d4dce4}
        .legend {display:flex;align-items:center;gap:8px;font-size:12px;margin-top:8px}
        .swatch {width:72px;height:8px;background:linear-gradient(90deg,#05c9f5,#ffe35a,#ff573d);border-radius:5px}
        .mark,.tag {position:absolute;left:0;top:0;pointer-events:none}
        .mark {display:grid;outline:1px dashed #fff9;outline-offset:-1px;overflow:hidden;grid-template-columns:repeat(16,1fr);grid-template-rows:repeat(12,1fr)}
        .cell {min-width:0;min-height:0}
        .tag {color:#fff;background:#14191f;border:1px solid #d5e6eb;border-radius:5px;padding:2px 5px;font:600 11px/1.35 system-ui,sans-serif;white-space:nowrap}
        table {width:100%;border-collapse:collapse;margin-top:3px}
        th,td {text-align:left;border-bottom:1px solid #3a4652;padding:4px 3px;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
        th:nth-child(n+2),td:nth-child(n+2) {text-align:right}
        [hidden] {display:none!important}
      </style>
      <div class="maps" aria-hidden="true"></div>
      <aside aria-label="Interaction maps">
        <header><h2>Interaction maps</h2><button type="button" class="close" aria-label="Close interaction maps">Close</button></header>
        <form class="login"><label>Read passcode<input type="password" required autocomplete="off"></label><button>Unlock</button><button type="button" class="use-pin" hidden>Use PIN</button></form>
        <form class="pin-login" hidden>
          <label><span class="pin-label">Six-digit PIN</span><input class="pin-input" type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required autocomplete="off"></label>
          <div class="keypad" role="group" aria-label="PIN keypad">
            ${Array.from({ length: 9 }, (_, i) => '<button type="button" data-key="' + (i + 1) + '">' + (i + 1) + '</button>').join('')}
            <button type="button" data-key="clear">Clear</button><button type="button" data-key="0">0</button>
            <button type="button" data-key="back" aria-label="Delete last digit">⌫</button>
          </div>
          <div class="pin-actions"><button class="pin-submit">Unlock</button><button type="button" class="pin-cancel">Use passcode</button></div>
        </form>
        <div class="report" hidden>
          <div class="views" role="group" aria-label="Map view">
            <button data-view="click" aria-pressed="true">Clicks</button><button data-view="move" aria-pressed="false">Movement</button><button data-view="hover" aria-pressed="false">Hover</button>
          </div>
          <div class="filters">
            <label>From (UTC)<input aria-label="From date" class="from" type="date" required></label>
            <label>To (UTC)<input aria-label="To date" class="to" type="date" required></label>
            <label class="compare-toggle"><input class="compare-enabled" type="checkbox"> Compare with</label>
            <label class="compare-date" hidden>From (UTC)<input aria-label="Comparison from date" class="compare-from" type="date"></label>
            <label class="compare-date" hidden>To (UTC)<input aria-label="Comparison to date" class="compare-to" type="date"></label>
            <label>Breakpoint<select><option value="desktop">Desktop</option><option value="tablet">Tablet</option><option value="mobile-landscape">Mobile landscape</option><option value="mobile">Mobile portrait</option></select></label>
            <label class="state-filter" hidden>Component state<select class="state-select"></select></label>
          </div>
          <div class="session"><span class="sample"></span><div class="report-actions">
            <button type="button" class="refresh">Refresh</button><button type="button" class="lock">Lock</button>
            <button type="button" class="pair" hidden>Set up PIN</button>
          </div></div>
          <div class="legend" hidden><span class="scale-min"></span><span class="swatch" aria-hidden="true"></span><span class="scale-max"></span></div>
          <div class="state-counts" hidden>
            <h3>Clicks in this state</h3>
            <table><thead><tr><th scope="col">Control</th><th scope="col">Clicks</th></tr></thead><tbody class="state-rows"></tbody></table>
          </div>
          <div class="friction" hidden>
            <h3>Interaction friction</h3>
            <table><thead><tr><th scope="col">Control</th><th scope="col">Repeat bursts</th><th scope="col">No response</th></tr></thead><tbody class="friction-rows"></tbody></table>
          </div>
          <div class="scroll-report" hidden>
            <h3>Scroll depth</h3>
            <table><thead><tr><th scope="col">Page depth</th><th scope="col">Page loads that reached it</th></tr></thead><tbody class="depth-rows"></tbody></table>
            <div class="sections" hidden>
              <h3>Section reach</h3>
              <table><thead><tr><th scope="col">Section</th><th scope="col">Saw section</th><th scope="col">Clicked after seeing</th></tr></thead><tbody class="section-rows"></tbody></table>
            </div>
          </div>
          <div class="performance-report" hidden><h3>Performance settings</h3>
            <p>Page loads that used each setting. A load can appear in more than one row if settings changed. Caps are configured limits, not measured frame rates. Full/Lite describes the selected mode, not a successful stylesheet load.</p>
            <table><thead><tr><th scope="col">Settings</th><th scope="col">Page loads</th></tr></thead><tbody class="performance-rows"></tbody></table>
          </div>
          <div class="colour-scheme-report" hidden>
            <h3>Browser colour preference</h3>
            <p class="colour-scheme-note"></p>
            <table class="colour-scheme-table"><thead><tr><th scope="col">Preference</th><th scope="col">Page loads</th></tr></thead><tbody class="colour-scheme-rows"></tbody></table>
          </div>
          <div class="pacing" hidden><h3>Scroll pacing</h3><div class="pacing-rows"></div></div>
          <section class="comparison" hidden aria-label="Date range comparison">
            <h3>Date range comparison</h3>
            <p class="compare-note"></p>
            <div class="compare-rates"><table><thead><tr><th scope="col">Measure</th><th scope="col">Selected dates</th><th scope="col">Compared dates</th><th scope="col">Compared minus selected</th></tr></thead><tbody class="compare-rate-rows"></tbody></table></div>
            <h4>Scroll pacing buckets</h4>
            <p>Counts stay in their recorded buckets. Navigation jumps are separate from manual pacing; no exact percentiles are inferred.</p>
            <table><thead><tr><th scope="col">Beat and measure</th><th scope="col">Selected dates</th><th scope="col">Compared dates</th></tr></thead><tbody class="compare-pace-rows"></tbody></table>
            <h4>Performance settings</h4>
            <p>Settings counts can overlap when a page load changed settings. They are not unique visitors.</p>
            <table><thead><tr><th scope="col">Setting group</th><th scope="col">Selected dates</th><th scope="col">Compared dates</th></tr></thead><tbody class="compare-settings-rows"></tbody></table>
            <button type="button" class="export-json">Download report data</button>
          </section>
          <div class="feedback-report" hidden>
            <h3>Page feedback</h3>
            <table><thead><tr><th scope="col">Question</th><th scope="col">Response</th><th scope="col">Count</th></tr></thead><tbody class="feedback-rows"></tbody></table>
          </div>
          <div class="funnel" hidden>
            <h3>Estimate runs</h3>
            <p class="estimate-starts" hidden></p>
            <table><thead><tr><th scope="col">Step</th><th scope="col">Reached</th><th scope="col">Advanced</th></tr></thead><tbody></tbody></table>
            <p class="estimate-extra" hidden></p>
          </div>
        </div>
        <p class="status" role="status">Collection paused in this tab.</p>
      </aside>`;
    document.documentElement.append(host);
    const get = selector => shadow.querySelector(selector);
    const login = get('.login');
    const password = get('input[type=password]');
    const pinLogin = get('.pin-login');
    const pinInput = get('.pin-input');
    const pinSubmit = get('.pin-submit');
    const pairButton = get('.pair');
    const storageKey = 'mwp-maps-reader:' + site;
    let device = '';
    let canStoreDevice = false;
    try {
      device = localStorage.getItem(storageKey) || '';
      canStoreDevice = true;
    } catch {}
    const filters = get('.report');
    const from = get('.from');
    const to = get('.to');
    const compareEnabled = get('.compare-enabled');
    const compareFrom = get('.compare-from');
    const compareTo = get('.compare-to');
    const bp = get('select');
    const stateSelect = get('.state-select');
    const status = get('.status');
    const maps = get('.maps');
    const legend = get('.legend');
    const previousFocus = document.activeElement;
    let token = '';
    let viaPin = false;
    let pinNeedsReset = false;
    let pinMode;
    let firstPin = '';
    let pendingPin;
    let rows = [];
    let compareData;
    let reportQuery;
    let reportMessage = '';
    let view = 'click';
    let busy;
    let frame = 0;
    let closed = false;
    let lastLayout = breakpoint();
    const stateChanges = typeof MutationObserver === 'function' ? new MutationObserver(() => {
      if (stateSelect.value && token && !filters.hidden) render();
    }) : null;
    stateChanges?.observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['data-heatmap-state'] });
    const marks = [];
    const iso = time => new Date(time).toISOString().slice(0, 10);
    const formatCount = value => typeof value === 'number' && Math.abs(value) >= 1000
      ? value.toLocaleString('en-GB') : value;
    const today = Date.now();
    from.value = iso(today - 6 * 86400000);
    to.value = iso(today);
    compareFrom.value = iso(today - 13 * 86400000);
    compareTo.value = iso(today - 7 * 86400000);
    bp.value = breakpoint();

    function clearMarks() {
      cancelAnimationFrame(frame);
      frame = 0;
      for (const { node } of marks) node.remove();
      marks.length = 0;
      legend.hidden = true;
    }

    function invalidatePositions() {
      if (!marks.length || frame || closed) return;
      frame = requestAnimationFrame(paintPositions);
    }

    function paintPositions() {
      frame = 0;
      for (const { el, node, zone } of marks) {
        const rect = el.getBoundingClientRect();
        const visible = el.isConnected && rect.width && rect.height &&
          rect.bottom > 0 && rect.top < innerHeight && rect.right > 0 && rect.left < innerWidth;
        node.hidden = !visible;
        if (!visible) continue;
        const left = zone ? rect.left : Math.max(2, Math.min(innerWidth - node.offsetWidth - 2, rect.right - node.offsetWidth));
        const top = zone ? rect.top : Math.max(2, rect.top - 16);
        node.style.transform = 'translate(' + left + 'px,' + top + 'px)';
        if (zone) {
          node.style.width = rect.width + 'px';
          node.style.height = rect.height + 'px';
        }
      }
    }

    function render() {
      clearMarks();
      if (!reportQuery) {
        status.textContent = reportMessage;
        return;
      }
      const sampleSize = rows.find(row => row.kind === 'sample')?.count || 0;
      get('.sample').textContent = sampleSize.toLocaleString() + (sampleSize === 1 ? ' measured page load' : ' measured page loads');
      const steps = new Map();
      const names = new Map();
      const zones = new Map();
      const depths = new Map();
      const sections = new Map();
      const estimateOutcomes = new Map();
      const friction = new Map();
      const feedback = new Map();
      const states = new Set(rows.filter(row => row.kind === 'state-click').map(row => row.label.split('--', 1)[0]));
      const state = view === 'click' && states.has(stateSelect.value) ? stateSelect.value : '';
      get('.state-filter').hidden = view !== 'click' || states.size === 0;
      stateSelect.replaceChildren();
      for (const value of ['', ...states]) {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = value ? value.replace(/[-_]/g, ' ') : 'All states';
        stateSelect.append(option);
      }
      stateSelect.value = state;
      let depthSample = 0;
      let largest = 0;
      for (let { kind, label, cell, count } of rows) {
        if (kind === 'state-click') {
          if (!state || !label.startsWith(state + '--')) continue;
          kind = 'click';
          label = label.slice(state.length + 2);
        } else if (state && kind === 'click') continue;
        if (kind === 'depth-sample') depthSample = count;
        else if (kind === 'depth') depths.set(cell, count);
        else if (kind.startsWith('section-')) {
          if (!sections.has(label)) sections.set(label, {});
          sections.get(label)[kind] = count;
        } else if (kind === 'feedback-shown' || kind === 'feedback-answer') {
          const separator = label.indexOf('--');
          const question = kind === 'feedback-shown' ? label : label.slice(0, separator);
          const response = kind === 'feedback-shown' ? 'Shown' : label.slice(separator + 2).replace(/[-_]/g, ' ');
          if (!feedback.has(question)) feedback.set(question, []);
          feedback.get(question).push([response, count]);
        } else if (kind === 'repeat-click' || kind === 'no-response') {
          if (!friction.has(label)) friction.set(label, {});
          friction.get(label)[kind] = count;
        } else if (kind.startsWith('estimate-')) {
          if (!estimateOutcomes.has(label)) estimateOutcomes.set(label, {});
          estimateOutcomes.get(label)[kind] = count;
        } else if (kind === 'reach' || kind === 'advance') {
          if (!steps.has(label)) steps.set(label, { reach: 0, advance: 0 });
          steps.get(label)[kind] = count;
        } else if (kind === view && cell >= 0) {
          if (!zones.has(label)) zones.set(label, new Map());
          zones.get(label).set(cell, count);
          largest = Math.max(largest, count);
        } else if (cell === -1 && ((view === 'click' && kind === 'click') ||
          (view === 'hover' && (kind === 'dwell' || kind === 'preview')))) {
          if (!names.has(label)) names.set(label, {});
          names.get(label)[kind] = count;
        }
      }
      get('.feedback-report').hidden = !feedback.size;
      const feedbackRows = get('.feedback-rows');
      feedbackRows.replaceChildren();
      for (const [label, counts] of feedback) {
        for (const [response, count] of [...counts].sort(([a], [b]) => Number(b === 'Shown') - Number(a === 'Shown'))) {
          const tr = feedbackRows.insertRow();
          for (const value of [label.replace(/[-_]/g, ' '), response, formatCount(count)]) tr.insertCell().textContent = value;
        }
      }
      get('.friction').hidden = !friction.size;
      const frictionRows = get('.friction-rows');
      frictionRows.replaceChildren();
      for (const [label, counts] of friction) {
        const tr = frictionRows.insertRow();
        for (const value of [label.replace(/[-_]/g, ' '), formatCount(counts['repeat-click'] || 0), formatCount(counts['no-response'] || 0)]) {
          tr.insertCell().textContent = value;
        }
      }
      get('.scroll-report').hidden = !depthSample && !sections.size;
      get('.sections').hidden = !sections.size;
      const depthRows = get('.depth-rows');
      const sectionRows = get('.section-rows');
      depthRows.replaceChildren();
      sectionRows.replaceChildren();
      const rate = (count, sample) => sample ? count + ' / ' + sample + ' (' + Math.round(count / sample * 100) + '%)' : '—';
      const colourSchemes = new Map(rows.filter(row => row.kind === 'colour-scheme').map(row => [row.label, row.count]));
      const dark = colourSchemes.get('dark') || 0;
      const light = colourSchemes.get('light') || 0;
      const schemeSample = dark + light;
      get('.colour-scheme-report').hidden = !colourSchemeEnabled && !schemeSample;
      get('.colour-scheme-note').textContent = schemeSample
        ? 'Share of page loads with a recorded browser colour preference.'
        : 'No browser colour preference recorded for these dates and layout.';
      get('.colour-scheme-table').hidden = !schemeSample;
      const schemeRows = get('.colour-scheme-rows');
      schemeRows.replaceChildren();
      if (schemeSample) {
        for (const [preference, count] of [['Dark', dark], ['Light', light]]) {
          const row = schemeRows.insertRow();
          row.insertCell().textContent = preference;
          row.insertCell().textContent = rate(count, schemeSample);
        }
      }
      for (const depth of depthBands) {
        const tr = depthRows.insertRow();
        tr.insertCell().textContent = depth + '%';
        tr.insertCell().textContent = rate(depths.get(depth) || 0, depthSample);
      }
      for (const [label, section] of sections) {
        const seen = section['section-seen'] || 0;
        const tr = sectionRows.insertRow();
        tr.insertCell().textContent = label === 'folio' ? 'Work' : label.replace(/[-_]/g, ' ');
        tr.insertCell().textContent = rate(seen, section['section-sample']);
        tr.insertCell().textContent = rate(section['section-engaged'] || 0, seen);
      }
      const funnel = get('.funnel');
      funnel.hidden = steps.size === 0 && estimateOutcomes.size === 0;
      const tbody = get('.funnel tbody');
      tbody.replaceChildren();
      const order = (script.dataset.estimateSteps || '').split(',');
      const starts = steps.get(order[0])?.reach;
      const startSummary = get('.estimate-starts');
      startSummary.hidden = starts === undefined;
      startSummary.textContent = starts === undefined ? '' : 'First step opened in ' + starts + (starts === 1 ? ' run.' : ' runs.');
      const finalStep = document.querySelector('[data-heatmap-final-step]')?.getAttribute('data-heatmap-final-step');
      const rank = name => order.includes(name) ? order.indexOf(name) : order.length;
      for (const [label, data] of [...steps].sort(([a], [b]) => rank(a) - rank(b))) {
        const terminal = label === finalStep || label === 'result';
        const advanced = terminal ? (data.advance || 'Final step') : rate(data.advance, data.reach);
        const tr = tbody.insertRow();
        for (const value of [label.replace(/[-_]/g, ' '), formatCount(data.reach), formatCount(advanced)]) tr.insertCell().textContent = value;
      }
      const extra = get('.estimate-extra');
      extra.hidden = estimateOutcomes.size === 0;
      const enquiry = estimateOutcomes.get('enquiry') || {};
      const outcomeLabels = { attempt: 'attempted', sent: 'confirmed', invalid: 'blocked by validation', failed: 'failed' };
      const outcomes = Object.entries(outcomeLabels).flatMap(([kind, label]) => {
        const count = enquiry['estimate-' + kind];
        return count ? [formatCount(count) + ' ' + label] : [];
      });
      const blocked = [...estimateOutcomes].filter(([label, data]) => label !== 'enquiry' && data['estimate-invalid'])
        .map(([label, data]) => label.replace(/[-_]/g, ' ') + ' ' + data['estimate-invalid']);
      extra.textContent = [outcomes.length && 'Enquiry runs: ' + outcomes.join(', ') + '.',
        blocked.length && 'Blocked Next by step: ' + blocked.join(', ') + '.'].filter(Boolean).join(' ');
      const profiles = window.MWPScrollPace?.summarizePerformance(rows) || [];
      get('.performance-report').hidden = profiles.length === 0;
      const profileRows = get('.performance-rows');
      profileRows.replaceChildren();
      for (const profile of profiles) {
        const row = profileRows.insertRow();
        row.insertCell().textContent = profile.settings;
        row.insertCell().textContent = formatCount(profile.count);
      }
      const pacing = window.MWPScrollPace?.summarize(rows) || [];
      get('.pacing').hidden = pacing.length === 0;
      const pacingRows = get('.pacing-rows');
      pacingRows.replaceChildren();
      for (const beat of pacing.sort((a, b) => b.spread - a.spread || a.label.localeCompare(b.label))) {
        const jumpOnly = beat.jumps && !beat.completed && !beat.interrupted;
        const details = document.createElement(jumpOnly ? 'div' : 'details');
        const heading = document.createElement(jumpOnly ? 'p' : 'summary');
        const label = beat.label.replace(/[-_]/g, ' ');
        const passes = beat.completed + (beat.completed === 1 ? ' pass' : ' passes');
        const jumpLoads = beat.jumps + (beat.jumps === 1 ? ' page load' : ' page loads');
        const total = jumpOnly ? jumpLoads : passes;
        heading.textContent = label + ' · ' + beat.group + ' · ' + total +
          (beat.spread ? ' · entry spread ≥' + beat.spread + ' screens/s' : '');
        details.append(heading);
        for (const line of [
          beat.completed && 'Entry speed (screens/s), p10 / p50 / p90 / p95: ' + beat.entry.join(' / ') + ' (' + beat.speedSamples + ' measured)',
          beat.px !== '—' && 'Median entry: ' + beat.px + ' px/s.',
          beat.group.includes('catch') && 'Median before catch: ' + (beat.precatchSamples
            ? beat.precatch + ' screens/s (' + beat.precatchSamples + ' measured of ' + beat.returnsDenominator + ' observed passes).'
            : 'unavailable (0 measured of ' + beat.returnsDenominator + ' observed passes).'),
          beat.completed && 'Median exposure: ' + beat.dwell + ' ms. Median distance: ' + beat.distance + ' screens.',
          beat.completed && 'Short exposures: ' + rate(beat.shortCount, beat.completed) + '.',
          beat.returnsDenominator && 'Completed passes: ' + beat.completed + '. Interrupted passes: ' + beat.interrupted + '. Returns: ' + beat.returns + ' of ' + beat.returnsDenominator + ' observed passes (' + Math.round(beat.returns / beat.returnsDenominator * 100) + '%).',
          beat.jumps && !jumpOnly && 'Navigation jumps: ' + jumpLoads + '.'
        ].filter(Boolean)) {
          const detail = document.createElement('p');
          detail.textContent = line;
          details.append(detail);
        }
        if (beat.short.length) {
          const table = document.createElement('table');
          const headers = table.createTHead().insertRow();
          for (const text of ['Entry speed (screens/s)', 'Short exposures']) {
            const th = document.createElement('th');
            th.scope = 'col';
            th.textContent = text;
            headers.append(th);
          }
          const body = table.createTBody();
          for (const { band, short, count } of beat.short) {
            const row = body.insertRow();
            row.insertCell().textContent = band;
            row.insertCell().textContent = rate(short, count);
          }
          details.append(table);
        }
        pacingRows.append(details);
      }
      renderComparison();
      get('.state-counts').hidden = !state || !names.size;
      const stateRows = get('.state-rows');
      stateRows.replaceChildren();
      if (state) {
        for (const [label, counts] of names) {
          const tr = stateRows.insertRow();
          tr.insertCell().textContent = label.replace(/[-_]/g, ' ');
          tr.insertCell().textContent = formatCount(counts.click);
        }
      }
      if (bp.value !== breakpoint()) {
        status.textContent = reportMessage || 'Resize the page to the selected breakpoint to align the maps.';
        return;
      }
      if (state && !document.querySelector('[data-heatmap-state="' + state + '"]')) {
        status.textContent = reportMessage || 'Open the matching component state to align the map.';
        return;
      }
      status.textContent = reportMessage || (sampleSize ? 'Collection paused in this tab.' : 'No measured page loads in this range.');
      const max = view === 'move' ? sampleSize : largest;
      if (max && largest) {
        legend.hidden = false;
        get('.scale-min').textContent = '0';
        get('.scale-max').textContent = view === 'move' ? max + ' loads (100%)' : max + ' per cell';
      }
      for (const el of document.querySelectorAll(zoneSelector)) {
        const cells = zones.get(el.getAttribute('data-heatmap-zone'));
        if (!cells?.size) continue;
        const node = document.createElement('div');
        node.className = 'mark';
        for (const [cell, count] of cells) {
          const tile = document.createElement('i');
          const intensity = Math.min(1, count / max);
          tile.className = 'cell';
          tile.style.gridColumn = cell % width + 1;
          tile.style.gridRow = Math.floor(cell / width) + 1;
          tile.style.background = 'hsl(' + Math.round(190 - 178 * intensity) + ' 100% 56% / ' + (0.22 + intensity * 0.56) + ')';
          node.append(tile);
        }
        maps.append(node);
        marks.push({ el, node, zone: true });
      }
      for (const el of document.querySelectorAll(trackSelector)) {
        if (!names.has(named(el))) continue;
        const counts = names.get(named(el));
        const node = document.createElement('span');
        node.className = 'tag';
        node.textContent = Object.entries(counts).map(([kind, count]) => formatCount(count) + ' ' +
          (kind === 'dwell' ? 'dwell' : kind) + (count === 1 ? '' : 's')).join(' · ');
        maps.append(node);
        marks.push({ el, node, zone: false });
      }
      invalidatePositions();
    }

    function renderComparison() {
      const section = get('.comparison');
      section.hidden = !compareEnabled.checked || !compareData;
      if (section.hidden) return;
      const note = get('.compare-note');
      const rates = get('.compare-rate-rows');
      const paceRows = get('.compare-pace-rows');
      const settingRows = get('.compare-settings-rows');
      rates.replaceChildren(); paceRows.replaceChildren(); settingRows.replaceChildren();
      const versions = compareData.beatVersions;
      const rangeText = ({ from, to }) => from === to ? from : from + ' to ' + to;
      const [selected, compared] = compareData.ranges;
      note.textContent = 'Selected dates ' + rangeText(selected) + '. Compared dates ' + rangeText(compared) + '.';
      if (versions.unmatched.length) note.textContent += ' The download includes the period totals for unmatched pacing beats.';
      for (const metric of compareData.metrics) {
        const tr = rates.insertRow();
        const values = [metric.name,
          metric.first.count + ' / ' + metric.first.denominator + ' (' + percent(metric.first.rate) + ')',
          metric.second.count + ' / ' + metric.second.denominator + ' (' + percent(metric.second.rate) + ')',
          metric.difference == null ? 'Unavailable' : signed(metric.difference * 100) + ' percentage points'];
        for (const value of values) tr.insertCell().textContent = value;
      }
      for (const row of compareData.pacingComparison) {
        const tr = paceRows.insertRow();
        const values = [row.label.replace(/[-_]/g, ' ') + ' · ' + row.kind + ' · ' + row.settings + ' · bucket ' + row.bucket,
          row.firstCount, row.secondCount];
        for (const value of values) tr.insertCell().textContent = String(value);
      }
      const bySettings = period => {
        const counts = new Map();
        for (const entry of period.performanceSettings) counts.set(entry.group, (counts.get(entry.group) || 0) + entry.count);
        return counts;
      };
      const settingsA = bySettings(compareData.periods[0]), settingsB = bySettings(compareData.periods[1]);
      for (const group of [...new Set([...settingsA.keys(), ...settingsB.keys()])].sort((a, b) => a - b)) {
        const tr = settingRows.insertRow();
        const descriptor = compareData.periods.flatMap(period => period.performanceSettings).find(row => row.group === group)?.settings || 'Settings group ' + group;
        for (const value of [descriptor, settingsA.get(group) || 0, settingsB.get(group) || 0]) tr.insertCell().textContent = String(value);
      }
      if (!compareData.metrics.length) {
        const tr = rates.insertRow(); tr.insertCell().textContent = 'No comparable rate measures in these periods.';
      }
      if (!compareData.pacingComparison.length) {
        const tr = paceRows.insertRow();
        tr.insertCell().textContent = versions.unmatched.length
          ? 'No matching pacing beats to compare.'
          : 'No pacing was recorded in either period.';
      }
      if (!settingsA.size && !settingsB.size) {
        const tr = settingRows.insertRow(); tr.insertCell().textContent = 'No performance settings were recorded in these periods.';
      }
    }
    const percent = value => value == null ? 'Unavailable' : Math.round(value * 100) + '%';
    const signed = value => (value > 0 ? '+' : '') + value.toFixed(1);

    async function load() {
      const focusReportWhenReady = filters.hidden;
      busy?.abort();
      const request = new AbortController();
      busy = request;
      const ranges = [{ from: from.value, to: to.value }];
      if (compareEnabled.checked) ranges.push({ from: compareFrom.value, to: compareTo.value });
      const query = JSON.stringify({ site, page, bp: bp.value, ranges });
      const refreshing = reportQuery === query;
      if (!refreshing) {
        reportQuery = undefined;
        rows = [];
        clearMarks();
        get('.sample').textContent = '';
        get('.funnel').hidden = true;
        get('.scroll-report').hidden = true;
        get('.state-filter').hidden = true;
        get('.state-counts').hidden = true;
        get('.friction').hidden = true;
        get('.pacing').hidden = true;
        get('.performance-report').hidden = true;
        get('.feedback-report').hidden = true;
        get('.comparison').hidden = true;
      }
      reportMessage = refreshing ? 'Refreshing report…' : 'Loading report…';
      status.textContent = reportMessage;
      try {
        const reports = await Promise.all(ranges.map(async range => {
          const params = new URLSearchParams({ site, page, bp: bp.value, ...range });
          return fetch(endpoint + '/v1/report?' + params, {
            headers: { Authorization: 'Bearer ' + token }, credentials: 'omit', cache: 'no-store',
            referrerPolicy: 'no-referrer', signal: request.signal
          });
        }));
        if (busy !== request || closed) return;
        if (reports.some(response => response.status === 401)) {
          lock(viaPin ? 'PIN session expired. Unlock again.' : 'Passcode rejected.', viaPin);
          return;
        }
        if (reports.some(response => !response.ok)) {
          const badRange = reports.some(response => response.status === 400);
          throw new Error(badRange ? 'Choose two valid date ranges of up to 93 days each.' : 'Report unavailable.');
        }
        const report = await reports[0].json();
        const compared = reports.length > 1 ? await reports[1].json() : undefined;
        if (busy !== request || closed) return;
        reportQuery = query;
        reportMessage = '';
        rows = report.rows;
        compareData = compared ? window.MWPReportCompare?.compare(report.rows, compared.rows, {
          generatedAt: new Date().toISOString(), filters: { site, page, breakpoint: bp.value }, ranges
        }) : undefined;
        if (compareEnabled.checked && !compareData) throw new Error('Comparison is unavailable in this report build.');
        filters.hidden = false;
        login.hidden = true;
        pinLogin.hidden = true;
        pairButton.hidden = !report.pinPairing || !canStoreDevice;
        pairButton.textContent = device ? 'Change PIN' : 'Set up PIN';
        render();
        if (focusReportWhenReady) get('.views button[data-view="click"]').focus({ preventScroll: true });
      } catch (error) {
        if (busy !== request || closed) return;
        reportMessage = error.name === 'TypeError' ? 'Could not reach the reports server.' : error.message;
        if (refreshing) reportMessage += ' Showing the last report.';
        status.textContent = reportMessage;
      }
    }

    function clearPin() {
      pendingPin?.abort();
      pendingPin = undefined;
      firstPin = '';
      pinInput.value = '';
      pinSubmit.disabled = false;
    }

    function showPasscode() {
      clearPin();
      pinLogin.hidden = true;
      login.hidden = false;
      get('.use-pin').hidden = !device || pinNeedsReset;
      password.focus();
    }

    function showPin(mode) {
      clearPin();
      busy?.abort();
      busy = undefined;
      pinMode = mode;
      password.value = '';
      login.hidden = true;
      filters.hidden = true;
      pinLogin.hidden = false;
      const pairing = mode === 'pair';
      get('.pin-label').textContent = pairing ? 'Choose a six-digit PIN' : 'Six-digit PIN';
      pinSubmit.textContent = pairing ? 'Continue' : 'Unlock';
      get('.pin-cancel').textContent = pairing ? 'Cancel' : 'Use passcode';
      status.textContent = pairing ? 'This PIN unlocks reports on this browser.' : 'Collection paused in this tab.';
      pinInput.focus({ preventScroll: true });
    }

    function restoreReport(message) {
      clearPin();
      pinLogin.hidden = true;
      filters.hidden = false;
      pairButton.textContent = device ? 'Change PIN' : 'Set up PIN';
      reportMessage = message;
      if (reportQuery) render();
      else void load();
      pairButton.focus();
    }

    async function submitPin(event) {
      event.preventDefault();
      if (pendingPin || pinInput.value.length !== 6 || !/^\d{6}$/.test(pinInput.value)) return;
      const pin = pinInput.value;
      pinInput.value = '';
      const pairing = pinMode === 'pair';
      if (pairing && !firstPin) {
        firstPin = pin;
        get('.pin-label').textContent = 'Confirm your PIN';
        pinSubmit.textContent = 'Save PIN';
        pinInput.focus({ preventScroll: true });
        return;
      }
      if (pairing && pin !== firstPin) {
        showPin('pair');
        status.textContent = 'The PINs didn’t match. Try again.';
        return;
      }

      const request = new AbortController();
      pendingPin = request;
      pinSubmit.disabled = true;
      status.textContent = pairing ? 'Saving PIN…' : 'Unlocking…';
      try {
        if (pairing) {
          try { localStorage.setItem(storageKey, device); }
          catch { throw new Error('This browser could not save a pairing.'); }
        }
        const headers = { 'Content-Type': 'application/json' };
        if (pairing) headers.Authorization = 'Bearer ' + token;
        const response = await fetch(endpoint + (pairing ? '/v1/pin-pair' : '/v1/pin-unlock'), {
          method: 'POST', headers, body: JSON.stringify({ site, device, pin }), signal: request.signal,
          credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer'
        });
        const data = await response.json();
        if (pendingPin !== request || closed) return;
        if (!response.ok) {
          if (pairing ? response.status === 401 : response.status === 429) {
            if (!pairing) pinNeedsReset = true;
            lock(data.error, false);
            return;
          }
          throw new Error(data.error || 'PIN unavailable.');
        }
        if (pairing) {
          try { localStorage.setItem(storageKey, data.device); }
          catch { throw new Error('This browser could not save the pairing.'); }
          device = data.device;
          pinNeedsReset = false;
          restoreReport('PIN set for this browser.');
        } else {
          token = data.token;
          viaPin = true;
          await load();
        }
      } catch (error) {
        if (pendingPin !== request || closed) return;
        if (pairing) showPin('pair');
        status.textContent = error.name === 'TypeError' ? 'Could not reach the reports server.' : error.message;
      } finally {
        if (pendingPin === request) {
          pendingPin = undefined;
          pinSubmit.disabled = false;
        }
      }
    }

    function lock(message = 'Collection paused in this tab.', usePin = Boolean(device) && !pinNeedsReset) {
      token = '';
      viaPin = false;
      busy?.abort();
      busy = undefined;
      rows = [];
      reportQuery = undefined;
      reportMessage = '';
      clearMarks();
      filters.hidden = true;
      if (usePin) showPin('unlock');
      else showPasscode();
      status.textContent = message;
    }

    function close() {
      closed = true;
      busy?.abort();
      clearPin();
      clearMarks();
      stateChanges?.disconnect();
      window.removeEventListener('resize', resized);
      window.removeEventListener('scroll', invalidatePositions);
      shadow.removeEventListener('keydown', escape);
      host.remove();
      if (previousFocus instanceof HTMLElement) previousFocus.focus();
      onClose();
    }

    function resized() {
      invalidatePositions();
      const layout = breakpoint();
      if (layout === lastLayout) return;
      lastLayout = layout;
      if (token && !filters.hidden && (rows.length || marks.length)) render();
    }

    function escape(event) {
      if (event.key === 'Escape') close();
    }

    login.addEventListener('submit', event => {
      event.preventDefault();
      token = password.value;
      viaPin = false;
      password.value = '';
      void load();
    });
    pinLogin.addEventListener('submit', submitPin);
    get('.keypad').addEventListener('click', event => {
      const pressed = event.target.closest('[data-key]')?.dataset.key;
      if (!pressed || pendingPin) return;
      if (pressed === 'clear') pinInput.value = '';
      else if (pressed === 'back') pinInput.value = pinInput.value.slice(0, -1);
      else if (pinInput.value.length < 6) pinInput.value += pressed;
    });
    pinInput.addEventListener('input', () => { pinInput.value = pinInput.value.replace(/\D/g, '').slice(0, 6); });
    get('.use-pin').addEventListener('click', () => lock(undefined, true));
    get('.pin-cancel').addEventListener('click', () => {
      if (pinMode === 'pair') restoreReport('');
      else lock(undefined, false);
    });
    pairButton.addEventListener('click', () => {
      clearMarks();
      showPin('pair');
    });
    get('.close').addEventListener('click', close);
    get('.refresh').addEventListener('click', () => { if (token) void load(); });
    get('.lock').addEventListener('click', () => lock());
    for (const control of [from, to, compareFrom, compareTo, bp]) control.addEventListener('change', () => { if (token) void load(); });
    compareEnabled.addEventListener('change', () => {
      for (const control of shadow.querySelectorAll('.compare-date')) control.hidden = !compareEnabled.checked;
      if (token) void load();
    });
    get('.export-json').addEventListener('click', () => {
      if (!compareData) return;
      const blob = new Blob([JSON.stringify(compareData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'heat-map-comparison.json';
      link.click();
      URL.revokeObjectURL(url);
    });
    stateSelect.addEventListener('change', render);
    get('.views').addEventListener('click', event => {
      if (!event.target.dataset.view) return;
      view = event.target.dataset.view;
      for (const button of shadow.querySelectorAll('[data-view]')) button.setAttribute('aria-pressed', String(button.dataset.view === view));
      render();
    });
    window.addEventListener('resize', resized, { passive: true });
    window.addEventListener('scroll', invalidatePositions, { passive: true });
    shadow.addEventListener('keydown', escape);
    if (device) showPin('unlock');
    else password.focus();
    return host;
  }
})();
