const maps = window.MWPMaps;
import { createVisitorChoice } from './visitor-choice.mjs';
createVisitorChoice({
  storage: { get: () => window.localStorage }, maps,
  status: document.querySelector('#choice-status'),
  buttons: {
    allow: document.querySelector('#allow-collection'),
    refuse: document.querySelector('#refuse-collection'),
    withdraw: document.querySelector('#withdraw-choice')
  },
  subscribe: listener => window.addEventListener('storage', listener)
});
document.querySelector('#open-maps').addEventListener('click', () => maps.open());
maps.enablePerformanceReport();
maps.enableColourSchemeReport();
maps.enableScrollReport();
maps.enableFeedback();
maps.enablePacing(() => {
  const folio = document.querySelector('.folio').getBoundingClientRect();
  const estimate = document.querySelector('.estimate').getBoundingClientRect();
  const start = Math.max(0, window.scrollY + folio.top - innerHeight * 0.75);
  const scrollable = document.documentElement.scrollHeight - document.documentElement.clientHeight;
  const end = Math.min(scrollable, window.scrollY + estimate.top - innerHeight * 0.5);
  return [{ label: 'folio-demo-v1', start, end, visibleStart: start, visibleEnd: end, shortMs: 300 }];
});

for (const control of document.querySelectorAll('.art')) {
  const preview = control.parentElement.querySelector('[data-preview]');
  let timer;
  const setOpen = (open) => {
    if (open === !preview.hidden) return;
    preview.hidden = !open;
    control.setAttribute('aria-expanded', String(open));
    control.querySelector('.tile-text').textContent = open ? 'Close preview' : 'View preview';
    if (open) maps.preview(control.dataset.track, control);
  };
  control.addEventListener('pointerenter', (event) => {
    if (event.pointerType === 'mouse') timer = setTimeout(() => setOpen(true), 300);
  });
  control.addEventListener('pointerleave', (event) => {
    clearTimeout(timer);
    if (event.pointerType === 'mouse') setOpen(false);
  });
  control.addEventListener('click', () => {
    clearTimeout(timer);
    setOpen(preview.hidden);
  });
}

const form = document.querySelector('#estimate-form');
const panels = [...form.querySelectorAll('[data-step]')];
const start = document.querySelector('#start');
const back = document.querySelector('#back');
const next = document.querySelector('#next');
const restart = document.querySelector('#restart');
const last = panels.length - 1;
let index = 0;

function show(step) {
  index = step;
  form.dataset.heatmapState = panels[index].dataset.step;
  for (const [i, panel] of panels.entries()) {
    panel.hidden = i !== index;
    if (panel instanceof HTMLFieldSetElement) panel.disabled = panel.hidden;
  }
  back.hidden = index === 0;
  next.hidden = index === last;
  next.textContent = index === last - 1 ? 'See estimate' : 'Next';
  restart.hidden = index !== last;
  panels[index].querySelector('[tabindex]').focus({ preventScroll: true });
}

function begin() {
  form.reset();
  form.hidden = false;
  start.hidden = true;
  show(0);
  maps.beginEstimate(panels[0].dataset.step);
}

function transition(to, direction) {
  if (to < 0 || to > last || to === index) return;
  const from = panels[index].dataset.step;
  show(to);
  maps.estimateTransition(from, panels[to].dataset.step, direction);
}

start.addEventListener('click', begin);
restart.addEventListener('click', begin);
back.addEventListener('click', () => transition(index - 1, 'back'));
form.addEventListener('submit', (event) => {
  event.preventDefault();
  if (index >= last || !panels[index].querySelector('input:checked')) return;
  if (index === last - 1) {
    const manyPages = form.querySelector('[name=scope]:checked').value === 'many';
    document.querySelector('#range').textContent = manyPages ? '£2,500–£4,000' : '£1,000–£2,000';
  }
  transition(index + 1, 'forward');
});
