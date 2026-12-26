(() => {
  'use strict';

  const maps = window.MWPMaps;
  if (!maps) return;
  const script = document.currentScript;
  // The asset build serves this adapter at both paths. The live entry waits for the analytics tag.
  const live = script?.src && new URL(script.src, location.href).pathname === '/webflow/live.js';
  if (live) {
    const liveOrigins = ['https://madewithpixels.co.uk', 'https://www.madewithpixels.co.uk'];
    if (!liveOrigins.includes(location.origin) || maps.site !== 'mwp-live' ||
        !['/', '/estimate'].includes(location.pathname) || window.__mwpLiveAdapterInstalled) return;
    window.__mwpLiveAdapterInstalled = true;
  } else {
    if (location.origin !== 'https://madewithpixels-dev.webflow.io' || window.__mwpStagingAdapterInstalled) return;
    window.__mwpStagingAdapterInstalled = true;
  }
  if (['/', '/estimate'].includes(location.pathname)) {
    maps.enablePerformanceReport?.();
    maps.enableColourSchemeReport?.();
  }

  // Hooks may run before this adapter. Drain only the small, allowlisted records
  // captured during this opted-in page load, then listen for any later records.
  const startupQueue = live ? undefined : window.__mwpStartupQueue;
  const replayStartup = record => {
    if (!record || !maps) return;
    if (record.type === 'navigation-jump' && location.pathname === '/') {
      if (!record.buffered || !maps.completeStartupJump?.(record.from, record.position)) {
        maps.paceMotion?.('jump', record.position, 0, { from: record.from });
      }
    } else if (record.type === 'scroll-motion' && location.pathname === '/') {
      if (record.buffered && record.kind === 'catch' && window.scrollY >= record.position - 2) return;
      maps.paceMotion?.(record.kind, record.position, record.durationMs,
        { from: record.from, incomingPxPerSecond: record.incomingPxPerSecond });
    } else if (record.type === 'preview' && location.pathname === '/') {
      const el = Array.from(document.querySelectorAll('[data-track]')).find(item => item.dataset.track === record.label);
      if (el) maps.preview?.(record.label, el, { x: record.x, y: record.y });
    }
  };
  if (!live) window.addEventListener?.('mwp:startup-event', event => replayStartup(event.detail));

  if (['/', '/estimate'].includes(location.pathname)) {
    const menu = document.querySelector('summary.mwp-css-nav_summary[aria-controls]');
    const details = menu?.closest?.('details');
    const panel = menu?.getAttribute ? document.getElementById(menu.getAttribute('aria-controls')) : null;
    if (details && panel) {
      menu.dataset.track ||= 'menu-toggle';
      menu.dataset.trackHover ||= 'off';
      menu.dataset.heatmapRepeat = '';
      menu.dataset.heatmapResponse = 'aria-expanded';
      const state = () => {
        if (details.open) panel.dataset.heatmapState = 'menu-open';
        else delete panel.dataset.heatmapState;
      };
      state();
      new MutationObserver(state).observe(details, { attributes: true, attributeFilter: ['open'] });
      const destinations = new Map([['/', 'home'], ['/estimate', 'estimate'], ['/#about', 'about'],
        ['/#pricing', 'pricing'], ['/#portfolio', 'work'], ['/#testimonials', 'testimonials'], ['/#contact', 'contact']]);
      for (const link of panel.querySelectorAll('a[href]')) {
        const href = link.getAttribute('href');
        const destination = destinations.get(location.pathname === '/' && href?.startsWith('#') ? '/' + href : href);
        if (destination) {
          link.dataset.track ||= 'menu-' + destination;
          link.dataset.trackHover ||= 'off';
        }
      }
    }
  }

  if (location.pathname === '/') {
    const work = document.querySelector('#portfolio');
    if (work) work.dataset.heatmapExposure = 'folio';
    for (const link of document.querySelectorAll('#portfolio .folio-list-link[href]')) {
      const href = new URL(link.href, location.href);
      const slug = /^\/portfolio\/([a-z0-9-]+)\/?$/.exec(href.pathname)?.[1];
      if (href.origin !== location.origin || !slug) continue;
      link.dataset.track ||= 'project-' + slug;
      link.dataset.trackHover = 'explicit';
    }
    maps.enableScrollReport?.();
    if (maps.enablePacing) observeHomePacing();
    return;
  }

  function observeHomePacing() {
    maps.enablePacing((
      triggers = window.ScrollTrigger || window.gsap?.plugins?.ScrollTrigger,
      y = window.scrollY,
      viewport = document.documentElement.clientHeight
    ) => {
      if (!viewport) return [];
      const readTagged = window.MWPScrollPace?.readTagged;
      const tagged = readTagged ? document.querySelectorAll('[data-heatmap-beat]') : [];
      const overrides = new Set(Array.from(tagged, element => element.dataset.heatmapBeat));
      const beats = [];
      const add = (label, start, end, visibleStart, visibleEnd, shortMs = 300) => {
        start = Math.max(0, start);
        visibleStart = Math.max(start, visibleStart);
        if (visibleEnd > visibleStart) beats.push({ label, start, end, visibleStart, visibleEnd, shortMs });
      };

      function track(selector, stickySelector) {
        const section = document.querySelector(selector);
        const stage = section?.querySelector(stickySelector);
        if (!stage?.getClientRects().length) return null;
        const style = getComputedStyle(stage);
        const top = Number.parseFloat(style.top);
        if (style.position !== 'sticky' || !Number.isFinite(top)) return null;
        const outer = section.getBoundingClientRect();
        const inner = stage.getBoundingClientRect();
        const start = outer.top + y - top;
        const pinLength = outer.height - inner.height;
        if (pinLength <= 0) return null;
        return { start, pinLength, stageTop: inner.top, top };
      }

      function exposure(label, element, pin) {
        if (overrides.has(label)) return;
        if (!element?.getClientRects().length) return;
        const box = element.getBoundingClientRect();
        if (box.height <= 0) return;
        const initialTop = pin ? pin.start + pin.top + box.top - pin.stageTop : box.top + y;
        // While the stage is pinned its contents stay at the same viewport position.
        const crosses = edge => {
          const natural = initialTop - edge;
          return pin && natural > pin.start ? natural + pin.pinLength : natural;
        };
        const half = Math.min(viewport, box.height) / 2;
        add(label, crosses(viewport), crosses(-box.height), crosses(viewport - half), crosses(half - box.height));
      }

      if (!overrides.has('folio-exit-v1')) {
        const folio = track('.folio-wall', '.folio-wall_sticky');
        if (folio) {
          const end = folio.start + folio.pinLength;
          const start = Math.max(folio.start, end - viewport);
          add('folio-exit-v1', start, end, start, end);
        }
      }
      const intro = track('#about.intro', '.intro_sticky');
      const introText = document.querySelector('#about.intro .intro_sticky .is-twocol.top > h3') ||
        document.querySelector('#about.intro h3.heading-16');
      exposure('intro-text-v1', introText, intro);
      exposure('logo-marquee-v1', document.querySelector('#about.intro .brands .logo-mask'), intro);

      return readTagged ? beats.concat(readTagged(tagged, triggers, y, viewport)) : beats;
    });
    if (startupQueue?.handlesLegacyMotion) return;
    window.addEventListener('mwp:scroll-motion', event => {
      const { kind, position, durationMs, from, incomingPxPerSecond } = event.detail || {};
      if (live || !window.__mwpStartupQueue?.emit?.('scroll-motion', { kind, position, durationMs, from, incomingPxPerSecond })) {
        maps.paceMotion(kind, position, durationMs, { from, incomingPxPerSecond });
      }
    });
    window.addEventListener('mwp:navigation-jump', event => {
      const { position, from } = event.detail || {};
      if (live || !window.__mwpStartupQueue?.emit?.('navigation-jump', { position, from })) {
        maps.paceMotion('jump', position, 0, { from });
      }
    });
  }

  if (location.pathname !== '/estimate') return;
  const startupTimeout = 10000;
  let startupObserver;
  let startupTimer;
  let estimateRoot;

  function initialiseEstimate() {
    if (estimateRoot?.isConnected) return;
    const root = document.querySelector('#mwp-adv');
    const progress = root?.querySelector('[data-mwp="progress"]');
    const steps = root && Array.from(root.querySelectorAll('[data-stage]'), element => element.dataset.stage);
    if (!root || !progress || !steps?.length) return;
    root.dataset ||= {};
    if (root.dataset.mwpMapsInitialised === 'true') {
      estimateRoot = root;
      startupObserver.disconnect();
      clearTimeout(startupTimer);
      return;
    }
    root.dataset.mwpMapsInitialised = 'true';
    estimateRoot = root;
    startupObserver?.disconnect();
    if (startupTimer) clearTimeout(startupTimer);
    initialiseEstimateRoot(root, progress, steps);
  }

  initialiseEstimate();
  if (!estimateRoot) {
    startupObserver = new MutationObserver(() => initialiseEstimate());
    startupObserver.observe(document.documentElement, { childList: true, subtree: true });
    startupTimer = setTimeout(() => startupObserver.disconnect(), startupTimeout);
  }
  return;

  function initialiseEstimateRoot(root, progress, steps) {

  const result = 'result';
  const last = steps.length;
  const labels = [...steps, result];
  const nextSelector = '[data-mwp="next"], [data-mwp="next-top"], [data-mwp="bar-next"]';
  const progressIndex = value => {
    const index = Number(value) - 1;
    return Number.isInteger(index) && index >= 0 && index < last ? index : -1;
  };
  let reached = -1;

  // The inline layout shows its estimate and contact form on the last question.
  if (root.querySelector('form [data-mwp="book-first"]') &&
      !root.querySelector('[data-mwp="cta-see"], [data-mwp="cta-book"]')) {
    root.dataset.heatmapFinalStep = steps.at(-1);
  }

  for (const [selector, label] of [
    [nextSelector, 'estimate-next'],
    ['[data-mwp="back"], [data-mwp="bar-back"]', 'estimate-back'],
    ['[data-mwp="cta-see"]', 'estimate-result'],
    ['[data-mwp="cta-book"]', 'estimate-book']
  ]) {
    for (const control of root.querySelectorAll(selector)) control.dataset.track ||= label;
  }

  function commit(to) {
    if (to < 0 || to === reached) return;
    if (reached < 0) maps.beginEstimate(steps[to]);
    else maps.estimateTransition(labels[reached], labels[to], to > reached ? 'forward' : 'back');
    root.setAttribute?.('data-heatmap-state', labels[to]);
    reached = to;
  }

  commit(progressIndex(progress.getAttribute('aria-valuenow')));

  // v4.6.1 writes this only from showStage() after the navigation/validation decision.
  // Using old values also captures two synchronous stage changes before the observer runs.
  function commitStages(changes, latest) {
    for (const value of [...changes.slice(1).map(change => change.oldValue), latest]) {
      commit(progressIndex(value));
    }
  }

  const observer = new MutationObserver(changes => commitStages(changes, progress.getAttribute('aria-valuenow')));
  observer.observe(progress, { attributes: true, attributeOldValue: true, attributeFilter: ['aria-valuenow'] });

  // Both routes from the final question complete the assessment. Switching result → booking is the same completion.
  root.addEventListener('mwp:view', (event) => {
    if (event.detail?.view !== 'result' && event.detail?.view !== 'book') return;
    // The result event is synchronous and may arrive before pending stage mutations.
    const pending = observer.takeRecords();
    if (pending.length) commitStages(pending, String(last + 1));
    if (reached === last - 1) commit(last);
  });

  if (maps.estimateBlocked) {
    root.addEventListener('click', event => {
      const control = event.target.closest?.(nextSelector);
      if (!event.isTrusted || !control || control.getAttribute('aria-disabled') !== 'true') return;
      maps.estimateBlocked(steps[progressIndex(progress.getAttribute('aria-valuenow'))]);
    }, true);
  }

  const form = root.querySelector('form [data-mwp="book-first"]')?.closest?.('form');
  const wrapper = form?.closest('.w-form');
  const success = wrapper?.querySelector('.w-form-done');
  const failure = wrapper?.querySelector('.w-form-fail');
  if (!success || !failure || !maps.estimateEnquiry) return;
  let attemptVersion;
  let stopWatchingRequest;
  function finish(outcome) {
    if (attemptVersion === undefined || !form.isConnected) return;
    maps.estimateEnquiry(outcome, attemptVersion);
    attemptVersion = undefined;
    stopWatchingRequest?.();
    stopWatchingRequest = undefined;
    if (outcome === 'sent') void maps.flush?.();
  }
  form.addEventListener('invalid', event => {
    if (event.isTrusted) maps.estimateEnquiry('invalid');
  }, true);
  form.addEventListener('submit', event => {
    if (!event.isTrusted) return;
    stopWatchingRequest?.();
    stopWatchingRequest = undefined;
    attemptVersion = maps.estimateEnquiry('attempt');

    // Webflow redirects on a successful submission before showing its inline confirmation.
    // Associate the request during this trusted submit without reading any form fields.
    const siteId = document.documentElement?.getAttribute('data-wf-site');
    if (attemptVersion === undefined || !window.jQuery || !siteId || !form.getAttribute('data-redirect')) return;
    const ajax = window.jQuery(document);
    const endpoint = 'https://webflow.com/api/v1/form/' + siteId;
    let sentRequest;
    function sending(_, request, settings) {
      if (event.eventPhase && settings.url === endpoint && settings.type === 'POST') sentRequest = request;
    }
    function accepted(_, request, _settings, response) {
      if (sentRequest && request === sentRequest && response?.code === 200) finish('sent');
    }
    ajax.on('ajaxSend', sending).on('ajaxSuccess', accepted);
    stopWatchingRequest = () => ajax.off('ajaxSend', sending).off('ajaxSuccess', accepted);
  }, true);
  const results = new MutationObserver(records => {
    if (attemptVersion === undefined || !form.isConnected) return;
    const confirmed = records.some(record => record.target === success) && success.getClientRects().length > 0;
    const failed = records.some(record => record.target === failure) && failure.getClientRects().length > 0;
    if (!confirmed && !failed) return;
    finish(confirmed ? 'sent' : 'failed');
  });
  for (const message of [success, failure]) {
    results.observe(message, { attributes: true, attributeFilter: ['style', 'class', 'hidden'] });
  }
  }
})();
