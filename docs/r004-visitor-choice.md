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

The current aggregate payload contains date, site key, path without query or fragment, breakpoint, approved event kind and label, cell and count. It does not contain form values, typed text, full URLs, cursor trails or visitor IDs. Existing request receipts are short-lived and removed by the backend's scheduled cleanup; the retention period for aggregate daily counts remains unsettled.

## Proposed visitor-facing wording (for review)

> Allow anonymous interaction counts to help us improve this site? We collect totals for clicks, sections viewed and estimate steps. We do not collect what you type or identify you. You can refuse or change your choice at any time.

This is draft wording for discussion, not legal approval. Confirm the exact measures, whether “anonymous” is appropriate, how to reach the choice later, and the effect on any related analytics before using it publicly. The prototype exposes allow, refuse and withdraw controls but does not settle that wording.

## Staging switch and public HTTPS

On 25 December 2026, the browser check covered Home and Estimate on staging. An ordinary visit and a visit combining `?mwp-maps-test&mwp-maps` each attempted zero uploads. The combined query opened the private report. A visit with only `?mwp-maps-test` attempted one batch with one load count per page. The browser intercepted all uploads.

The public-host check stopped at TLS verification. Chrome blocked the apex visit and curl rejected both public hostnames. The certificate they presented covered both names and expired at 23:59:59 UTC on 23 December 2026. The apex still resolved to `13.69.68.16`. The `www` CNAME reached `madewithpixels-website.azurewebsites.net`, which also resolved to that address. The Webflow staging hostname loaded separately and the Webflow site record listed zero custom domains. The website roadmap already tracks the eventual domain move and redirects as R-059. Restoring HTTPS on the current host is a separate production operation from that move. [Azure App Service certificate and binding guidance](https://learn.microsoft.com/en-us/azure/app-service/configure-ssl-certificate).

```sh
node qa/collection-boundary.mjs --staging-only
node qa/collection-boundary.mjs
```

The second command also checks the two public pages after the staging checks. It stops on a certificate error using Chrome's normal verification.

## Rollout checklist

- [ ] Michael reviews and approves the purpose, measures and visitor-facing wording.
- [ ] Agree preference lifetime, policy-version reset behaviour and aggregate retention.
- [ ] Confirm the site's consent requirements and whether any other analytics must follow the same choice.
- [ ] Approve exact production pages, origins, sampling and backend write limits.
- [ ] Keep production collection off and the public MWP domain out of the deployed allowlist until those decisions are recorded.
- [ ] Add and review the production preference adapter without changing staging test opt-in.
- [x] Verify refusal, delayed grant, reload, withdrawal, two tabs, unavailable storage, queued activity discard and private-report pause in the local demo. The production adapter will need its own acceptance check.
- [ ] Review the data inventory and privacy notice with the appropriate adviser before any public rollout.
- [x] Measure representative staging request volumes and model D1 write costs. [Staging workload](operations.md#staging-workload-for-a-live-rollout-decision).
- [ ] Confirm peak public traffic, the Cloudflare plan and combined account headroom before enabling production collection.
- [ ] Confirm public HTTPS and re-run the browser test that the staging switch leaves public collection off.
- [ ] Record the authorised release, exact configuration and post-release checks separately; this prototype does not authorise publishing or collection.
