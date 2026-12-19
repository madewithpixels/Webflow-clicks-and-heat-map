# Webflow Click/Heat Map - Status

**Stage:** R-013's bounded session-replay research and disposable synthetic fixture are built and checked locally; real replay collection remains out of scope. R-020's date-range comparison and R-019's tracker-side read-only report foundation are local, not released. R-012's synthetic linked-journey research is complete; real journey collection remains parked. The Boss report view, staging comparison check and physical-device checks remain open.

**Last updated:** 19 December 2026 - Codex (night shift)

**Reviewed at commit:** `4fcdd07` on `main`.
**Next action:** Complete the startup checks for delayed tracker loading and early website interactions, then release the local adapter update only through an authorised staging process and verify it in Chrome.

**Needs Michael:** Use the [private staging report](https://madewithpixels-dev.webflow.io/?mwp-maps) with your saved reader passcode when checking PIN pairing. The physical-device checks need a phone and the iPad Air 2.

## 19 December 2026 - Checked the published performance report (#643) - Codex (night shift)

- **Changed (R-018):** No code or Webflow content changed. I opened the private Home report in Chrome and unlocked it. The selected range was 13–19 December 2026, Desktop, with 12 measured page loads. Scroll pacing showed Folio exit v1 and logo marquee v1 each with one pointer/high/catch pass and two navigation-jump page loads. No mid or Lite settings rows or matching mid/Lite scroll passes were visible.
- **Evidence:** Chrome accessibility text showed the report's 12 measured page loads, the date and breakpoint filters, and the high-only pacing entries. This does not verify separate settings counts: the report UI has no visible Performance settings table in the published page currently loaded. The Home page loaded the existing published content; no controlled test visits were made.
- **Release boundary:** R-018's Worker/assets and page-policy release is still open. README's staging procedure requires separate opted-in high, mid and Lite test visits after that release. This brief prohibits publishing, so those writes and the expected counts cannot be produced in this session.
- **Next:** After Michael releases the staging update, rerun the documented high, mid and Lite Home checks and compare the settings rows with full-mode passes; Lite should have a settings row without a pinned pass. Local implementation and tests remain separate evidence from this hosted check.

## 19 December 2026 - Added bounded Estimate startup readiness (#642, #623, #627) - Codex (night shift)

- **Changed (R-003, R-007):** The staging adapter now waits up to ten seconds for Estimate's root, progress marker and stage list when they arrive late. It attaches once, marks the root against duplicate initialisation, and disconnects the startup observer after attachment or timeout. Existing progress, backtracking and enquiry handling are retained. The collector and website loader were not changed; the loader already waits for the tracker script's load event before adding the adapter.
- **Checked locally:** `npm test` passed all 60 tests. New deterministic checks cover the root, progress marker and stages appearing separately, repeated observer notifications, bounded cleanup when markup is absent, and repeated adapter startup. `node webflow/build-worker-assets.mjs` completed and its copied adapter matched `webflow/staging.js`; `git diff --check` passed. The work is local in commit `4fcdd07` on `main` and is not pushed or released.
- **Browser evidence:** In Chrome, `https://madewithpixels-dev.webflow.io/estimate?mwp-maps-test` loaded and showed Step 1 of 6. I did not advance the form or submit it. This is a check of the current published page, not the new local adapter. The local server could not run: `npm start` requires an unset test reader token, and `npm run demo` was denied binding `127.0.0.1:4173` with `EPERM`.
- **Startup coverage still open:** I have not completed a browser check of the changed adapter, a delayed tracker script, or a website interaction before the tracker becomes ready. No early-event buffer was added: the tracker does not expose a collection-period-safe queue for the site hooks, and retaining activity across a collection change would risk counting it in the wrong period. The current Home preview and navigation hooks still use optional calls, so an event sent before tracker readiness is not replayed. No Estimate changes were made in the separate MWP website project.
- **Webflow and audits:** No Webflow pages, elements, styles, components, CMS items, settings or custom code changed, so no snapshots or page-settings/accessibility audits were needed. The saved-site performance audit returned two existing render-blocking scripts: site-head `arrive.min.js` (high) and Estimate-footer `mwp-estimate.min.js` (low). The invalid-style audit returned zero findings. These are saved-site checks, not measurements of page speed.
- **Next useful action:** Finish the delayed-script and early-interaction checks using a runnable local fixture; then prepare the staging release and verify the adapter after it is authorised. Do not describe the published Estimate browser check as evidence for the local code.

## 19 December 2026 - Completed bounded session-replay research (#641) - Codex (night shift)

- **Changed (R-013):** Added a disposable synthetic replay fixture with invented portfolio content, smooth scrolling, a sticky pinned scene, CSS animation transitions, menu states, a changing counter and an Estimate-style form. The fixture reproduces a beat jump and a control with no visible outcome. It stores only a small allow-listed event list in the current tab and sends nothing.
- **Playback evidence:** In Chrome, a 25-event, 1,159-byte synthetic recording replayed the menu state, changing counter, the jump from beat 1 to beat 3 with beat 2 absent, and the dead-control activation with no visible response. A second capture while invented form text was present saved two events (113 bytes); the recorded event list contained no form values or masked sample text. The local Delete control cleared the recording from this tab.
- **Limits:** The custom recorder does not record the DOM, pixels, styles, scroll coordinates, arbitrary script state or network activity. The file-based CDN build of rrweb did not initialize, so rrweb masking and playback were researched from current official documentation but not executed. The fixture uses CSS stand-ins, not real Lenis or GSAP. No hosted access-control or deletion flow and no trustworthy page-overhead benchmark was tested. The local JSON size is not a service or rrweb size result.
- **Recommendation:** Existing aggregate page, reach, click, pacing and Estimate counts are simpler for frequency and funnel questions. Replay could help diagnose an individual visual sequence, but keep real collection out of scope until access, retention and deletion controls are separately decided. Clarity documents masking and playback, but does not allow individual recording deletion; its team and external share options need care. rrweb documents capture masking and element blocking, while storage and access controls are the implementer's responsibility. Full findings are in the [research note](docs/r013-session-replay-research.md).
- **Webflow and audits:** No pages, elements, styles, components, CMS items, custom code or settings changed. No snapshots or publication. The saved-site performance audit found two existing render-blocking scripts: site-head `arrive.min.js` (high) and Estimate-footer `mwp-estimate.min.js` (low); no finding is attributed to this work. The invalid-style audit returned zero findings. Page-settings and accessibility audits were not run because no page changed.
- **Checked how:** Opened the exact local fixture directly in signed-in Chrome; reproduced and played the two synthetic symptoms; entered only invented values without submitting; checked the local event summary and delete control. Reviewed current official Microsoft Clarity, rrweb, Lenis and GSAP documentation. Repository package inspection confirmed there is no rrweb or Clarity dependency and no dependency was added.
- **Still open:** A real rrweb record/replay and overhead comparison needs a served disposable origin where its official browser build is reachable. Clarity's playback, masking mode, team access and data deletion were not tested in a service project. These limits do not change the recommendation to keep real replay collection out of scope.
- **Next useful action:** Use aggregate reports for frequency questions. If a visual diagnosis justifies replay, agree separate access, retention and deletion requirements before building a served test or enabling any service.

## 19 December 2026 - Prepared isolated visitor-choice prototype (#639) - Codex (night shift)

- **Changed (R-004):** Added allow, refuse and withdraw controls to the local synthetic demo. The choice is stored in local storage and shared between same-origin tabs. Collection starts off, begins only after a successful saved grant, and turns off if preference storage cannot be read or written. Withdrawal uses the existing collector switch, which discards queued and retry activity. Opening the private report still pauses the current tab. The fake site key is `demo`; the deployed allowlist remains the staging site only. No Webflow pages, elements, styles, custom code, components or CMS items changed.
- **Outputs:** The [visitor-choice review](docs/r004-visitor-choice.md) contains the data inventory, draft visitor wording, unresolved preference and aggregate retention choices, and rollout checklist. The wording is a proposal for Michael's review, not legal approval.
- **Checked how:** `npm test` passed all 57 tests, including new checks for initial refusal, saved choice after reload, delayed grant, refusal, withdrawal, storage events across two tabs and unavailable storage. Existing collector coverage confirms disabling collection clears pending work and that opening the private report pauses collection in that tab. Source review confirmed the synthetic `demo` key does not add a public origin to the deployed allowlist. Webflow's saved-site performance audit returned two existing blocking scripts: site-head `arrive.min.js` (high) and Estimate footer `mwp-estimate.min.js` (low). The invalid saved-style audit returned zero findings. Page-settings and accessibility audits were not run because no Webflow page changed. No snapshots were needed.
- **Not checked:** I could not load the local demo in Chrome. The local server failed to bind `127.0.0.1:4173` with `EPERM`, so no visual or browser lifecycle check is claimed. The Webflow script audit first returned HTTP 429; the retry after the indicated delay succeeded.
- **Still open:** Michael has not decided the exact visitor wording, preference lifetime, policy reset behaviour or aggregate retention. No controls were added to Webflow and no collection was enabled publicly.
- **Next useful action:** Review the draft wording and retention questions, then authorise a separate staging browser check before any rollout decision.

## 19 December 2026 - Built private report date comparisons (#632) - Codex (night shift)

- **Changed (R-020):** The private report now has controls for two explicit date ranges that share the same site, page and layout filters. It compares section reach, engagement after reach, named interactions and Estimate step progress with source counts, denominators, rates and percentage-point differences. Pacing is shown as matching beat buckets only; unmatched beat labels stay separate in the export. Navigation jumps remain separate from manual pacing. Historical pacing rows are labelled as having unknown settings, and performance settings remain overlapping counts rather than people.
- **Export:** Added a downloadable aggregate JSON file with generation time, date ranges, selected filters, measurement labels, beat labels, counts and settings groups. The export builder copies only approved aggregate fields; it excludes credentials, visitor identifiers and form data.
- **Scope selected:** Added the two-period comparison and its interpretation limits to the project scope (S-05) and roadmap (R-020).
- **Checked how:** `npm test` passed all 54 tests. New deterministic fixtures cover empty and zero-denominator periods, mismatched beat labels, historical pacing, overlapping performance settings, separate navigation jumps, rate math and export contents. The overlay fixture checks both range requests and displayed percentage-point differences. `node webflow/build-worker-assets.mjs` produced a bundle containing the comparison module; `git diff --check` passed. Implementation commits: `84bdfc0` and `0877d7d`.
- **Webflow audits:** Saved-site performance audit found two existing synchronous scripts: `arrive.min.js` in site head (high) and `mwp-estimate.min.js` on Estimate (low). Invalid saved-style audit returned zero findings. No Webflow page or site code changed, so page-settings and accessibility audits for changed pages were not run. These checks do not measure page speed.
- **Still open:** The new report is local and has not been deployed or checked in the published staging report. This session did not publish Webflow or deploy the Worker. The exact staging URL remains `https://madewithpixels-dev.webflow.io/?mwp-maps`.
- **Needs Michael:** The staging release and his review of the comparison report remain outstanding.
- **Next useful action:** After the authorised staging release, open the private Home report, select **Compare with**, choose two ranges, and download the aggregate JSON. Check empty and populated periods, then review the downloaded filters, labels and counts.

## 19 December 2026 - Improved narrow report tables and request focus handling (#631) - Codex (night shift)

- **Changed locally:** Long table labels now wrap within their columns, large counts use grouped digits, and keyboard focus moves to the report controls after the first successful unlock. Refresh and filter changes do not steal focus. No Webflow page or published code changed.
- **Local checks:** Added focused checks for long labels, large synthetic counts, focus on report opening and return of focus on close, plus an earlier slow request arriving after newer filtered results. `node --test test/overlay.test.mjs` passed all 9 tests; `npm test` passed all 50 tests. `git diff --check` passed.
- **Staging visual checks:** In Chrome on `https://madewithpixels-dev.webflow.io/?mwp-maps`, the desktop report showed 12 measured page loads. At 150% browser zoom the three-column section table became cramped. Tab showed a clear outline on Refresh. At 250% zoom (about 819 CSS pixels wide), Tablet matched the report layout and correctly showed no matching loads. At 500% zoom (about 410 CSS pixels wide), Mobile portrait also showed no matching loads and a readable empty-state message. Refresh kept Mobile portrait selected. Keyboard selection and Escape to close worked. No tablet or phone test activity was present, so those layouts had no maps to compare.
- **Focus finding:** After unlocking the published report, Chrome left focus on the page content rather than the report controls. The local change moves focus to Clicks after a successful unlock; this is not yet published or browser-verified.
- **Local visual review:** Not performed. The seeded demo URL at `127.0.0.1:4173` was unavailable and the active note said not to use it; the test fixtures were used for synthetic labels, large counts and request timing instead.
- **Webflow audits:** The saved-site performance audit found two existing render-blocking scripts: `arrive.min.js` in the site head (high) and `mwp-estimate.min.js` in the Estimate footer (low). The invalid saved-style audit found zero issues. No Webflow page changed, so page-settings and accessibility audits were not run. These are audit findings, not measurements of page speed.
- **Release and snapshots:** No Webflow content changes, snapshots or publish. Tonight's hard limit prohibits deployment, so the local improvement still needs release and a repeat browser check.
- **Next useful action:** Release the local report update under the authorised staging-only process, then verify keyboard focus on open and close, narrow table wrapping, delayed request ordering, and matching layout maps on staging. Keep local seeded-demo evidence separate from the published checks.

## 19 December 2026 - Continued published Home and Estimate report checks (#625) - Codex (night shift)

- **Changed (R-003, R-005, R-007, R-008, R-014):** No tracker code or Webflow content changed. In Chrome, opened an opted-in Estimate test tab, selected an answer, advanced to step 2, selected a size and went Back. Back returned to step 1 and the earlier answer was cleared. No enquiry was submitted. Opened an opted-in Home test tab and activated the Work navigation link with the keyboard; the URL moved to `#portfolio` and the Work section appeared.
- **Report evidence:** Estimate's open report initially showed 6 measured loads / 6 runs; a later view showed 4 / 4, and Refresh then showed 7 / 7. The report count changing between views and the three-load increase cannot be attributed only to the single controlled Estimate tab, so exact action-to-count matching remains unproven. The report included an empty step table. Home unlocked with the authorised paired PIN and showed 12 measured loads; Work reach was 5/12 and clicked-after-seeing was 1/5. Compared with the prior session's 10 loads and 4/10 Work reach, the visible deltas are +2 loads and +1 Work reach. The click-after-seeing total remained one. The opted-in Home visit plus keyboard Work navigation is controlled evidence, but the extra load means its exact count delta is not isolated.
- **Report behaviour:** Both report overlays stated collection was paused in their own tabs. Estimate offered Desktop, Tablet, Mobile landscape and Mobile portrait filters. Tablet and Mobile landscape returned zero loads and said to resize the page to align the maps. I could not complete portrait or tablet-width alignment. Home's date control did not change when set through Chrome accessibility controls. Refresh worked and updated Estimate totals. PIN reopening was completed for Home in the paired browser; PIN reopening on Estimate was not repeated. No physical device was available, and desktop touch emulation was not run.
- **Webflow audits:** The saved-site performance audit found two existing synchronous scripts: site-head `arrive.min.js` (high) and Estimate-footer `mwp-estimate.min.js` (low). The invalid saved styles audit returned zero findings. No Webflow page was changed, so page-settings and accessibility audits were not run. These audit results do not measure page speed.
- **Still open:** Preview clicks, mouse activation, manual scroll alignment, date boundaries and empty date ranges, all four layout filters at matching widths, overlay resize and map alignment, overlay close/reopen, Estimate component-state comparisons, and reliable count matching remain unchecked. No physical phone evidence was gathered. No regression check was added because no reproducible tracker defect was established in this pass; the observed Estimate Back reset needs comparison with expected product behaviour before changing it.
- **Needs Michael:** Nothing blocks these remaining staging checks. Physical-device evidence needs a phone and iPad Air 2.
- **Next useful action:** Resume the outstanding report checks in Chrome, isolate each controlled action from unrelated browser traffic, then compare report counts after Refresh. Keep physical-device evidence separate.

## 19 December 2026 - Made catch evidence counts clear in the private report (#622) - Codex (night shift)

- **Changed (R-006, R-018):** Catch rows show the median pre-catch speed only alongside the number of measured speeds and the total observed passes. With no measured speed, the report says it is unavailable and shows zero measured; it never substitutes zero as the speed. Completed and interrupted passes are explicit, and the quick-return denominator is their combined total. Normal, catch and navigation groups and their existing settings, input and layout groupings remain separate. The demo now includes sparse measured catch data, an interrupted pass and a navigation-only row.
- **Checked how:** `npm test` passed all 48 tests. The summariser tests check measured-speed counts, missing measurements and completed-plus-interrupted denominators. Overlay tests check the displayed wording for sparse and zero-measurement catches, returns and navigation-only rows. `git diff --check` passed. No collection fields were added.
- **Still open:** This is local report evidence only. The private report was not opened in a browser, and nothing was published or used to establish a staging baseline. Historical reports remain covered by the passing local summariser and Worker tests.
- **Needs Michael:** Nothing blocks this brief. Existing private-report and physical-device checks remain separate.
- **Next useful action:** Review the built report when the local change is in use; verify published counts only in an authorised staging session.

## 19 December 2026 - Preserved unfinished scroll report work for recovery - Codex

- **Changed:** At Michael's request, inspected and preserved the five unfinished files from brief #622 as a clearly labelled work-in-progress change. They add pre-catch measurement counts, return denominators, synthetic demo rows and related tests. The brief remains unfinished; this is not acceptance or a release.
- **Checked how:** `npm test` reproduced 45 passing and three failing checks out of 48. Failures are the return wording assertion in `test/overlay.test.mjs`, the new sparse-catcher overlay assertion, and the completed-count expectation in `test/pace.test.mjs`. No failure was hidden or skipped. `git diff --check` passed. Runner log confirms shift #61 ended at 07:32 and no job was running at the latest restart.
- **Handoff:** The saved #622 work is known incomplete. Resume it explicitly before relying on the full suite as a passing baseline. Other briefs should preserve this saved work and identify their own changed files; its presence is no longer an unknown working-tree edit. No deployment or push. The Boss connection exposes no un-park operation; checking the interface separately.

## 19 December 2026 - Completed linked-journey research and synthetic demo - Codex (night shift)

- **Changed (R-012):** Added a separate synthetic page for Work → Estimate → confirmed enquiry and documented what page totals can and cannot establish. The recommendation is to narrow any future measure to one tab-level completion count and keep real collection parked until visitor choice and retention are decided.
- **Browser storage and upload contract:** The prototype stores only Work/Estimate flags, start time, one-completion state and a withdrawal flag in tab storage, with a fixed 30-minute expiry. Its mock upload display shows only the fixed event label and count; it sends no network request. A real implementation would need a short-lived upload receipt for safe retries, and an explicit retention decision for daily totals.
- **Checked how:** Opened the synthetic file directly in signed-in Chrome. Work → Estimate → fake confirmation showed one completion; backtracking and a second confirmation left the count at one. Direct Estimate entry and an expired marker produced no completion. Withdrawal cleared the marker and blocked further demo events. Opening Estimate in a new tab showed no inherited marker.
- **Runnable route:** With the demo server available, `/journey-demo` is served only in demo mode. `npm run demo` could not bind `127.0.0.1:4173` in this sandbox (`EPERM`); Chrome verified the same page directly from `demo/journey.html` instead. No tests were run.
- **Webflow audits:** Read-only staging performance audit returned two existing render-blocking scripts: `arrive.min.js` in site head (high) and `mwp-estimate.min.js` on Estimate (low). Invalid saved-style audit returned zero findings. No page-settings or accessibility audit was run because no Webflow page changed. Findings are audit results, not speed or accessibility verification.
- **Webflow changes:** None. No snapshots, publish, or tracker changes. The five pre-existing edits in `demo/seed.mjs`, `public/maps.js`, `public/pace.js`, `test/overlay.test.mjs` and `test/pace.test.mjs` remain untouched.
- **Still open:** Michael's product decision on visitor choice and retention is needed before any real journey collection. The fake upload display is not backend or staging evidence. This does not establish people-level journeys; shared devices and multiple tabs remain ambiguous.
- **Needs Michael:** Nothing blocks this research brief. Any real implementation needs a separate approved scope, visitor-choice decision and retention decision.
- **Next useful action:** Keep this as research. If the conversion question is important enough to collect, open a separate implementation brief after deciding the visitor choice and retention period.

## 19 December 2026 - Prepared larger Night Shift proposals - Codex

- **Changed:** Prepared 18 copy-paste job proposals in chat at Michael's request. The first three consolidate existing release, report and pacing-baseline work; the others propose collection reliability, report improvements, reusable installs, Boss integration, operational preparation and bounded research. No implementation or deployment was performed.
- **Checked how:** Read SCOPE, ROADMAP, DECISIONS, README, QA and the latest STATUS entries; checked the clean starting working tree and history through `34817ec`. Boss lists briefs #599–#602 and #618 as taken. Those listings are not evidence of completed work.
- **Still open:** The performance release remains unverified by this session. Private report access, physical devices and an explicitly approved enquiry recipient remain separate requirements. Michael's answer on #618 expressed confusion about choosing a recipient; it does not establish a specific approved inbox.
- **Needs Michael:** Nothing blocks drafting. Selecting a proposed extension authorises a separate implementation session; the existing live-collection and linked-data decisions remain open.
- **Handoff:** Proposals are in this chat for copying, not queued in Boss. New extensions have no new roadmap IDs yet. Record their scope and dependencies when selected; do not treat this list as acceptance or deployment approval. No commit or push made.

## 18 December 2026 - Checked the published tracking hooks on staging (#598) - Claude (night shift)

- **Changed:** Nothing. No Webflow edits, no publish, no code change, so no snapshot was taken and no tests were run.
- **Published code read through Webflow MCP:** The site footer loader is unchanged and matches the install snippet. It is restricted to the staging origin and the `/` and `/estimate` paths. It loads `maps.js`, calls `setCollectionEnabled(true)` only when `mwp-maps-test` is in the query, then appends `staging.js`. Home footer loads `home.min.js` at `5efd79b`; Estimate loads estimate tool v4.6.3. Site scripts registered: MWPPerf 0.6.7 and LocalDev 1.0.0. The loader starts after `maps.js` loads, so it still misses very early activity (known, see 7 December note).
- **Browser checks (Chrome, 1709px wide, staging):** Ordinary Home load fetched `maps.js` and `staging.js`, with no `/v1/collect` request. Opted-in Home (`?mwp-maps-test`): menu jump to Work landed at the section (top offset -3px) and the collector returned 204 to two writes. Fresh load of `/?mwp-maps-test#portfolio` (delayed anchor) landed at offset 0 and gave three 204 writes. Opted-in Estimate: two completed steps gave 204 writes (three at load, two after the steps). Enquiry not sent.
- **Not checked:** Stored counts (the Cloudflare database tool was denied in this session, and the private report asks for a PIN or passcode that I did not enter). The preview click and desktop scroll catcher were not separately exercised, and the request bodies are not visible, so I cannot say which event each write carried. Ordinary-visit collection-off was seen on page load only, not after interactions.
- **Audits:** Invalid-styles audit: 0 problems. Performance audit: `arrive.min.js` in the site head has no defer/async (high), and `mwp-estimate.min.js` on Estimate has none (low). Both are existing and not caused by this brief; `arrive.min.js` must stay synchronous because `pagereveal` fires early. Page-settings and accessibility audits not run because no page changed.
- **Regressions found:** None confirmed.
- **Needs Michael:** Unlock the private Home and Estimate reports (`?mwp-maps`) so a later run can compare stored counts, or allow the database tool.

## 17 December 2026 - Read the published tracking install - Codex (night shift)

- **Changed:** No Webflow or tracker changes. Read the published Home and Estimate HTML through Chrome's page-source view.
- **Published source:** Both pages include a footer script restricted to the staging hostname and the Home and Estimate paths. It loads the maps script, enables collection only when the test query flag is present, then adds the staging adapter after the maps script loads. The Home source references `site.min.js` at `e58900a` and `home.min.js` at `5efd79b`; Estimate references the same site bundle and `mwp-estimate.min.js` v4.6.3. The Home HTML reports a publication time of 17 December 2026 at 20:25 UTC.
- **Checked how:** Chrome showed the published Home page and both page-source views. This confirms the current HTML and script references, not that the referenced bundles executed or that a visitor action reached storage.
- **Still open:** I could not exercise the preview, desktop catcher, menu jump, delayed anchor landing or Estimate steps, and I could not compare stored counts. The browser switched to a Cloudflare sign-in tab while I was opening the Home bundle; Webflow MCP read tools were not available in this session. I have not confirmed runtime collection-off on an ordinary visit.
- **Needs Michael:** Restore Chrome and Webflow MCP access for brief #598 so a fresh session can repeat the published interactions and inspect stored counts.
- **Next useful action:** Reopen brief #598 with Chrome and Webflow MCP available, then verify each action and its saved count separately.
- **Handoff:** No Webflow edits were made, so no before or after snapshot was created. No tests were run because no code changed. The local source and previous staging evidence are not substitutes for this session's missing published interaction and count checks.

## 17 December 2026 - Clarified the design goal of scroll tracking - Codex

- **Changed:** The [roadmap summary](ROADMAP.md#what-remains) and [scroll pacing item](ROADMAP.md#r-006--measure-how-quickly-people-scroll-through-animated-sections) now explain how scroll and performance measurements will inform animation scroll depth and desktop catcher strength (R-006, R-018).
- **Checked how:** Reviewed the wording against the scroll pacing measures and the MWPPerf reporting contract. `git diff --check` passed.
- **Still open:** Deploy the performance update to staging and confirm the saved counts and report display. The [existing report and device checks](ROADMAP.md#checks-and-decisions-for-michael) are still open.

## 9 December 2026 - Clarified remaining work - Codex

- **Changed:** Added a [remaining-work summary](ROADMAP.md#what-remains) and linked it from the README. It separates the Boss reporting proposal and conditional live-site controls from release checks and optional journeys/replay research.
- **Recommended order:** Verify the performance update and outstanding checks on staging, then build the Boss view when requested, then settle and implement live visitor choice before public rollout. This records a recommendation, not approval to build or deploy the next stage.
- **Checked how:** Compared the summary with R-003/R-004, R-006/R-007 and R-012 through R-019, the current status and the earlier test evidence. `git diff --check` passed. Documentation-only follow-up; code tests were not rerun and no new live checks occurred.
- **Still open:** The performance update is still local. Private report/PIN, real-phone, iPad Air 2 and safe Estimate-delivery checks remain open. Boss implementation remains proposed; acceptance is unchanged.
- **Needs Michael:** No new blocking question. Existing owner checks remain.
- **Handoff:** Earlier code and document changes remain intact and uncommitted. No Boss files, tasks, deployment or acceptance were changed by this follow-up.

## 9 December 2026 - Added performance settings and proposed reporting in Boss - Codex

- **Changed:** The private report can now show the site's high/mid/low selection, configured frame cap, full/Lite mode, reduced-motion preference and broad selection source (R-018, alongside R-006). New scroll results carry those settings. Lite visits have settings counts without pinned-animation timing. A settings change interrupts an unfinished pass. Historical counts keep their original meanings.
- **Outputs:** Updated collector, staging adapter for Home and Estimate, backend page policy and validation, private report table, synthetic demo and checks. The [README](README.md#performance-settings-alongside-scroll-pacing) records the data contract and exact staging checks. The existing Webflow loader needs no change; no database migration is needed.
- **Boss proposal:** Michael chose “Add tracking and propose the Boss integration”. The [proposal](README.md#proposed-boss-reporting-integration) puts Website behaviour under Reports, with project links, private server access and the existing Cloudflare counts as its source (R-019). Boss was inspected at `ccd6a7a` and left unchanged.
- **Checked locally:** `npm test` passed all 42 tests. New checks cover collection-off, discarded counts, settings changes, Lite exclusion, historical report compatibility, backend bounds and report rendering/filter clearing. `git diff --check` passed. Wrangler's deployment dry run built the Worker and assets successfully; its attempt to write a diagnostic log outside the workspace was denied. This did not deploy anything.
- **Source checked:** MWPPerf's local `src/perf/perf.js` at website repo HEAD `6f9fe9b`. This is evidence of the exposed settings contract, not a check of the published script. No hardware details, raw reason text or visitor identifiers are uploaded, and no extra frame-sampling loop was added. Caps describe configured limits, not measured frame rate; selected Lite does not establish stylesheet-load success.
- **Still open:** Not deployed. Not checked: hosted writes and matching report counts for this update, visual browser layout, or physical-device overhead. Existing private-report/PIN, phone, iPad Air 2 and safe Estimate-delivery checks remain open. Settings rows can overlap after a change and cannot be summed as unique visitors. Live collection remains R-004; journeys and replay remain research.
- **Needs Michael:** No new blocking decision. Acceptance remains pending. Existing owner checks still apply after release.
- **Next useful action:** Deploy the Worker and rebuilt assets together, verify high/mid/Lite counts on staging, then implement the Boss view if requested.
- **Handoff:** Work remains uncommitted in this repo. The pre-existing 7 December STATUS edits were retained. Read R-018/R-019 and the README contract first. No Boss or MWP site files were edited, no Webflow publication or Git push occurred, and no tasks or acceptance changed.

## 7 December 2026 - Checked dependencies for the site's bundle migration - Codex

- **Changed:** Recorded the integration handoff for Michael's move to jsDelivr (R-003, R-004, R-006, R-008). No tracker, loader, site code or deployment changed.
- **Outputs:** The chat lists the preview call, magnet catch event, Home navigation jump event and existing Estimate view event, with their payloads and source references. The navigation hook is already part of the contract; no menu-wipe or page-wipe event is currently consumed.
- **Follow-up clarification:** Automatic menu labelling and menu-state observation run on Home only (`webflow/staging.js:7`). Estimate's backend policy has no menu labels or `menu-open` state (`webflow/sites.example.json:111`). The reported Estimate rewrite from `#about` to `/#about` therefore does not break existing automatic menu tracking there: that coverage is absent already. The earlier handoff should have stated the Home-only scope. The rewrite and duplicate Estimate script removal were not independently verified. Adding Estimate menu coverage would require both adapter and backend policy changes, separately from the bundle migration.
- **Checked how:** Read the current collector, pacing module, staging adapter, install snippets and Worker allowlist at `f723cb1`. The working tree was clean before this note. Optional calls and custom events do not queue early activity. The adapter needs existing markup and attaches its observers once. Its Estimate progress observer tolerates late progress initialisation, but not an absent root at startup.
- **Still open:** Not checked: current hosted script contents or a migrated browser session. Read-only requests failed because this environment could not resolve the staging and Worker hostnames. No code changed, so tests were not rerun. Existing private-report and physical-device checks remain open.
- **Needs Michael:** No new blocking question. Live collection remains the separate planned decision in R-004; changing the hostname alone is insufficient.
- **Next useful action:** Preserve the three staging instrumentation hooks and Estimate's existing view event while moving the site code. Keep the current inline loader. If complete startup measurement is required, add explicit adapter readiness coordination as separate work; optional chaining only prevents errors.

## 3 December 2026 - Verified staging journeys and the second-site pilot - Codex

- **Webflow staging:** An opted-in Work visit recorded one click and preview. The ordinary visit added neither. The six-step Estimate run recorded one advance per completed step despite a backtrack, and blocked the empty enquiry. The steady and fast desktop passes produced distinct entry-speed bands across all three pacing beats. A direct link at phone width landed at the configured offset.
- **Isolated hosted QA (R-007 to R-011):** The separate fixture verified failed and successful enquiry responses, friction counts, and fixed-answer feedback. Two HTTPS origins shared the collector and QA database and returned distinct reports. Cross-site passcodes and PIN sessions were rejected. The hosted overlay passed Refresh, date and breakpoint filters, component-state grouping and the scroll alignment check.
- **Evidence:** The [QA record](QA.md) lists the observed counts, both hosted fixture links and how to repeat the checks. The Webflow build still serves `21cadd06-6251-409e-b0b3-7eb1ef16798c`.
- **Needs Michael:** Added the [private report and PIN check](ROADMAP.md#r-014--unlock-the-staging-reports-and-check-pin-pairing), [physical phone check](ROADMAP.md#r-015--check-touch-tracking-on-real-phones), [iPad Air 2 comparison](ROADMAP.md#r-016--compare-scroll-performance-on-the-ipad-air-2) and [published Estimate test recipient](ROADMAP.md#r-017--agree-a-safe-recipient-for-one-staging-estimate-enquiry) to the roadmap at Michael's request.

## 3 December 2026 - Verified navigation jump counts on staging - Codex

- **Deployed:** Michael deployed Worker `21cadd06-6251-409e-b0b3-7eb1ef16798c` at 01:18 UTC. Cloudflare listed it at 100% traffic. Both hosted scripts matched the build from `c006950` byte for byte. The report API returned `401 Passcode required` without credentials.
- **Navigation (R-006):** Started with no desktop pacing rows that day. In one opted-in Chrome visit at 2044 CSS pixels, I jumped to Work and back to Home through the menu, then scrolled manually. D1 recorded exactly one navigation count each for the Folio wall exit, intro text and logo marquee. There were no dwell, speed or return rows in the navigation group. The same visit also recorded one separate manual Folio wall pass with an entry-speed sample.
- **Still open:** Check those counts in the unlocked report and on physical devices. The live delayed hash landing was not exercised in this browser check.

## 3 December 2026 - Separated navigation jumps from manual pacing - Codex

- **Changed (R-006):** A menu jump now has its own count in the pacing report. It leaves the first full manual pass available, even when both happen on the same page load. A backward menu jump contributes no quick return. The database still stores only event counts.
- **Webflow:** Published the [Home navigation hook](webflow/home-navigation-hook.js) to staging at 00:09 UTC. It signals both menu and delayed hash landings just before the existing scroll call. I verified both placements in the published markup and confirmed that the desktop magnet hook is still present. The Webflow backup list shows `Before navigation jump reporting` and `After navigation jump reporting`.
- **Checked:** In desktop Chrome, Work landed at its section and Home returned to the top with the old hash cleared. All 36 tests passed, including collection off, first full manual pass after a jump, backward jumps, overlay output and backend validation. The Worker dry run passed.
- **Still open:** Wrangler could not authenticate from this session. The hosted Worker still needs the update before the browser's new navigation signal can create a count. Then check the hosted count against an actual jump. This workspace records the hook and its insertion points. The full Home head snapshot in the separate website repo still needs mirroring.

## 2 December 2026 - Verified desktop scroll catches and quick returns - Codex

- **Published:** The 19:09 UTC Webflow staging publish contains the magnet hook before the desktop glide starts. The saved footer and published homepage agree. The Worker remains on `549483bd-92c7-4526-a34e-342e2249e217`.
- **Catch (R-006):** In desktop Chrome at 2044 CSS pixels, a downward scroll settled at the intro's snap point. Continuing through the section added one catch-tagged completed pass and one incoming-speed sample for each of the intro text and logo marquee. The Folio wall exit was recorded separately as a normal pass.
- **Opt-in and return:** An ordinary staging visit scrolled past the intro without increasing either catch count. A second opted-in run reversed just after passing the intro. That added one quick return to each beat, with its catch-tagged pass and incoming speed.
- **Still open:** Read the live report with the saved PIN or passcode, compare steady and fast phone swipes and A/B the iPad Air 2 with the [published frame probe](README.md#check-pacing-on-physical-devices). These checks used the database rather than the unlocked report. The separate navigation-jump signal is supported by the collector and still needs wiring into the site's menu landings.

## 2 December 2026 - Verified the updated Worker and mouse menu tracking - Codex

- **Deployed:** Michael deployed Worker version `549483bd-92c7-4526-a34e-342e2249e217` at 19:06 UTC. Cloudflare listed it at 100% traffic. The hosted collector and staging adapter matched the assets built from `dfc2d12` byte for byte. The report API returned `401 Passcode required` without credentials.
- **Mouse (R-008, R-009):** In Chrome at desktop width, I opened the menu on the [Home test page](https://madewithpixels-dev.webflow.io/?mwp-maps-test) and clicked Estimate. D1 showed exactly one additional menu toggle, one ordinary Estimate link click and one click scoped to the open menu. The working toggle added no failed-response event.
- **Scroll pacing (R-006):** The updated report assets are live. The published homepage footer still has the original catch branch. The [hook](README.md#configure-a-scroll-beat) needs to be added there and published to staging before desktop catches can be checked. The unlocked hosted report and physical-device timing are still pending.

## 2 December 2026 - Improved pacing comparisons and tested a reusable install - Codex

- **Pacing (R-006):** The report shows short exposures as a share of completed passes, then breaks that share down by entry speed. Beats with a measurable gap between slow and fast scrollers rise to the top. The catch hook now uses the published magnet's start, destination and approach speed. It marks beats entered during the glide, including those before the landing point. The [hook and report guide](README.md#configure-a-scroll-beat) gives the exact footer location. The hook has been checked against the published footer and still needs applying on staging.
- **Menu (R-008, R-009):** A keyboard test on published Home opened the menu and followed its Estimate link. D1 showed one menu-toggle click with no failure count, one Estimate link click and one link click in the open-menu state. A mouse trial produced no saved rows. The new adapter suppresses dwell on the menu and its links because the backend rejects dwell for those labels. Verify the mouse path after deploying the updated scripts.
- **Reusable setup (R-011):** The install snippet can enable tagged scroll depth, pacing and feedback. Chrome confirmed that one local static site saved a named click, a pacing pass and one feedback answer, while a second local site reported zero activity and rejected the first site's passcode. The second site opened with its own passcode. Both used the same script and backend. A second hosted target still needs choosing.
- **Checked:** The seeded Chrome demo showed 21 short exposures out of 77 passes and an entry spread of at least 3 screens per second. All 32 automated checks passed, including the same report, pre-catch speed, Lite mode and per-site isolation. The Worker dry run passed.
- **Still open:** Actual magnet catches, the updated mouse path, the unlocked hosted report, physical touch and frame timing. The current staged Worker version is `d9cd61bd-4267-409d-a66e-8df23b125433`.

## 2 December 2026 - Deployed and verified the new staging collector - Codex

- **Deployed:** Michael deployed Worker version `d9cd61bd-4267-409d-a66e-8df23b125433`. The hosted collector and staging adapter hashes match the local assets. A read-only D1 query confirmed that `reader_devices` and `totals` exist. The hosted report API returned `401 Passcode required` without credentials.
- **Release guide:** The [staging checklist](README.md#verify-an-existing-staging-release) covers Work, pacing, Estimate, PIN unlock and phone checks for subsequent releases.
- **Work and scroll depth:** Chrome recorded one Farmer Norton click after seeing Work. D1 showed one Work exposure, one click after exposure and two measured scroll-depth loads across the two opted-in Home visits. Repeating the same Farmer Norton click on an ordinary staging visit did not add a click or measured load.
- **Scroll pacing:** A controlled desktop pass recorded one completed passage through each of the Folio wall exit, intro text and logo marquee (R-006). This checked the geometry-based measurements and upload. The desktop magnet signal and physical-phone timing remain open.
- **Estimate:** A controlled run reached Step 3 after advancing once from each of Steps 1 and 2. D1 recorded one Next click in each of those component states. No enquiry was submitted during the test. The unlocked report and PIN still need the reader passcode.
- **Local browser:** Chrome unlocked the seeded demo and displayed the new scroll depth, section reach, pacing, friction, feedback and Estimate reports. The 27 automated checks passed before the staging release.

## 2 December 2026 - Mapped the three homepage pacing measurements - Codex

- **Changed:** The staging adapter now derives the Folio wall exit, intro text and logo marquee from the page layout (R-006). Existing custom beat labels can override the defaults. A magnet catch applies to beats containing its destination, and an intentional navigation jump is kept separate from a visitor scrolling back.
- **Checked on staging:** Chrome confirmed the Folio wall uses a sticky stage at 2044 px and 390 px. The intro stage was sticky at 2044 px and relative at 390 px. The logo mask sits within that stage. These checks established the geometry for the new measurements. They did not exercise the new collector on the published site.
- **Checked locally:** All 27 tests passed, including stable desktop and phone bounds, a custom ScrollTrigger override, a catch after entering a beat, and an intentional jump. The Worker deployment dry run passed. [Adapter checks](test/staging.test.mjs), [pacing checks](test/pace.test.mjs).
- **At the time:** Cloudflare's API responded, but Wrangler had no usable Cloudflare credentials. Michael deployed the Worker later that day. The [setup guide](README.md#configure-a-scroll-beat) gives the site footer hook for the magnet. Apply it after reviewing the current footer and taking a backup, then check hosted totals and device timing. Intro exposure measures viewport geometry, and the text reveal during the stagger still needs a visual check.

## 2 December 2026 - Built the next interaction reports - Codex

- **Changed:** Added scroll depth and Work reach, Estimate enquiry outcomes, separate click counts by Estimate step and open menu, and repeat-click and response checks (R-005, R-007 to R-009). Added a fixed-answer feedback demo (R-010) and site-specific reader passcodes (R-011).
- **Changed:** Built the scroll pacing collector and report, including speed and exposure bands, caught approaches, short exposures and quick returns (R-006). The [setup guide](README.md#configure-a-scroll-beat) describes the beat labels and the event that reports a catch from MWP.
- **Checked locally:** All 23 automated tests passed. They cover the collector, report rendering, Estimate outcomes, pacing bands, site access and the Worker database writes. The Worker deployment dry run passed. [Test suite](test/).
- **Checked on staging:** Chrome confirmed the Work section, Estimate's six steps and separate success and failure messages, and an open navigation panel whose trigger changes state. The Webflow footer contains the existing maps loader and scroll magnet.
- **At the time:** The new Worker was still local. That session could not resolve `api.cloudflare.com` or start the demo's listening port. The release entry above records the subsequent deployment and browser checks.
- **Still open:** Confirm the MWP beat boundaries, connect the catch signal and check the pacing report and frame timing on real devices. Choose a second site for client install testing. Linked journeys and replay remain research (R-012 and R-013), with a separate decision about visitor data before either is enabled.
- **Git:** The changes are in the working tree. This session's permissions give read-only access to Git metadata.

## 2 December 2026 - Added scroll pacing and the next analytics features to the roadmap - Codex

- **Changed:** Added scroll depth and section exposure (R-005), animation pacing (R-006) and confirmed Estimate enquiries (R-007) as the first additions. The [roadmap](ROADMAP.md) also covers component-state maps, repeated and unresponsive clicks, a feedback question, a reusable install, and research into cross-page journeys and replay (R-008 to R-013). Updated the [scope](SCOPE.md) to record the later releases.
- **Checked how:** Read the MWP pacing measurements, roadmap and scroll magnet decision. The measurements describe scroll distances at desktop and phone widths. Michael confirmed that Claude did not build scroll tracking. The new pacing item cites the MWP notes and starts with the intro, Folio wall exit and logo marquee.
- **Still open:** Decide how visitors can control live collection and agree the privacy wording before turning it on (R-004).

## 1 December 2026 - Built the report PIN keypad - Codex

- The keypad is ready for staging. Unlock with the existing passcode to set and confirm a PIN on that browser. The same passcode can be used to replace a PIN or recover a locked pairing.
- Local tests exercise keypad setup and confirmation, re-opening a paired browser, reset, session expiry, and parallel attempt limits against the D1 schema.
- The staged Worker needs the migration and deployment commands in [README.md](README.md#use-a-pin-on-a-paired-browser). The published overlay can then be checked with a PIN Michael sets himself.

## 1 December 2026 - Deployed the staged tracking fixes - Codex

- Michael deployed the Estimate load-order, collection toggle and report refresh fixes. Wrangler recorded Worker version `9b372473` at 23:43.
- A fresh visit to the [staging Estimate overlay](https://madewithpixels-dev.webflow.io/estimate?mwp-maps) loaded both Worker scripts and identified Features as the final step. The report was locked in that tab, so the new refresh behaviour is verified by the local regression test.

## 1 December 2026 - Fixed collection and report refresh edge cases - Codex

- Switching collection off discards unsent activity. Switching it back on counts newly repeated movements and Estimate actions once, while keeping the counts previously submitted from the same page.
- The report stays visible while Refresh runs. If Refresh fails, the overlay says it is showing the last report. Changing the date range or breakpoint clears the previous report as it loads the selected one.
- Regression tests reproduced both issues before the fixes. All eleven tests and the Worker deployment dry run passed. The changes are ready for staging deployment.

## 1 December 2026 - Fixed Estimate tracking when Webflow loads late - Codex

- Estimate tracking now waits for a valid progress value before starting a run. It still records the first step when Webflow initialises and advances before the browser delivers its change notifications.
- All ten tests passed, including the new load-order case. The change is ready for a staging Worker deploy.

## 1 December 2026 - Matched the roadmap to Boss - Codex

- Verified the four existing tasks in [Webflow Heat and Click Maps](https://boss.madewithpixels.workers.dev/projects/1235623) and recorded their IDs on R-001 through R-004 in `ROADMAP.md`.

## 1 December 2026 - Confirmed the report update on staging - Codex

- **Changed:** Michael deployed the updated Worker assets.
- **Checked how:** A fresh Chrome visit to the [Estimate overlay](https://madewithpixels-dev.webflow.io/estimate?mwp-maps) loaded both Worker scripts. The report panel contained Refresh and the Estimate adapter identified Features as the final step. The overlay was locked in that tab. The local overlay test covers the Refresh action and rendered final-step row.
- **Still open:** Exercise the updated controls in an unlocked staging report. Physical touch and alignment in a published mobile report also remain open.

## 1 December 2026 - Ran controlled staging checks and improved report controls - Codex

- **Work:** An ordinary visit and keyboard activation kept the report at one measured Desktop load. In test tabs, keyboard Enter on Farmer Norton and a mouse click on Shepherd Machinery each produced a one-click badge. The mouse click also coloured a map cell, and the map and badge followed the Work section as it scrolled.
- **Phone width:** At 408 CSS pixels in Chrome, the Halstead Glass click opened its project. A read-only query in the deployed D1 database found one named Halstead Glass click and one Work map cell click in the mobile bucket. Chrome zoom was restored afterwards.
- **Estimate:** A second full run raised the reached count on Features from one to two. The published sixth step displays the estimate and contact form inline. In another run, I answered the first question, advanced, went Back, answered again and advanced again. The hosted report increased the first question's advance count and the second question's reach count by one each. The contact form was left untouched.
- **Changed:** The overlay now has Refresh. The inline Estimate labels Features as the final step when it has zero advances. Existing historical advance counts still display as numbers.
- **Checked how:** All ten tests passed, including local resize, touch coordinates, Refresh and both Estimate layouts. Wrangler's deployment dry run passed. The deploy could not resolve Cloudflare's API host from this session, so the live overlay still runs the previous assets.
- **Still open:** Verify the updated overlay on staging after a Worker deploy. Physical touch and visual alignment in an unlocked mobile report still need browser or device checks.

## 1 December 2026 - Observed Estimate clicks and step counts on staging - Codex

- **Checked how:** Michael's desktop Chrome screenshot showed one measured page load in the [Estimate overlay](https://madewithpixels-dev.webflow.io/estimate?mwp-maps). One run reached all six questions. The first five each recorded one advance. Features recorded zero advances in this report.
- **Click count:** Both visible Next buttons showed five clicks. They share the same action label, so the overlay repeats the same total at both controls. The colour map shows where clicks occurred across the Estimate page, including clicks from different steps.
- **Still open:** Check the result or booking route separately. Also verify Work clicks, keyboard and touch activation, map placement on scroll and resize, and collection state on ordinary visits.

## 1 December 2026 - Observed Work heatmaps on staging - Codex

- **Changed:** The heatmap is running on the published Webflow staging subdomain (R-003).
- **Checked how:** Michael's desktop Chrome screenshots showed one measured page load in the private overlay. Movement highlighted the cells reached during that load. Hover showed coloured cells and separate badges with project preview counts. The overlay also showed collection paused in the reader tab.
- **Still open:** Verify click counts, keyboard and touch activation, map placement on scroll and resize, estimate reaches and advances, and the collection state on an ordinary staging visit.
- **Next useful action:** Use the [Work test page](https://madewithpixels-dev.webflow.io/?mwp-maps-test#portfolio) and the [Estimate test page](https://madewithpixels-dev.webflow.io/estimate?mwp-maps-test) to generate known actions. Compare them with the reports in a separate tab.

## 1 December 2026 - Saved the staging heatmap in Webflow - Codex

- **Changed:** The Work and Estimate pages can load the heatmap from Cloudflare once the Webflow staging site is published (R-003).
- **Outputs:** The Webflow site footer contains the staging loader and a call from the portfolio preview when the image appears.
- **Checked how:** Read back the complete saved footer and matched it to the intended update. The loader checks the staging hostname and enables collection only with the test URL flag.
- **Still open:** Publication to Webflow staging and a browser test from interaction to report.
- **Next useful action:** After publication, use the [Work test page](https://madewithpixels-dev.webflow.io/?mwp-maps-test#portfolio), the [Estimate test page](https://madewithpixels-dev.webflow.io/estimate?mwp-maps-test) and the [private overlay](https://madewithpixels-dev.webflow.io/?mwp-maps).

## 1 December 2026 - Established the project baseline - Codex

- **Changed:** The local prototype covers clicks, pointer movement, previews and estimate progress (R-001). Cloudflare now hosts the report API (R-002).
- **Outputs:** The [staging snippet](webflow/install.html) points to the deployed Worker. The [preview hook](webflow/folio-preview-hook.js) and install steps are in the repo (R-003).
- **Checked how:** All nine tests passed with `npm test` on 1 December 2026. Wrangler's deployment log recorded the Worker deployment. The live report endpoint responded “Passcode required”, confirming the route is reachable and asks for the secret.
- **Still open:** The Webflow footer was inspected read-only. The loader and hook still need applying and publishing. A complete write to hosted D1 and the resulting private report still need a staging test.
- **Next useful action:** Follow the [staging checklist](README.md#madewithpixels-staging). Test on [the Work section](https://madewithpixels-dev.webflow.io/?mwp-maps-test#portfolio) and [the estimate page](https://madewithpixels-dev.webflow.io/estimate?mwp-maps-test). Open [the private overlay](https://madewithpixels-dev.webflow.io/?mwp-maps) in a separate tab.

### Environment note

Wrangler deployed from Michael's Terminal. Codex's Cloudflare account connection is pending. Its sandbox could not reach npm to install the Cloudflare skills or write `~/.codex/config.toml` to register the server. The [Cloudflare Codex setup](https://developers.cloudflare.com/agent-setup/prompt.md#codex) is independent of the staging install.

## 19 December 2026 - Checked performance settings through the local report path - Codex (night shift)

- **Changed (R-018, R-006):** Added a local end-to-end regression in `test/worker.test.mjs`. It uses the browser collector, Home and Estimate staging page policies, the Worker, the SQLite-backed D1 adapter and the pacing report summariser.
- **Checked how:** `npm test` passed all 43 tests. The regression checks saved totals against report results for high, mid, Lite and missing settings on both pages; a high-to-mid settings change; an ordinary collection-off visit; a repeated upload; and a historical pacing row. Replaying a batch leaves the saved and reported rows unchanged. Lite creates no pacing rows. The historical row still summarises as `pointer · high` with seven completed passes. Existing collector and pacing checks cover the interrupted-pass behaviour and Lite's pinned timing exclusion.
- **Still open:** This is local test evidence only. No hosted Worker, private report, Webflow page or physical device was checked. Acceptance remains pending, and the existing staging checks remain open.
- **Needs Michael:** Nothing new for this local regression.
- **Next useful action:** Release and verify the performance update through the existing staging checklist when authorised.

## 19 December 2026 - Rechecked private report usability access - Codex (night shift)

- **Changed:** No report code or Webflow content. The same usability brief remains blocked; existing working-tree edits were left untouched.
- **Local evidence:** `npm run demo` still fails to listen on `127.0.0.1:4173` with `EPERM`. `npm test` ran against the existing worktree and failed three pacing-report assertions in `test/overlay.test.mjs` and `test/pace.test.mjs`; these edits predate this session and were not changed.
- **Staging evidence:** Chrome opened `https://madewithpixels-dev.webflow.io/?mwp-maps`; the report showed its six-digit PIN prompt. No PIN was entered. This confirms access remains locked, not that the report UI passed.
- **Not checked:** Local or staging layout, zoom, keyboard operation, request ordering, map alignment, and the visual handling of empty/error results. The local demo could not start and the staging report remained locked.
- **Acceptance:** Pending Michael; no work was delivered for acceptance.
- **Next:** Resume brief #631 when the seeded demo can bind its local address and an authorised report session is available.

## 19 December 2026 - Built the tracker read path for Boss reporting - Codex (night shift)

- **Changed (R-019):** The tracker now accepts a separate secret sent only between servers, limited to the sites named for it. It can read totals, but cannot add counts or pair a browser PIN. Browser access still checks where requests come from, and reports remain private and uncached.
- **Outputs:** Documented the aggregate response and bounded page, layout and 93-day date filters. Added synthetic Home and Estimate examples for historical pacing, performance settings, pacing groups, Estimate outcomes and two sites. Wrote separate future deployment and secret-setup instructions. No secret was created, and no deployment or Webflow change was made.
- **Checked how:** The focused server and Worker tests passed all 12 checks, including allowed reads, missing credentials, an unapproved site, browser-origin refusal, collection and PIN-pairing refusal, empty results, generic storage failure and credential-free logs. `npm test` passed 45 of 48 tests. Three catcher summary assertions still fail in the earlier uncommitted pacing work (`test/overlay.test.mjs` at 159 and 181; `test/pace.test.mjs` at 130); those files were not changed for this brief. `git diff --check` passed.
- **Webflow audit evidence:** On the staging site, the script audit returned two existing render-blocking script findings: `arrive.min.js` in the site head (high) and `mwp-estimate.min.js` on Estimate (low). The invalid-style audit returned zero findings. No page settings or accessibility audits were run because no Webflow page changed. The site-specific instruction search returned no instructions. No Webflow snapshots were needed.
- **Still open:** The Boss report view and signed-in access check are separate work. This endpoint is local only; the Worker has not been deployed and no integration secret has been set. The three existing catcher assertions still fail in the full suite. The private staging report and physical-device checks remain open.
- **Needs Michael:** Nothing for this tracker-side build.
- **Next useful action:** Build the Boss report endpoint and view against this read contract, then release the tracker change and set up the server secret through the approved Switch on process.
- **Handoff:** For the Boss-side report work, start with the read-only API contract in the README and the synthetic report fixture. The endpoint requires a server credential mapped to approved site keys and a request without `Origin`. Leave the unrelated uncommitted pacing/demo changes in this worktree intact; do not deploy or create/rotate secrets under this brief.

## 19 December 2026 - Recovered the private scroll pacing baseline (#626) - Codex (night shift)

- **Different:** The private staging report now opens with the authorised temporary PIN. Its current desktop view covers 13–19 December and reports 10 measured page loads. Scroll depth reached 10% on 5/10 loads, 25% on 4/10, 50% on 4/10, and 75%, 90% and 100% on 1/10 each. These are load counts, not people.
- **Stored controlled groups:** Folio exit v1 has one pointer/high/catch pass: entry speed 3–5 screens/s (one measured; p95 unavailable), median entry 4,000–8,000 px/s, median pre-catch 2–3 screens/s, exposure 750–1,000 ms, distance 1–2 screens, short exposure 0/1, interrupted 0, return 0/1. Logo marquee v1 has one pointer/high/catch pass: entry 1–2 screens/s (one measured; p95 unavailable), median entry 2,000–4,000 px/s, pre-catch 2–3 screens/s, exposure 1,000–2,000 ms, distance 3–5 screens, short exposure 0/1, interrupted 0, return 0/1. Each has one separate navigation-jump page load. No intro-text group was shown in the selected desktop report view.
- **Limit:** The buckets are ranges, not exact speeds or durations. One pass cannot establish a distribution, percentile spread, reliable short-exposure rate or causal animation issue. These controlled records are not visitor behaviour. The overall 10-load scroll-depth totals do not identify who saw or completed a beat. The report view exposed an automatic `perf=high` selection on the named opt-in test page; no forced performance selection was made or compared. Layout and motion subgroup details beyond the visible desktop view were not established.
- **Repeatable recipe:** On the staging home page with `?mwp-maps-test`, keep the viewport/layout fixed and record the exact breakpoint, pointer/touch input, selected MWPPerf tier/mode, beat version and pass count. For each of intro text, Folio wall exit and logo marquee, run repeated steady passes and fast passes through the same tagged interval; separately jump to it by navigation, return across the boundary quickly, and trigger the desktop catch with a deliberate rapid approach. Refresh the private report between rounds. Keep catch, normal, navigation, interrupted and return denominators separate. Repeat each condition enough to reach 10 measured speeds before interpreting p10–p90 separation, and 100 before reading p95; retain exact counts and bucket ranges. Run forced tiers in separate rounds from automatic selection, never combine them. Mark every round as controlled test traffic.
- **Experiments if an issue is demonstrated:** None is demonstrated by these one-pass groups. For any beat with repeated short exposures, independently test (1) a longer animation scroll distance, supported by increased median exposure and lower short-exposure share at comparable entry-speed bands; and (2) stronger desktop catch, supported by lower measured pre-catch speed and increased exposure without a rise in interruptions or quick returns. Change one variable per round and compare the same beat versioned separately. Do not change published settings from this baseline.
- **Webflow changes:** None. No animation settings were changed or published; no snapshot applies. The test page itself loaded with `perf=high`, but this does not establish whether that was automatic or forced by another control. Tabs opened for the report and test were closed.
- **Checked how:** Chrome desktop showed the PIN prompt, unlocked report, the 10-load desktop totals, and expanded the Folio and marquee catch groups. The test URL resolved with `perf=high`. No repeated passes, catches, navigation jumps or returns were performed in this session; no controlled collection was added. No Webflow audits or tests were run because no Webflow changes or code edits were made.
- **Next:** Repeat the recipe with enough controlled observations to distinguish bands and include the intro beat, automatic and forced settings separately. Keep all resulting controlled traffic out of visitor-behaviour claims.

## 19 December 2026 - Resumed staging review for private report usability (#631) - Codex (night shift)

- **Changed:** No code or Webflow content changed. Reopened the authorised staging report in a new Chrome tab, unlocked it, confirmed it displayed 12 measured page loads, and confirmed focus still remained on page content after unlock. Closed only the tab opened for this check.
- **Could not check:** Chrome's desktop controls rejected the browser zoom shortcut (`keyNotFound("-")`). I could not inspect staging at tablet or phone widths in this pass. The local demo remains unavailable at `127.0.0.1:4173` (connection refused). The prior session's zoom-based samples remain documented above, but its evidence does not replace this session's checks.
- **Release:** No publish or release. This session's hard limits permit local repo work only and prohibit deploys and remote changes. The previously committed report improvements remain local and awaiting Michael's push.
- **Webflow audits:** Not rerun because this pass made no Webflow changes. Existing saved-site audit results are recorded in the earlier #631 entry.
- **Next:** Michael can push the already committed local update; a later authorised session can recheck the published report's focus behaviour and responsive layouts. Do not repeat the completed local implementation or tests unless source changes.

## 19 December 2026 - Completed the reusable installation package (#637) - Codex (night shift)

- **Changed (R-011):** Added a reusable guide for installing the shared collector through site configuration and documented page attributes. It explains per-site collection and reader access, how to keep MWP-specific selectors and hooks separate, how to version zones and scroll beats, and how to upgrade or remove an install. The existing responsive demo exercises the generic attributes; the hosted QA pair supplies the two-origin separation example and uses a QA-specific adapter for its simulated Estimate behaviour.
- **Earlier hosted evidence:** The 3 December QA run used the same collector on both authorised fixture origins. Each report showed its own test click and distinct fixed-answer feedback. Cross-site passcodes, a reader from the wrong origin and PIN sessions were rejected. This session did not add hosted test traffic or change the hosted services.
- **Current staging read check:** The named MWP staging Home rendered, and its navigation opened. Estimate loaded at step 1 of 6. The maps overlay then asked for a PIN; following the Chrome instruction, I treated that as a locked report and did not continue. This session made no Webflow edits, published nothing and created no snapshots. MWP behaviour beyond those page-load and menu checks was not tested tonight.
- **Webflow audits:** The saved-site performance audit returned two existing synchronous scripts: site-head `arrive.min.js` (high) and Estimate footer `mwp-estimate.min.js` (low). The saved-style audit returned zero findings. No page settings or accessibility audit was run because no page was changed. These script findings are not load-time measurements.
- **Local checks:** `npm test` passed all 54 tests; `git diff --check` passed. The tests include per-site report access, aggregate collection, fixed-answer feedback, page policy and Worker storage. These checks do not re-run the hosted isolation trial.
- **Still open:** The private MWP report could not be checked because it showed a PIN prompt. Real collection on any client site remains outside this authorised brief. The local browser demo was not started in Chrome; its earlier recorded port bind failure remains the reason.
- **Needs Michael:** Nothing blocks the completed reusable package. The private report review remains a separate staging check.
- **Next useful action:** Review the install guide and reusable example, then use the isolated QA sites for any further hosted trial. Do not install on an existing client site without explicit authorisation.
- **Handoff:** For Codex's next session, read this entry and `INSTALLATION.md` first. The guide and links describe the completed R-011 package. Do not change Webflow or hosted services under this session's local-only limits. The branch is `main`; the pre-existing #634 status entry was retained.

## 19 December 2026 - Rechecked local browser QA prerequisites (#634) - Codex (night shift)

- **Changed:** No implementation or Webflow content. The branch was clean before this check. Brief #634 is taken and remains in progress.
- **Local tests:** `npm test` passed all 54 tests. This confirms the existing collector, report, staging adapter, server and Worker fixture checks; it does not count as a browser-suite run.
- **Browser blocker:** `npm run demo` exits before serving the seeded app with `listen EPERM` on `127.0.0.1:4173`. Chrome still shows connection refused. The installed dependencies include no Playwright or Puppeteer package, and no Chrome executable is available to a local runner. No dependencies were installed.
- **Existing isolated evidence:** [QA.md](QA.md) documents previous disposable QA-site checks for refresh, date/layout filters, map alignment after scroll and resize, response pacing, no-response failure, feedback, component state and Estimate failed-then-confirmed outcomes. That is prior hosted evidence, not a newly run automated browser suite for this brief.
- **Webflow:** No Webflow changes or audits; this brief needs no site edits. No snapshots or publish.
- **Still open:** Build and run the repeatable browser suite against the isolated local backend, including collection off, named/component clicks, scroll reach and pacing, fixed-answer feedback, repeated clicks, slow/absent responses, Estimate validation/failure/retry, report refresh/filters/map alignment, delayed startup, resize and backtracking. Document the hosted QA procedure where access is authorised. Keep all QA data disposable and avoid real enquiry delivery.
- **Next:** Resume once the local demo can bind a port and an installed browser automation runtime is available under the repo's no-install constraint, or when a permitted browser runner is provided. Do not repeat the passing `npm test` baseline unless source changes.
