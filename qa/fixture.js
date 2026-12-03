(() => {
  'use strict';

  const status = document.querySelector('#qa-status');
  const isPrimary = location.origin === primaryOrigin;
  if (!isPrimary && location.origin !== secondaryOrigin) {
    status.textContent = 'Open this fixture at one of its two QA addresses.';
    return;
  }
  const site = isPrimary ? 'qa-main' : 'qa-second';
  const endpoint = isPrimary ? secondaryOrigin : primaryOrigin;
  const test = new URLSearchParams(location.search).has('mwp-maps-test');
  const collector = document.createElement('script');
  collector.src = '/maps.js';
  collector.dataset.site = site;
  collector.dataset.endpoint = endpoint;
  collector.dataset.mapsFeedback = 'on';
  collector.dataset.estimateSteps = 'project_type,features';
  collector.referrerPolicy = 'no-referrer';
  collector.addEventListener('load', () => {
    if (test) window.MWPMaps.setCollectionEnabled(true);
    const adapter = document.createElement('script');
    adapter.src = '/webflow/staging.js';
    adapter.addEventListener('load', () => {
      status.textContent = test ? 'Test collection ready' : 'Collection off';
      document.querySelector('#qa-flush').hidden = !test;
    }, { once: true });
    document.head.append(adapter);
  }, { once: true });
  document.head.append(collector);

  for (const [label, delay] of [['working', 0], ['slow', 650]]) {
    const control = document.querySelector('[data-track="' + label + '"]');
    const response = document.getElementById(label);
    control.addEventListener('click', () => {
      setTimeout(() => {
        response.hidden = !response.hidden;
        control.setAttribute('aria-expanded', String(!response.hidden));
      }, delay);
    });
  }

  const progress = document.querySelector('[data-mwp="progress"]');
  const first = document.querySelector('[data-stage="project_type"]');
  const final = document.querySelector('[data-stage="features"]');
  const answer = document.querySelector('#qa-answer');
  const next = document.querySelector('[data-mwp="next"]');
  const back = document.querySelector('[data-mwp="back"]');
  const setStep = step => {
    progress.value = step;
    progress.setAttribute('aria-valuenow', step);
    first.hidden = step !== 1;
    final.hidden = step !== 2;
  };
  answer.addEventListener('change', () => next.setAttribute('aria-disabled', String(!answer.checked)));
  next.addEventListener('click', () => { if (answer.checked) setStep(2); });
  back.addEventListener('click', () => setStep(1));

  const form = document.querySelector('form');
  const failure = document.querySelector('.w-form-fail');
  const success = document.querySelector('.w-form-done');
  form.addEventListener('submit', event => {
    event.preventDefault();
    const retry = !failure.hidden;
    failure.hidden = retry;
    success.hidden = !retry;
    if (retry) form.hidden = true;
  });
  form.querySelector('button[type="submit"]').disabled = false;

  document.querySelector('#qa-flush').addEventListener('click', async () => {
    await window.MWPMaps.flush();
    status.textContent = 'Test upload finished';
  });
})();
