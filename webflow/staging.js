(() => {
  'use strict';

  if (location.origin !== 'https://madewithpixels-dev.webflow.io' || !window.MWPMaps) return;
  const maps = window.MWPMaps;

  if (location.pathname === '/') {
    const work = document.querySelector('#portfolio');
    if (work) work.dataset.heatmapExposure = 'folio';
    const menu = document.querySelector('summary.mwp-css-nav_summary[aria-controls]');
    const details = menu?.closest('details');
    const panel = menu && document.getElementById(menu.getAttribute('aria-controls'));
    if (details && panel) {
      menu.dataset.track ||= 'menu-toggle';
      menu.dataset.heatmapRepeat = '';
      menu.dataset.heatmapResponse = 'aria-expanded';
      const state = () => {
        if (details.open) panel.dataset.heatmapState = 'menu-open';
        else delete panel.dataset.heatmapState;
      };
      state();
      new MutationObserver(state).observe(details, { attributes: true, attributeFilter: ['open'] });
      const destinations = new Map([['/', 'home'], ['#about', 'about'], ['#pricing', 'pricing'],
        ['#portfolio', 'work'], ['#testimonials', 'testimonials'], ['#contact', 'contact'], ['/estimate', 'estimate']]);
      for (const link of panel.querySelectorAll('a[href]')) {
        const destination = destinations.get(link.getAttribute('href'));
        if (destination) link.dataset.track ||= 'menu-' + destination;
      }
    }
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
    let boundTriggers;
    const triggerRefresh = () => maps.refreshPacing();
    maps.enablePacing(() => {
      const triggers = window.ScrollTrigger || window.gsap?.plugins?.ScrollTrigger;
      if (triggers !== boundTriggers) {
        boundTriggers?.removeEventListener?.('refresh', triggerRefresh);
        triggers?.addEventListener?.('refresh', triggerRefresh);
        boundTriggers = triggers;
      }
      const viewport = document.documentElement.clientHeight;
      if (!viewport) return [];
      const y = window.scrollY;
      const tagged = Array.from(document.querySelectorAll('[data-heatmap-beat]'));
      const overrides = new Set(tagged.map(element => element.dataset.heatmapBeat));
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

      function exposure(label, selector, pin) {
        if (overrides.has(label)) return;
        const element = document.querySelector(selector);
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
      exposure('intro-text-v1', '#about.intro h3.heading-16', intro);
      exposure('logo-marquee-v1', '#about.intro .brands .logo-mask', intro);

      for (const element of tagged) {
        if (!element.getClientRects().length) continue;
        const id = element.dataset.heatmapTrigger;
        const trigger = id && triggers?.getById?.(id);
        if (id && !trigger) continue;
        const spacer = element.parentElement?.classList.contains('pin-spacer') ? element.parentElement : element;
        const box = trigger ? null : spacer.getBoundingClientRect();
        const offset = element.dataset.heatmapBeatMode === 'viewport' ? viewport : 0;
        const start = trigger ? trigger.start : Math.max(0, y + box.top - offset);
        const end = trigger ? trigger.end : y + box.bottom;
        const value = (key, fallback) => element.dataset[key] === undefined ? fallback : Number(element.dataset[key]);
        add(element.dataset.heatmapBeat, start, end,
          start + (end - start) * value('heatmapVisibleFrom', 0),
          start + (end - start) * value('heatmapVisibleTo', 1), value('heatmapShortMs', 300));
      }
      return beats;
    });
    window.addEventListener('mwp:scroll-motion', event => {
      const { kind, position, durationMs } = event.detail || {};
      maps.paceMotion(kind, position, durationMs);
    });
  }

  if (location.pathname !== '/estimate') return;
  const root = document.querySelector('#mwp-adv');
  const progress = root?.querySelector('[data-mwp="progress"]');
  if (!progress) return;

  const steps = Array.from(root.querySelectorAll('[data-stage]'), element => element.dataset.stage);
  if (!steps.length) return;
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
  form.addEventListener('invalid', event => {
    if (event.isTrusted) maps.estimateEnquiry('invalid');
  }, true);
  form.addEventListener('submit', event => {
    if (!event.isTrusted) return;
    attemptVersion = maps.estimateEnquiry('attempt');
  }, true);
  const results = new MutationObserver(records => {
    if (attemptVersion === undefined || !form.isConnected) return;
    const confirmed = records.some(record => record.target === success) && success.getClientRects().length > 0;
    const failed = records.some(record => record.target === failure) && failure.getClientRects().length > 0;
    if (!confirmed && !failed) return;
    maps.estimateEnquiry(confirmed ? 'sent' : 'failed', attemptVersion);
    attemptVersion = undefined;
  });
  for (const message of [success, failure]) {
    results.observe(message, { attributes: true, attributeFilter: ['style', 'class', 'hidden'] });
  }
})();
