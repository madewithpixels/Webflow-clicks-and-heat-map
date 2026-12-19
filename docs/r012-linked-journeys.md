# Linked journey research (R-012)

**Status:** Research complete; implementation is not approved. Recommendation: narrow the idea to one Work → Estimate → confirmed enquiry completion count, then park collection until Michael separately decides visitor choice and retention.

## Question and current evidence

The question is: **Of the browser tabs that reach Work, how many later reach Estimate and confirm an enquiry in the same short browsing journey?** Current reports answer the page-level questions: how many measured page loads and named Estimate outcomes were recorded for each page, date and layout. They can show Work activity, Estimate starts and reaches, attempts, failures and confirmations as separate totals.

They cannot show that a particular Estimate confirmation followed Work in the same tab, nor give a Work-to-Estimate conversion rate. The totals have no shared visitor or visit key. Counts are activity totals, not people: reloads and visits in other tabs can add more page loads, and layout rows may overlap. Even if the three totals are 100 Work, 40 Estimate and 8 confirmations, the overlap and order are unknown. Direct Estimate visits may be among the 40 and 8.

## Comparison

| Approach | What it can say | Limits and data cost |
| --- | --- | --- |
| Keep aggregate page totals | Report Work, Estimate and confirmed enquiry counts independently, with the current date and layout filters. | Cannot establish sequence or shared visit; does not need a cross-page link. Lowest additional collection: none. |
| One tab-scoped, short-lived journey | Count a completion only when this tab records Work, then Estimate, then confirmation before expiry. | Adds a temporary link across pages. It does not identify a person, browser-wide visit or all tabs. A narrow conversion count is the only extra result proposed. |

General path reports, source attribution, unique people, cross-tab stitching, and replay are out of scope. They require more linking and do not follow from this experiment.

## Proposed measurement contract (not authorised for real collection)

- A journey begins on the Work page only while the visitor has opted into collection. The browser tab stores `workSeen`, `estimateEntered`, `createdAt`, `completionSent`, and `withdrawn` in `sessionStorage`. No name, contact detail, form value, full URL, referrer, IP-derived value, or stable visitor ID is intentionally stored by this feature.
- The lifetime is a fixed 30 minutes from the first Work event, not extended by activity. On every step, the tracker checks expiry and clears stale state. A reload in the same tab keeps session storage and can continue; closing the tab ends its storage lifetime. Browser crash recovery and duplication behaviour vary, so closure is not a dependable server deletion mechanism.
- Backtracking does not increment a count. The flags remain true, so revisiting Estimate and confirming counts at most once in that tab. Starting over does not create another completion during the same marker lifetime.
- Direct Estimate entry has no `workSeen` flag and cannot qualify. A new tab has its own storage and cannot continue the originating tab's path. Thus opening Estimate in a new tab after Work is deliberately not linked. This may undercount a human who changes tabs; adding tab or person stitching would broaden collection.
- After the confirmed enquiry response, the browser would submit exactly `{ "journey": "work-estimate-confirmed", "count": 1, "receipt": "random write ID" }`, then mark the tab complete. No step-level trail is uploaded. The short-lived random upload receipt prevents retry duplication; it identifies one write, not a person, and should expire after at most nine days, matching the existing retry-receipt ceiling. The mock page does not create or send this request; its display shows only the journey label and count.
- If collection is withdrawn, the marker and unsent journey are cleared immediately and the tab stops collecting this measure. A server cannot retract an aggregate already received; withdrawal only stops future collection. A real control must also obey the approved site-wide visitor-choice design, including other open tabs.
- A qualifying count means one browser tab completed the defined sequence once before expiry. It is not a person, unique enquiry, sales lead, or proof the same person made all interactions. Multiple tabs from one person can be unlinked; several people sharing a tab can be linked. A lost response can lose a count; retries without a receipt can duplicate it. Browser delivery is not guaranteed.
- Browser journey state expires at 30 minutes. The upload receipt expires within nine days. The resulting daily aggregate has no journey-specific retention decision today; current project docs describe no expiry for daily totals. Michael must decide whether to retain, expire or delete those journey totals before implementation.

## Runnable synthetic demonstration

Run the existing demo server with `npm run demo`, then open `http://127.0.0.1:4173/journey-demo` in a browser. The server must remain running for the page to work. The route is served only in demo mode. It loads neither the tracker nor the staging adapter and sends no network requests.

Use **Visit Work**, **Go to Estimate**, then **Confirm a fake enquiry**. The page shows the mock aggregate payload. Try **Backtrack to Work** and revisit Estimate, or **Reload this page**; the eligible sequence remains one completion. **Open Estimate in a new tab** demonstrates isolation: the new tab cannot inherit the journey. Reset first, go directly to Estimate, then confirm; no count should appear. **Expire this tab's link** makes a started journey ineligible. **Withdraw collection** clears the marker and keeps collection off in the tab. **Reset demo tab** clears this synthetic state and the page's in-memory fake count.

The made-up aggregate example (100 measured Work page loads, 40 measured Estimate page loads, 8 confirmations) sits beside the simulation to show the question those totals cannot settle. Its 30-minute timer and sample journey are research choices, not approved production settings.

## Recommendation

Narrow the concept to a single, anonymous tab-level conversion count. It answers a concrete question that separate page totals cannot answer, while keeping the temporary browser link off the server. The added insight is useful only if Michael needs to compare Work-originated enquiries; it does not establish people or comprehensive journeys.

Keep the real feature parked. Before implementation, Michael must separately approve the exact visitor choice, 30-minute browser lifetime, server aggregate retention, and withdrawal semantics. This research does not add journey collection to staging or live tracking.

## Evidence and limits

- The synthetic route is served by the existing local demo server and uses fake values only.
- No Webflow page or tracker collector was changed. The Webflow staging performance audit found two existing render-blocking script findings (`arrive.min.js` at site scope, high; `mwp-estimate.min.js` on Estimate, low). The invalid saved-style audit found zero findings. No Webflow page changed, so page-settings and accessibility audits were not run.
- The demo’s mock upload is a local display, not an HTTP request, backend write, browser test result, or staging verification.
