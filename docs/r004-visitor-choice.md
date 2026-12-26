# Visitor choice and public maps rollout

**State:** public GA4 banner live. Maps release rehearsed on copies of published pages. Public maps collection on hold at Michael's request.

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

## Staging switch and public HTTPS

On 25 December 2026, the browser check covered Home and Estimate on staging. An ordinary visit and a visit combining `?mwp-maps-test&mwp-maps` each attempted zero uploads. The combined query opened the private report. A visit with only `?mwp-maps-test` attempted one batch with one load count per page. The browser intercepted all uploads.

Before the cutover, the old Azure certificate blocked the public test. After the cutover on 26 December, normal HTTPS and the apex-to-`www` redirect passed. The same browser checks on both hosts passed all twelve cases. Public Home and Estimate attempted zero uploads on ordinary visits and with either staging flag combination. The Worker rejected the live origin and allowed staging. [Published boundary checks](../QA.md#26-december-post-cutover-and-worker-verification)

```sh
node qa/collection-boundary.mjs --staging-only
node qa/collection-boundary.mjs
```

The second command also checks the two public pages after the staging checks, using normal HTTPS verification.

## Live candidate

Michael chose to gate maps on the cookie banner's analytics choice and release the banner in stages. The candidate uses `mwp-live` at `https://madewithpixels.co.uk` and `https://www.madewithpixels.co.uk` for `/` and `/estimate`. The Worker requires `MAPS_ENABLE_MWP_LIVE=true` and a distinct `MAPS_LIVE_READ_TOKEN` secret to accept that site's batches. The `mwp-2` cookie pack loads the hosted `/webflow/live.js` adapter after consent. The adapter skips the staging startup queue and starts on the already-rendered page. The existing early portfolio preview and desktop pacing motion hooks are staging-specific and would need a separate public release. [Cookie banner decision](../../MWP-Cookie-Consent-Banner/DECISIONS.md#d-044--interaction-maps-follow-the-analytics-choice)

The daily UTC job uses the scheduled timestamp and expires `mwp-live` totals on and before the date 365 days earlier. The current day counts towards the 365-day window. The partial index only covers live totals and lets expiry continue even if collection is later disabled. Migration `0003_live_totals_retention.sql` and the Worker were deployed on 26 December with the public flag off. [Hosted deployment](operations.md#26-december-hosted-deployment-with-public-collection-off)

The published Home, Estimate and Shepherd Machinery pages match the `mwp-1` launch snippets byte for byte after trimming surrounding whitespace. The live-page rehearsal swapped only those snippets in the browser. The candidate retains the 180-day preference lifetime, and `mwp-2` asks for a fresh choice after `mwp-1`. Desktop and phone-size Chrome passed the renewal, stored-count, private overlay and withdrawal checks with disposable storage. The published GA4-only banner was also checked separately in Chrome, Firefox and WebKit. [Rehearsal and published checks](../QA.md#26-december-public-maps-release-rehearsal)

```sh
npm test
npm run qa:browser
node webflow/build-worker-assets.mjs
node qa/live-consent.mjs
node qa/published-maps-rehearsal.mjs
```

## Decisions for Michael

- **Agreed on 26 December.** Home and Estimate only, the `mwp-2` Analytics wording and the Privacy Policy amendment below. Visitors' choice is stored for 180 days. Daily totals are kept for 365 days. [Decision](../DECISIONS.md#d-007---approve-the-initial-public-heatmap-scope-and-budget)
- **Agreed on 26 December.** Use 250 opted-in page loads per day for the initial budget. Check actual Home and Estimate traffic against that figure. Collection applies to each eligible, consenting page load. [Capacity model](operations.md#public-rollout-budget)
- **On hold.** Michael wants to finish work on the website first. Publish the privacy and consent changes and turn on heatmaps at `www.madewithpixels.co.uk` after he gives the go-ahead. [Hold decision](../DECISIONS.md#d-008---hold-public-heatmaps-until-the-site-is-ready)

### Privacy Policy draft

Under **Website analytics, cookies and browser storage**, add this after the existing Google Analytics paragraph. Keep the banner's Cookie preferences link available from the site menu.

> If you accept analytics, we also use our own interaction maps on Home and Estimate to improve those pages. They count clicks, pointer movement, how far people scroll and which estimate steps they reach or complete. We group the counts by screen size and display settings. Cloudflare holds the daily totals for 365 days. The totals contain no form answers, typed text or visitor identifiers. You can stop future collection in Cookie preferences.

Update the **Cloudflare (delivery and security)** entry under **Who we share it with** to **Cloudflare (delivery, security and interaction maps)** and update the page's last-updated date. The draft describes the saved totals. The adjacent notice about the technical information needed to run the site still applies. [Current Privacy Policy](https://www.madewithpixels.co.uk/privacy-policy)

The later dark and light feature records the browser's preference as a display setting. At switch-on, review adding “including whether the browser prefers dark or light colours” after “display settings” to make that explicit. [Feature and test](../ROADMAP.md#r-021--show-dark-and-light-browser-preferences)

## Switch-on runbook

1. Record Michael's approval. Recheck the live snippets and current production Worker version. Run `node webflow/prepare-maps-consent.mjs` against the approved cookie pack. This writes `head.html` and `footer-additions.html` to `.maps/public-maps-release/` and the exact GA4-only pair to its `ga4-only-rollback/` subfolder. Follow the Webflow backup requirements and save the current site Head, Footer and Privacy Policy before editing.
2. Provision a distinct `MAPS_LIVE_READ_TOKEN` through Cloudflare's secret store. Keep it out of snippets, Git, URLs and logs. With the Worker flag still off, publish the approved Privacy Policy and replace the existing consent snippets in the site Head and Footer, preserving the other code. Check the public HTML and the fresh `mwp-2` choice. Verify the hosted collector still rejects the public origin at this point.
3. Enable `MAPS_ENABLE_MWP_LIVE=true` on the tested Worker deployment, preserving its existing bindings, secrets and cron. Confirm the live collection preflight returns `204` for the public origin and that the staging origin still works. Check that an unauthenticated live report returns `401` and that public project pages load no tracker after consent.
4. Take a read-only D1 baseline. Check both pages in a clean browser with default and saved refusal. Expect zero tracker requests. Accept analytics and use a controlled Home project click and one Estimate step advance. Check `204` responses, the affected daily D1 totals, and matching counts in the private overlays at `/?mwp-maps` and `/estimate?mwp-maps`. Use the live reader securely, then lock the reports. Verify withdrawal in two tabs and on reload. Compare the post-release account usage with the agreed budget.
5. Roll back by disabling the Worker flag first and confirming public preflight rejection. Restore the GA4-only snippets with a Webflow publish if the banner needs reverting. Verify the live source, GA4 consent and staging collector. Keep the retention job and index active so existing public totals continue to expire. [Worker recovery](operations.md#roll-back-safely)

## Rollout checklist

- [x] Deploy the Worker and 365-day retention index with the public flag off. Verify hosted staging and the public boundary.
- [x] Prepare and rehearse `mwp-2` and its rollback using published pages. Confirm the preference lifetime and fresh choice on version change.
- [x] Measure account D1 use and document the initial rollout model.
- [x] Agree the privacy wording, scope and initial budget with Michael.
- [ ] Record the production go-ahead from Michael.
- [ ] Set the live reader, publish the approved copy and banner, and enable the Worker policy.
- [ ] Verify the live consent boundary, first stored counts, private reports and account usage. Record Michael's acceptance separately.
