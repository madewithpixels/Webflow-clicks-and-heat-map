(() => {
  'use strict';

  if (location.origin !== 'https://madewithpixels-dev.webflow.io' || !window.MWPMaps) return;
  const maps = window.MWPMaps;

  if (location.pathname === '/') {
    for (const link of document.querySelectorAll('#portfolio .folio-list-link[href]')) {
      const href = new URL(link.href, location.href);
      const slug = /^\/portfolio\/([a-z0-9-]+)\/?$/.exec(href.pathname)?.[1];
      if (href.origin !== location.origin || !slug) continue;
      link.dataset.track ||= 'project-' + slug;
      link.dataset.trackHover = 'explicit';
    }
    return;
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
    ['[data-mwp="next"], [data-mwp="next-top"], [data-mwp="bar-next"]', 'estimate-next'],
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
})();
