const STORAGE_KEY = 'mwp-r012-synthetic-tab';
const WITHDRAWN_KEY = 'mwp-r012-synthetic-withdrawn';
const TTL_MS = 30 * 60 * 1000;
let fakeUploadedCompletions = 0;

const $ = (id) => document.getElementById(id);
const read = () => {
  try { return JSON.parse(sessionStorage.getItem(STORAGE_KEY) || 'null'); }
  catch { return null; }
};
const write = (journey) => sessionStorage.setItem(STORAGE_KEY, JSON.stringify(journey));
const freshJourney = () => ({
  tabKey: crypto.randomUUID(),
  createdAt: Date.now(),
  workSeen: false,
  estimateEntered: false,
  completionSent: false,
  withdrawn: false
});

function activeJourney() {
  const journey = read();
  if (!journey) return sessionStorage.getItem(WITHDRAWN_KEY) === '1' ? { withdrawn: true } : null;
  if (journey.withdrawn) return journey;
  if (Date.now() - journey.createdAt >= TTL_MS) {
    sessionStorage.removeItem(STORAGE_KEY);
    return null;
  }
  return journey;
}

function refresh() {
  const journey = activeJourney();
  const currentPage = new URL(location.href).searchParams.get('page') || 'Work';
  $('page-label').textContent = `Simulated page: ${currentPage}`;
  $('state').textContent = journey?.withdrawn
    ? 'Collection withdrawn in this tab. Its journey marker has been cleared.'
    : journey
      ? `This tab has a live marker (${Math.max(0, Math.ceil((TTL_MS - (Date.now() - journey.createdAt)) / 60000))} minutes left). Work: ${journey.workSeen ? 'seen' : 'not seen'}; Estimate: ${journey.estimateEntered ? 'entered' : 'not entered'}.`
      : 'No live journey marker in this tab.';
  $('uploads').textContent = fakeUploadedCompletions
    ? `Fake payload: { journey: "work-estimate-confirmed", count: ${fakeUploadedCompletions} }`
    : 'No fake completion uploaded.';
}

function visitWork() {
  let journey = activeJourney();
  if (journey?.withdrawn) return refresh();
  if (!journey) journey = freshJourney();
  journey.workSeen = true;
  write(journey);
  history.pushState({}, '', '?page=Work');
  refresh();
}

function visitEstimate() {
  let journey = activeJourney();
  if (journey && !journey.withdrawn) {
    journey.estimateEntered = true;
    write(journey);
  }
  history.pushState({}, '', '?page=Estimate');
  refresh();
}

function confirmFakeEnquiry() {
  const journey = activeJourney();
  if (!journey || journey.withdrawn || !journey.workSeen || !journey.estimateEntered || journey.completionSent) {
    $('state').textContent = 'No count: this tab has not completed the eligible sequence, or it was already counted.';
    return refreshAfterMessage();
  }
  // A real implementation would POST this aggregate only. This research page makes no request.
  fakeUploadedCompletions += 1;
  journey.completionSent = true;
  write(journey);
  refresh();
}

function refreshAfterMessage() {
  const message = $('state').textContent;
  refresh();
  $('state').textContent = message;
}

$('work').addEventListener('click', visitWork);
$('estimate').addEventListener('click', visitEstimate);
$('confirm').addEventListener('click', confirmFakeEnquiry);
$('backtrack').addEventListener('click', () => {
  history.pushState({}, '', '?page=Work');
  refresh();
});
$('new-tab').addEventListener('click', () => {
  const link = new URL(location.href);
  link.search = '?page=Estimate';
  window.open(link, '_blank', 'noopener');
});
$('reload').addEventListener('click', () => location.reload());
$('expire').addEventListener('click', () => {
  const journey = read();
  if (journey) {
    journey.createdAt = Date.now() - TTL_MS - 1;
    write(journey);
  }
  refresh();
});
$('withdraw').addEventListener('click', () => {
  sessionStorage.setItem(WITHDRAWN_KEY, '1');
  sessionStorage.removeItem(STORAGE_KEY);
  refresh();
  $('state').textContent = 'Collection withdrawn in this tab. Its journey marker has been cleared.';
});
$('reset').addEventListener('click', () => {
  sessionStorage.removeItem(STORAGE_KEY);
  sessionStorage.removeItem(WITHDRAWN_KEY);
  fakeUploadedCompletions = 0;
  history.replaceState({}, '', `${location.pathname}?page=Work`);
  refresh();
});
window.addEventListener('popstate', refresh);
refresh();
