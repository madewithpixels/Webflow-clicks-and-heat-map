export function createVisitorChoice({ storage, maps, status, buttons, subscribe }) {
  const key = 'mwp-demo-visitor-choice-v1';
  let ready = true;
  function apply(value, message) {
    maps.setCollectionEnabled(value === 'granted');
    status.textContent = message;
    buttons.allow.disabled = !ready;
    buttons.refuse.disabled = !ready;
    buttons.withdraw.disabled = !ready || value !== 'granted';
  }
  function message(value, source = '') {
    if (value === 'granted') return 'Permission is on for this browser.';
    if (value === 'refused') return source ? 'Permission was withdrawn or refused in another tab. Collection is off.'
      : 'You refused. Collection is off.';
    return source ? 'Choice cleared in another tab. Collection is off until you choose.'
      : 'Collection is off until you choose.';
  }
  maps.setCollectionEnabled(false);
  try {
    const value = storage.get().getItem(key);
    apply(value === 'granted' ? value : value === 'refused' ? value : '', message(value));
  } catch {
    ready = false;
    apply('', 'Preference storage is unavailable. Collection stays off.');
  }
  function save(value) {
    try {
      storage.get().setItem(key, value);
      apply(value, message(value));
    } catch {
      ready = false;
      apply('', 'Preference storage is unavailable. Collection stays off.');
    }
  }
  buttons.allow.addEventListener('click', () => save('granted'));
  buttons.refuse.addEventListener('click', () => save('refused'));
  buttons.withdraw.addEventListener('click', () => save('refused'));
  subscribe(event => {
    if (!ready || (event.key !== key && event.key !== null)) return;
    const value = event.key === null ? '' : event.newValue;
    apply(value === 'granted' ? value : value === 'refused' ? value : '', message(value, 'other tab'));
  });
  return Object.freeze({ key });
}
