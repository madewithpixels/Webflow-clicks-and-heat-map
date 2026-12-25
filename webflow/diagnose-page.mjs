// Read only the instrumentation contract. Return approved policy labels and issue counts.
export function diagnosePage(document, policy, { adapter = '', startup = false } = {}) {
  const issues = [];
  const present = new Map();
  function labels(selector, attribute) {
    if (!present.has(attribute)) {
      present.set(attribute, new Set(Array.from(document.querySelectorAll(selector), element => element.getAttribute(attribute))));
    }
    return present.get(attribute);
  }
  function compare(expected, actual, name, required) {
    const allowed = new Set(expected);
    for (const label of required) if (!actual.has(label)) issues.push(`Missing ${name} "${label}"`);
    const unapproved = [...actual].filter(label => !allowed.has(label)).length;
    if (unapproved) issues.push(`${unapproved} unapproved ${name} label(s)`);
  }

  compare(policy.zones, labels('[data-heatmap-zone]', 'data-heatmap-zone'), 'zone', policy.zones);
  const zoneCounts = new Map();
  for (const element of document.querySelectorAll('[data-heatmap-zone]')) {
    const key = element.getAttribute('data-heatmap-zone');
    zoneCounts.set(key, (zoneCounts.get(key) ?? 0) + 1);
  }
  for (const zone of policy.zones) {
    if (zoneCounts.get(zone) > 1) issues.push(`Duplicate zone "${zone}"`);
  }
  const click = policy.events.click ?? [];
  const signals = labels('[data-track]', 'data-track');
  const optionalActions = new Set(['estimate-result', 'estimate-book']);
  compare(click, signals, 'click', click.filter(label => !optionalActions.has(label)));
  const states = policy.states ?? [];
  const renderedStates = labels('[data-heatmap-state]', 'data-heatmap-state');
  compare(states, renderedStates, 'component state', []);
  const sections = policy.scroll?.sections ?? [];
  compare(sections, labels('[data-heatmap-exposure]', 'data-heatmap-exposure'), 'scroll section', sections);
  compare(policy.pace ?? [], labels('[data-heatmap-beat]', 'data-heatmap-beat'), 'explicit scroll beat', []);

  const stages = (policy.events.reach ?? []).filter(label => label !== 'result');
  if (stages.length) {
    const stageNodes = Array.from(document.querySelectorAll('#mwp-adv [data-stage]'));
    const stageLabels = stageNodes.map(element => element.getAttribute('data-stage'));
    compare(stages, new Set(stageLabels), 'Estimate stage', stages);
    if (stageLabels.filter(label => stages.includes(label)).join(',') !== stages.join(',')) {
      issues.push('Estimate stage order does not match the approved reach list');
    }
    if (!document.querySelector('#mwp-adv [data-mwp="progress"]')) issues.push('Missing Estimate progress hook');
  }
  if (adapter === 'mwp-home') {
    const beats = [
      ['folio-exit-v1', '.folio-wall .folio-wall_sticky'],
      ['intro-text-v1', '#about.intro .intro_sticky .is-twocol.top > h3, #about.intro h3.heading-16'],
      ['logo-marquee-v1', '#about.intro .brands .logo-mask']
    ];
    const explicit = labels('[data-heatmap-beat]', 'data-heatmap-beat');
    for (const [label, selector] of beats) {
      if (policy.pace?.includes(label) && !explicit.has(label) && !document.querySelector(selector)) {
        issues.push(`Missing inferred scroll beat markup "${label}"`);
      }
    }
  }
  const feedback = policy.feedback ?? {};
  compare(Object.keys(feedback), labels('[data-heatmap-feedback]', 'data-heatmap-feedback'), 'feedback question', Object.keys(feedback));
  for (const [question, answers] of Object.entries(feedback)) {
    const root = Array.from(document.querySelectorAll('[data-heatmap-feedback]'))
      .find(element => element.getAttribute('data-heatmap-feedback') === question);
    if (!root) continue;
    const choices = new Set(Array.from(root.querySelectorAll('[data-heatmap-answer]'), element => element.getAttribute('data-heatmap-answer')));
    compare(answers, choices, `feedback answer for "${question}"`, answers);
  }
  if (startup && !Array.from(document.scripts).some(script => script.textContent.includes('window.__mwpStartupQueue'))) {
    issues.push('Missing early activity loader');
  }
  return issues;
}
