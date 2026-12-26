# Visitor choice prototype and rollout review

**State:** local synthetic prototype only. No public collection or Webflow changes.

## Demonstration

Run the local demo described in [README.md](../README.md#run-the-local-demo), then use the controls at the top of the synthetic Selected work page. Its collector site key is `demo`; its fake public-site policy is local and does not add the public MWP domain to the deployed allowlist.

- A first visit starts off. Until Allow collection is selected, no activity is uploaded.
- Refusal is saved in browser local storage and remains off after reload.
- Allowing collection saves the choice and starts the existing aggregate collector.
- Other open demo tabs receive the browser storage event and switch promptly.
- Withdrawal saves refusal, turns the collector off, clears queued and retry activity, and stops later uploads in that tab and other open tabs.
- Opening the private overlay sets its existing per-tab pause. Closing it or reloading that tab does not resume collection in that tab; a new tab can follow the saved permission.
- If reading or writing the preference fails, the control reports that storage is unavailable, disables choice controls and keeps collection off.

The cross-tab storage event is browser-managed and is not fired in the tab that made the change; that tab updates directly. The prototype relies on Web Storage being available and does not claim to sync across browsers or devices.

## Browser verification

On 25 December 2026, `node qa/visitor-browser.mjs` ran the demo against its disposable in-memory database and installed Chrome. It exercised default-off, stored refusal, delayed grant, reload, grants and withdrawals across actual same-origin tabs, and the private report pause after closing and reloading its tab. Both tabs discarded queued interactions on withdrawal. In a tab where the browser could read but could not write preference storage, changing the permission from a working tab left the failed tab off. The accepted demo uploads contained only the expected named clicks after grant. The unit check also covers preference storage read failure.

## Data inventory

| Data | Purpose and handling in the prototype | Open point |
| --- | --- | --- |
| Choice (`granted` or `refused`) | One value under a versioned key in browser local storage; read at startup and shared by same-origin tabs. | How long a choice should last and how a future policy change should invalidate it. |
| Aggregate interaction activity | Existing collector buffers approved counts and labels in memory, then sends them to the configured endpoint only when both visitor choice and collection policy allow it. | Whether to retain server aggregates, and for how long. Existing daily aggregates do not identify a visitor. |
| Pending and retry activity | Kept in memory only; disabling collection clears it and invalidates outstanding responses. | Confirm that discard-on-withdrawal is the intended published contract. |
| Private-report pause | Existing per-tab session storage flag; opening the overlay pauses collection in that tab. | No new visitor data is added by this flag. |
| Page and site configuration | Synthetic `demo` site key and local endpoint for this demonstration. No public MWP origin or production key is used. | Live origins, pages and backend policy need explicit rollout review. |

The current aggregate payload contains date, site key, path without query or fragment, breakpoint, approved event kind and label, cell and count. It omits form values, typed text, full URLs, cursor trails and visitor IDs. Existing request receipts are short-lived and removed by the backend's scheduled cleanup. Michael set a 365-day window for public aggregate totals on 25 December 2026. [Cookie banner rollout decisions](../../MWP-Cookie-Consent-Banner/DECISIONS.md#d-047--madewithpixels-launches-in-stages)

## Proposed visitor-facing wording (for review)

> Allow anonymous interaction counts to help us improve this site? We collect totals for clicks, sections viewed and estimate steps. We do not collect what you type or identify you. You can refuse or change your choice at any time.

This is draft wording for discussion, not legal approval. Confirm the exact measures, whether “anonymous” is appropriate, how to reach the choice later, and the effect on any related analytics before using it publicly. The prototype exposes allow, refuse and withdraw controls but does not settle that wording.

## Staging switch and public HTTPS

On 25 December 2026, the browser check covered Home and Estimate on staging. An ordinary visit and a visit combining `?mwp-maps-test&mwp-maps` each attempted zero uploads. The combined query opened the private report. A visit with only `?mwp-maps-test` attempted one batch with one load count per page. The browser intercepted all uploads.

Before the cutover, the old Azure certificate blocked the public test. After the cutover on 26 December, normal HTTPS and the apex-to-`www` redirect passed. The same browser checks on both hosts passed all twelve cases. Public Home and Estimate attempted zero uploads on ordinary visits and with either staging flag combination. The Worker rejected the live origin and allowed staging. [Published boundary checks](../QA.md#26-december-post-cutover-and-worker-verification)

```sh
node qa/collection-boundary.mjs --staging-only
node qa/collection-boundary.mjs
```

The second command also checks the two public pages after the staging checks, using normal HTTPS verification.

## Live candidate

Michael chose to gate maps on the cookie banner's analytics choice and release the banner in stages. The local build now supports `mwp-live` at `https://madewithpixels.co.uk` and `https://www.madewithpixels.co.uk` for `/` and `/estimate`. The Worker requires `MAPS_ENABLE_MWP_LIVE=true` and a distinct `MAPS_LIVE_READ_TOKEN` secret to accept that site's batches. The versioned cookie pack would use `interactionMaps.site` set to `mwp-live` and `interactionMaps.adapter` set to `https://mwp-interaction-maps.madewithpixels.workers.dev/webflow/live.js`. The live adapter skips the staging startup queue, so it starts on the already-rendered page and ignores buffered activity from before consent. The existing website's staging-specific preview and pacing motion hooks need a separate public review if those measures are required. [Cookie banner decision](../../MWP-Cookie-Consent-Banner/DECISIONS.md#d-044--interaction-maps-follow-the-analytics-choice)

The daily UTC job uses the scheduled timestamp and expires `mwp-live` totals on and before the date 365 days earlier. The current day counts towards the 365-day window. The partial index only covers live totals and lets expiry continue even if collection is later disabled. Migration `0003_live_totals_retention.sql` and the Worker were deployed on 26 December with the public flag off. [Hosted deployment](operations.md#26-december-hosted-deployment-with-public-collection-off)

The local Chrome check used the actual sibling maps-enabled cookie pack and the built tracker assets with all requests routed to fixtures. It verified zero tracker requests before consent, one stored Home click after consent, no queued click after withdrawal, and one stored Estimate advance and second-step reach after consent. On a project page and the staging hostname the pack started no tracker. This passed again against the current cookie project before the hosted deployment. The published banner is still GA4-only. Its refusal, grant and cross-tab withdrawal passed in Chrome, Firefox and WebKit with analytics intercepted. Public maps consent needs its own verification after activation.

```sh
npm test
npm run qa:browser
node webflow/build-worker-assets.mjs
node qa/live-consent.mjs ../MWP-Cookie-Consent-Banner
node qa/collection-boundary.mjs --staging-only
```

## Rollout checklist

- [ ] Michael reviews and approves the purpose, measures and visitor-facing wording.
- [x] Record the analytics choice and 365-day live aggregate retention from Michael's cookie banner decision.
- [ ] Confirm the published preference lifetime, policy-version reset behaviour and consent wording.
- [ ] Approve exact production pages, origins, sampling and backend write limits.
- [ ] Keep production collection off and the public MWP domain out of the deployed allowlist until those decisions are recorded.
- [x] Build the live adapter and verify it with the real analytics-consent pack against an isolated Worker and SQLite.
- [x] Verify refusal, delayed grant, reload, withdrawal, two tabs, unavailable storage, queued activity discard and private-report pause in the local demo. The production adapter will need its own acceptance check.
- [ ] Review the data inventory and privacy notice with the appropriate adviser before any public rollout.
- [x] Measure representative staging request volumes and model D1 write costs. [Staging workload](operations.md#staging-workload-for-a-live-rollout-decision).
- [ ] Confirm peak public traffic, the Cloudflare plan and combined account headroom before enabling production collection.
- [x] Deploy the Worker and retention index with the public flag off. Verify the served assets and the existing staging report.
- [x] Confirm public HTTPS and re-run the browser test that the staging switch leaves public collection off.
- [ ] Configure the distinct live reader and enable the approved scope, then publish the maps-enabled banner.
- [ ] Record the authorised release, exact configuration and post-release checks separately; this prototype does not authorise publishing or collection.
