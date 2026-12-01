(() => {
  'use strict';

  const script = document.currentScript;
  if (!script || window.MWPMaps || !script.dataset.site) return;
  const endpoint = new URL(script.dataset.endpoint || new URL(script.src).origin, location.href).href.replace(/\/$/, '');
  const site = script.dataset.site;
  const page = location.pathname;
  const key = /^[a-z0-9][a-z0-9_-]{0,63}$/;
  const trackSelector = '[data-track]';
  const zoneSelector = '[data-heatmap-zone]';
  const width = 16;
  const height = 12;
  const breakpoint = () => matchMedia('(max-width:479px)').matches ? 'mobile'
    : matchMedia('(max-width:767px)').matches ? 'mobile-landscape'
    : matchMedia('(max-width:991px)').matches ? 'tablet' : 'desktop';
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
  let collectionVersion = 0;
  const crossed = new Set();
  const inFlight = new Set();
  let retry = [];
  const collecting = () => allowed && !qa;

  function discardPending() {
    collectionVersion++;
    for (const [bp, rows] of pending) {
      if (rows.has('sample')) measured.delete(bp);
      for (const [kind, label, cell] of rows.values()) {
        if (kind === 'move') crossed.delete(bp + ':' + label + ':' + cell);
      }
    }
    if (run) {
      for (const [steps, step] of run.queued) steps.delete(step);
      run.queued.length = 0;
    }
    pending.clear();
    retry = [];
    clearTimeout(dwellTimer);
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
    else bucket.set(id, [kind, label, cell, 1]);
  }

  function sample(bp = breakpoint()) {
    if (collecting() && !measured.has(bp)) add(bp, 'sample', '');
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
  }

  function named(el) {
    return el?.getAttribute('data-track') || '';
  }

  function markCentre(el) {
    const rect = el.getBoundingClientRect();
    return [rect.left + rect.width / 2, rect.top + rect.height / 2];
  }

  function makeBatch(bp, rows) {
    const random = crypto.getRandomValues(new Uint8Array(16));
    const batch = Array.from(random, value => value.toString(16).padStart(2, '0')).join('');
    return JSON.stringify({ site, page, bp, day: measured.get(bp), batch, rows });
  }

  function flush() {
    if (!collecting()) return Promise.resolve();
    const version = collectionVersion;
    const batches = retry;
    retry = [];
    for (const [bp, bucket] of pending) {
      const rows = Array.from(bucket.values());
      for (let i = 0; i < rows.length; i += 300) batches.push(makeBatch(bp, rows.slice(i, i + 300)));
    }
    pending.clear();
    // Submitted events may already be counted even if their response is lost.
    if (run) run.queued.length = 0;
    return Promise.all(batches.map((body) => {
      const request = fetch(endpoint + '/v1/collect', {
        method: 'POST', credentials: 'omit', keepalive: true, referrerPolicy: 'no-referrer',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, body
      })
        .then(response => { if (response.status >= 500 || response.status === 429) throw new Error('Retry batch'); })
        .catch(() => { if (collecting() && version === collectionVersion && retry.length < 20) retry.push(body); })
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
    if (key.test(label)) add(breakpoint(), 'click', label);
    if (event.detail > 0 || event.pointerType === 'touch' || event.pointerType === 'pen') {
      point('click', el, event.clientX, event.clientY);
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
    if (!el || el.getAttribute('data-track-hover') === 'explicit' || el.contains(event.relatedTarget)) return;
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
      void flush();
    }
  });
  window.addEventListener('pagehide', () => { void flush(); });
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted || qa) return;
    try { qa = sessionStorage.getItem(pauseKey) === '1'; } catch {}
    if (qa) discardPending();
  });
  window.addEventListener('online', () => { void flush(); });
  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => sample(), 180);
  }, { passive: true });
  setInterval(() => { void flush(); }, 10000);

  function trackStep(kind, step) {
    if (!collecting() || !run) return;
    const steps = kind === 'reach' ? run.reached : run.advanced;
    if (steps.has(step)) return;
    steps.add(step);
    run.queued.push([steps, step]);
    add(run.bp, kind, step);
  }

  function beginEstimate(firstStep) {
    if (!key.test(firstStep)) return;
    run = { bp: breakpoint(), reached: new Set(), advanced: new Set(), queued: [], step: firstStep };
    trackStep('reach', firstStep);
  }

  function openOverlay() {
    qa = true;
    discardPending();
    try { sessionStorage.setItem(pauseKey, '1'); } catch {}
    if (document.body) panel ||= makeOverlay(() => { panel = undefined; });
    else document.addEventListener('DOMContentLoaded', openOverlay, { once: true });
  }

  window.MWPMaps = Object.freeze({
    setCollectionEnabled(value) {
      allowed = value === true;
      if (!collecting()) {
        discardPending();
      } else {
        sample();
        if (run) trackStep('reach', run.step);
      }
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
        th,td {text-align:left;border-bottom:1px solid #3a4652;padding:4px 3px}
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
            <label>Breakpoint<select><option value="desktop">Desktop</option><option value="tablet">Tablet</option><option value="mobile-landscape">Mobile landscape</option><option value="mobile">Mobile portrait</option></select></label>
          </div>
          <div class="session"><span class="sample"></span><div class="report-actions">
            <button type="button" class="refresh">Refresh</button><button type="button" class="lock">Lock</button>
            <button type="button" class="pair" hidden>Set up PIN</button>
          </div></div>
          <div class="legend" hidden><span class="scale-min"></span><span class="swatch" aria-hidden="true"></span><span class="scale-max"></span></div>
          <div class="funnel" hidden>
            <h3>Estimate runs</h3>
            <table><thead><tr><th scope="col">Step</th><th scope="col">Reached</th><th scope="col">Advanced</th></tr></thead><tbody></tbody></table>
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
    const bp = get('select');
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
    let reportQuery;
    let reportMessage = '';
    let view = 'click';
    let busy;
    let frame = 0;
    let closed = false;
    let lastLayout = breakpoint();
    const marks = [];
    const iso = time => new Date(time).toISOString().slice(0, 10);
    const today = Date.now();
    from.value = iso(today - 6 * 86400000);
    to.value = iso(today);
    bp.value = breakpoint();

    function clearMarks() {
      cancelAnimationFrame(frame);
      frame = 0;
      for (const { node } of marks) node.remove();
      marks.length = 0;
      legend.hidden = true;
    }

    function paintPositions() {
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
      if (marks.length) frame = requestAnimationFrame(paintPositions);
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
      let largest = 0;
      for (const { kind, label, cell, count } of rows) {
        if (kind === 'reach' || kind === 'advance') {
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
      const funnel = get('.funnel');
      funnel.hidden = steps.size === 0;
      const tbody = get('tbody');
      tbody.replaceChildren();
      const order = (script.dataset.estimateSteps || '').split(',');
      const finalStep = document.querySelector('[data-heatmap-final-step]')?.getAttribute('data-heatmap-final-step');
      const rank = name => order.includes(name) ? order.indexOf(name) : order.length;
      for (const [label, data] of [...steps].sort(([a], [b]) => rank(a) - rank(b))) {
        const advanced = label === finalStep && data.advance === 0 ? 'Final step' : data.advance;
        const tr = tbody.insertRow();
        for (const value of [label.replace(/[-_]/g, ' '), data.reach, advanced]) tr.insertCell().textContent = value;
      }
      if (bp.value !== breakpoint()) {
        status.textContent = reportMessage || 'Resize the page to the selected breakpoint to align the maps.';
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
        node.textContent = Object.entries(counts).map(([kind, count]) => count + ' ' +
          (kind === 'dwell' ? 'dwell' : kind) + (count === 1 ? '' : 's')).join(' · ');
        maps.append(node);
        marks.push({ el, node, zone: false });
      }
      if (marks.length) paintPositions();
    }

    async function load() {
      busy?.abort();
      const request = new AbortController();
      busy = request;
      const query = new URLSearchParams({ site, page, bp: bp.value, from: from.value, to: to.value }).toString();
      const refreshing = reportQuery === query;
      if (!refreshing) {
        reportQuery = undefined;
        rows = [];
        clearMarks();
        get('.sample').textContent = '';
        get('.funnel').hidden = true;
      }
      reportMessage = refreshing ? 'Refreshing report…' : 'Loading report…';
      status.textContent = reportMessage;
      try {
        const response = await fetch(endpoint + '/v1/report?' + query, {
          headers: { Authorization: 'Bearer ' + token }, credentials: 'omit', cache: 'no-store',
          referrerPolicy: 'no-referrer', signal: request.signal
        });
        if (busy !== request || closed) return;
        if (response.status === 401) {
          lock(viaPin ? 'PIN session expired. Unlock again.' : 'Passcode rejected.', viaPin);
          return;
        }
        if (!response.ok) throw new Error(response.status === 400 ? 'Choose a valid date range of up to 93 days.' : 'Report unavailable.');
        const report = await response.json();
        if (busy !== request || closed) return;
        reportQuery = query;
        reportMessage = '';
        rows = report.rows;
        filters.hidden = false;
        login.hidden = true;
        pinLogin.hidden = true;
        pairButton.hidden = !report.pinPairing || !canStoreDevice;
        pairButton.textContent = device ? 'Change PIN' : 'Set up PIN';
        render();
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
      window.removeEventListener('resize', resized);
      shadow.removeEventListener('keydown', escape);
      host.remove();
      if (previousFocus instanceof HTMLElement) previousFocus.focus();
      onClose();
    }

    function resized() {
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
    for (const control of [from, to, bp]) control.addEventListener('change', () => { if (token) void load(); });
    get('.views').addEventListener('click', event => {
      if (!event.target.dataset.view) return;
      view = event.target.dataset.view;
      for (const button of shadow.querySelectorAll('[data-view]')) button.setAttribute('aria-pressed', String(button.dataset.view === view));
      render();
    });
    window.addEventListener('resize', resized, { passive: true });
    shadow.addEventListener('keydown', escape);
    if (device) showPin('unlock');
    else password.focus();
    return host;
  }
})();
