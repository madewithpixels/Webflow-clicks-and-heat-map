# Webflow Click/Heat Map - Roadmap

**Last updated:** 26 December 2026 - Codex

## What remains

The website and its GA4-only banner are live. The heatmap Worker and 365-day retention index are deployed with public collection off. The maps-enabled banner passed a rehearsal using the published pages and disposable storage. The boss report is built and needs activation. Work state, verification and Michael's acceptance are tracked below.

We’ll use the scroll pacing and performance data (R-006 and R-018) to tune how much scroll distance each scroll-tied animation gets and how strongly the desktop scroll catchers intervene on madewithpixels.

### Remaining builds

- **Private reporting in Boss (R-019):** bring performance settings, scroll pacing, section reach, clicks and Estimate outcomes into one Website behaviour view, with page/date/layout filters and protected access to the existing counts. The report and its access checks are built locally. The scoped reader and Switch on remain open.
- **Live-site collection controls (R-004):** Public switch-on is on hold until Michael is happy with the website and gives the go-ahead. The Home and Estimate scope, privacy wording and budget are approved for that release. [Hold decision](DECISIONS.md#d-008---hold-public-heatmaps-until-the-site-is-ready).
- **Public collection check (R-004):** the twelve public and staging boundary cases passed after cutover and Worker deployment. Public Home and Estimate attempted zero uploads even with the staging test flags. [Verification and retest](docs/r004-visitor-choice.md#staging-switch-and-public-https).

### Release and verification

- **Performance settings (R-018):** staged High and Mid wheel trials separated small and large pre-catch speed bands for all three beats. A 500 ms minimum-glide candidate left exposure in the same buckets at comparable speeds. Lite recorded settings without pinned passes. Reduced-motion and mid-pass interruption checks matched staging D1. Physical-device checks remain open. [Wheel evidence](docs/staging-pacing-baseline.md#published-wheel-and-catcher-comparison).
- **Private reports and PIN pairing (R-014, supporting R-003/R-006):** both reports unlocked, and Estimate advance, Home desktop pacing, and Mobile portrait touch counts matched D1. Chrome downloaded the desktop Home comparison export. Acceptance remains pending. Physical-device coverage is tracked in R-015 and R-016.
- **Physical phones (R-015):** check touch passes and tap placement on the iPhone 15 and a basic Android phone where available.
- **iPad Air 2 (R-016):** compare scrolling with collection off and on, recording the selected performance mode.
- **Published Estimate delivery (R-017, supporting R-007):** one authorised staging enquiry reached Webflow and matched the private report's confirmation count. Michael confirmed receipt of the email. [Submission evidence](QA.md#authorised-staging-estimate-submission).
- **Sunday website release:** The site is live. The public route, form-destination and consent checks passed. LocalDev removal and end-to-end public form delivery remain open. [Cutover checklist](docs/sunday-launch-check.md).

### Optional research

Cross-page journey research (R-012) is complete. Any future Work → Estimate → confirmed enquiry count needs its own scope and approval. Session replay (R-013) remains research. The current release scope covers page-level aggregate counts.

### Recommended order

1. Finish the physical-device checks.
2. Configure the scoped reader, use Switch on and verify the private boss report with staging counts.
3. Once Michael lifts the hold, check the public rollout budget against actual traffic and verify the first stored counts after activation.

This is a recommended sequence, not deployment approval, a queued brief or acceptance.

## First release

### R-001 · Build the tracker, overlay and local demo

**State:** built · **Evidence:** verified (local) · **Acceptance:** n/a (step covered by R-003)  
**Task:** 43612570 in your boss list
**Exit criteria:** Clicks, touch, keyboard, movement, previews and estimate progress produce the intended totals. The overlay places maps and badges over the tracked sections.  
**Evidence links:** [README.md](README.md), [collector tests](test/collector.test.mjs), [overlay tests](test/overlay.test.mjs), [estimate adapter test](test/staging.test.mjs).

### R-002 · Deploy the Cloudflare backend

**State:** built · **Evidence:** verified (live) · **Acceptance:** n/a (step covered by R-003)  
**Task:** 43612571 in your boss list
**Depends on:** R-001  
**Exit criteria:** The Worker deploys with its D1 binding and the report API requires a passcode.  
**Evidence links:** [Report endpoint](https://mwp-interaction-maps.madewithpixels.workers.dev/v1/report) returned “Passcode required” on 1 December 2026. Local [Worker tests](test/worker.test.mjs) checked writes, retry deduplication and receipt cleanup using SQLite. Hosted collection and report totals are part of R-003.

### R-003 · Verify the Work and Estimate heatmaps on Webflow staging

**State:** built · **Evidence:** verified (live) · **Acceptance:** pending

**Task:** 43612572 in your boss list
**Depends on:** R-002  
**Covers:** R-001, R-002  
**Exit criteria:** Publish the staging loader and preview hook to the Webflow subdomain. Verify Work click and preview counts, keyboard or touch activation, map placement on scroll and resize, and one reach and advance per valid Estimate transition. On the current Estimate, Features is the final step and displays the estimate and contact form. Verify ordinary staging visits leave collection off and the report opens with the reader passcode.  
**Evidence links:** Michael's screenshots and the controlled Chrome checks in [STATUS.md](STATUS.md) cover the [Work overlay](https://madewithpixels-dev.webflow.io/?mwp-maps) and [Estimate overlay](https://madewithpixels-dev.webflow.io/estimate?mwp-maps). The [overlay test](test/overlay.test.mjs) checks resize alignment and report refresh.  
**Progress:** Chrome verified a Work preview and click, keyboard navigation, and map placement on scroll and resize. The published Estimate journey reached all six questions at Desktop, Tablet, Mobile landscape and Mobile portrait. Chrome used keyboard activation at Desktop and emulated touch at narrower widths. All valid reaches and advances matched D1. The unlocked report matched measured loads and the final-stage reach in each narrow layout. Ordinary staging visits attempted zero uploads. Physical phones remain tracked under R-015. [Published evidence](QA.md#full-estimate-steps-and-populated-date-comparison).

**Startup readiness:** Local code now holds a bounded queue for opted-in early Home navigation, preview and scroll-motion activity until the tracker adapter loads, and clears it when collection stops or the report opens. Chrome verified the Head loader against a delayed collector and confirmed one stored early preview and one confirmed navigation jump. The current website emitter events remain compatible. The coordinated 25 December staging release then recorded one navigation jump per crossed beat and an early preview in Chrome and D1. A controlled Estimate advance also matched the private report. [Startup release preflight](docs/startup-release.md).

**2 December staging check:** Worker version `d9cd61bd-4267-409d-a66e-8df23b125433` serves the updated assets. The private report opened locked, and the PIN table is present in D1. The hosted PIN unlock and physical-phone checks remain open. [Deployment evidence](STATUS.md).

### R-004 · Decide whether to use the heatmap on the live site

**State:** built · **Evidence:** verified (live) with public collection off · **Acceptance:** pending
**Task:** 43612573 in your boss list
**Depends on:** R-003  
**Exit criteria:** Use the staging results to decide whether to enable collection on the live domain. If approved, agree where it runs, connect the visitor choice, and check traffic and database write costs before enabling it.

**Progress:** Michael chose to tie future live maps to analytics consent and keep daily totals for 365 days. The deployed Worker contains a separate `mwp-live` key, limited to Home and Estimate on the apex and `www`, a consent-loaded adapter and independent indexed expiry. The public allowlist stays off. Replaced only the consent snippets in local copies of the published pages and verified the updated choice and stored counts in Chrome using a disposable database. Account D1 usage, the draft privacy update, and the installation and rollback steps are recorded. [Live candidate](docs/r004-visitor-choice.md#live-candidate).
**Try:** Run the [published-page rehearsal](QA.md#26-december-public-maps-release-rehearsal) to see the new consent choice and a private Estimate report backed by disposable counts.

## Next reports for the MWP site

The first additions are scroll reach on Work, scroll pacing on the Home page and confirmed enquiry outcomes on Estimate. Verify each on staging. Live collection follows the visitor-choice decision in R-004.

### R-005 · Show how far people scroll and which sections they reach

**State:** built · **Evidence:** verified (live) · **Acceptance:** pending

**Depends on:** R-003

**Exit criteria:** The private report shows the share of measured page loads that reach each scroll-depth band and see each tagged section. Start with Work. Show how many loads interacted with a named control after seeing its section. Count exposure and that follow-on interaction once per page load for the rate. Keep date and breakpoint filters and show the underlying counts.

**Progress:** The current controlled Home check moved the visible report from 7/14 to 8/15 for Work reach and from 1/7 to 2/8 for clicks after seeing Work. These are report totals; no separate D1 read was available in this session. [Brief #625 evidence](STATUS.md), [collector checks](test/collector.test.mjs).

### R-006 · Measure how quickly people scroll through animated sections

**State:** in progress · **Evidence:** verified (live) · **Acceptance:** pending

**Depends on:** R-003

**From:** The MWP pacing work measured scroll lengths at desktop and phone widths. Michael confirmed on 2 December that Claude did not build scroll tracking. Build the measurement here using the pacing notes from the MWP site. [MWP measurements (R-042)](https://github.com/madewithpixels/mwp-webflow/blob/c5450bda552335185e6ac7ad0103accec279b86e/STATUS.md#L1244), [site pacing (R-150)](https://github.com/madewithpixels/mwp-webflow/blob/c5450bda552335185e6ac7ad0103accec279b86e/ROADMAP.md#L596), [entry-speed brief (R-161)](https://github.com/madewithpixels/mwp-webflow/blob/c5450bda552335185e6ac7ad0103accec279b86e/ROADMAP.md#L1224), [desktop scroll magnet (D-019)](https://github.com/madewithpixels/mwp-webflow/blob/c5450bda552335185e6ac7ad0103accec279b86e/DECISIONS.md#L123).

- **Design goal.** Use entry speed and time in view to identify animations that may need more or less scroll depth. Use pre-catch speed and time in view on caught passes to compare gentler and stronger desktop catcher settings. Review results by layout, input type and MWPPerf settings when available, then compare the same measures after a pacing change on the MWP site.
- **First sections.** Tag the intro text stagger, the Folio wall exit and the logo marquee where each exists. Give each beat a stable name and define the part where its content is visible. Use the same boundaries for controlled tests and field measurements.
- **What to measure.** Capture entry speed in CSS pixels and viewport heights per second, the scroll distance through the beat, and time spent in its visible interval. Flag navigation jumps and desktop magnet catches, with speed just before the catch as well as at entry. Count a return across the beat boundary shortly after exit. Keep interrupted passes separate and use completed passes for the share under the configurable short-exposure threshold, initially 300 ms.
- **What to report.** Show sample counts, p10/p50/p90 entry speeds and p95 once enough data is available, median exposure time, short-exposure rate by entry-speed band, and returns after exit. Group by breakpoint and broad input type. Use the MWPPerf tier when available. Keep exact viewport width and pixel ratio out of the uploaded data.
- **How to collect.** Use the existing collection switch and configurable page-load sampling. Count speed and duration bands in the browser and batch uploads through the existing Cloudflare backend, including a final flush when the page is hidden or left. Give changed beat boundaries a new version so the report can compare pacing changes. Observe Lenis and cached ScrollTrigger bounds where available. Refresh bounds outside the scroll loop. Keep the sampler passive, avoid a dependency on `scrollend`, and leave pinned-beat sampling off in Lite mode. The module measures scroll behaviour. Pacing changes belong in the MWP site.

**Exit criteria:** Known slow and fast passes, a return and a desktop magnet catch produce the expected counts in the staging report. Compare frame timing with collection on and off on the iPad Air 2. Check touch measurements on the iPhone 15 and a basic Android phone. Ordinary staging visits leave collection off.

**25 December staging check:** The corrected staging collector produced separate steady and fast entry bands with scripted scroll. Eight subsequent High and Mid trials using Chrome wheel events completed caught passes on Folio exit, intro text and logo marquee. D1 matched all expected load and pacing bucket changes. A browser-only 500 ms minimum-glide candidate held the same exposure buckets at comparable catch speeds. The published catcher setting stayed in place. [Baseline and wheel evidence](docs/staging-pacing-baseline.md#published-wheel-and-catcher-comparison).

**Desktop intro review:** The longer pin kept the text and logos on screen longer. At fast input the fully painted heading fit on screen for only 250 ms at 1440 px and 133 ms at 1024 px in the candidate passes. Keep the published setting for now and test completing the text reveal earlier. The physical checks remain open. [Candidate and visual evidence](docs/staging-pacing-baseline.md#visual-review-of-the-longer-pin).

**Earlier reveal experiment:** Shortening the word animation range by 40% and its catch-up time to 250 ms increased fast-pass complete-heading time from 100 to 600 ms at 1440 px and from 0 to 467 ms at 1024 px. The browser-only experiment kept the published intro pin length. The combined candidate is ready for a staging visual review. [Repeats and screenshots recipe](docs/staging-pacing-baseline.md#earlier-desktop-text-reveal).

**Progress:** The staging adapter derives beat boundaries from the published Home layout. The Folio wall uses the last viewport height before its sticky stage releases. The intro tracks text geometry, and the logo marquee tracks the clipped logo mask. Chrome checks at 2044 px and 390 px confirmed that the Folio stayed sticky at both widths and the intro pinned only on desktop. Local checks verify stable boundaries while scrolling, explicit overrides, catches and jumps. The visual review measured the complete heading as a separate check from geometric exposure. [Staging adapter checks](test/staging.test.mjs), [pacing checks](test/pace.test.mjs), [configuration](README.md#configure-a-scroll-beat).

**2 December staging check:** A controlled desktop pass wrote one completed pass per beat to D1. Desktop magnet reporting, tests at varied speeds and physical-device timing remain open. [Deployment evidence](STATUS.md).

**2 December follow-up:** Prepared the catch hook against the current published footer. It shares the magnet's approach speed and identifies beats entered during its glide. The report now ranks separated p10 and p90 bands and shows the share of completed passes with short exposure. The new report was checked in Chrome using seeded data. The catch hook still needs to be installed on Webflow staging and verified there. [Hook and report guide](README.md#configure-a-scroll-beat), [pacing checks](test/pace.test.mjs).

**Desktop catch verified:** Worker version `549483bd-92c7-4526-a34e-342e2249e217` and the published Webflow hook recorded catch-tagged passes and pre-catch speed for the intro text and logo marquee. A second desktop pass and quick reversal added one return for each beat. An ordinary visit left both catch counts unchanged. The unlocked pacing view, physical-device timing and the site's separate navigation-jump signal remain open. [Deployment evidence](STATUS.md), [device test](README.md#check-pacing-on-physical-devices).

**Navigation on 3 December:** Worker `21cadd06-6251-409e-b0b3-7eb1ef16798c` recorded one navigation count for each of the three beats from the Work and Home menu jumps. The same page load recorded a separate manual Folio wall pass. The unlocked report, delayed hash landing and physical-device checks remain open. [Staging checklist](README.md#verify-an-existing-staging-release), [deployment evidence](STATUS.md).

**Staging QA:** Steady and fast desktop passes reached distinct entry-speed bands across all three beats. Chrome at phone width exercised the delayed Testimonials landing and matched the configured offset. The unlocked madewithpixels report and physical-device checks remain open (R-014 to R-016). [QA evidence](QA.md#published-madewithpixels-staging).

### R-007 · Follow the Estimate tool from first question to enquiry

**State:** built · **Evidence:** verified (live) · **Acceptance:** pending

**Depends on:** R-003

**Exit criteria:** The report shows starts, step reaches and advances, validation failures by approved label, and confirmed enquiry submissions. Count a submission only after the form reports success. Show the counts and drop-off at each step. Verify backtracking, repeated attempts and failed submissions on staging. Keep form values out of collection.

**Progress:** The published Estimate runs table shows the verified step counts alongside distinct state clicks. A rehearsal checked all six questions, backtracking, blank validation, a simulated failure and a simulated successful retry. One authorised real staging test then reached the success page and added exactly one enquiry attempt and one confirmation to D1 and the private report. Notification delivery remains open. [Submission and report evidence](QA.md#authorised-staging-estimate-submission).

**Late markup:** The staging adapter waits up to ten seconds for the Estimate root, progress marker and stages, then attaches once or disconnects. Tests cover delayed markup, repeated startup, delayed tracker load and collection changes. The current installation passed the published audit at four layout widths. [Installation audit](INSTALLATION.md#audit-the-published-madewithpixels-install).

**2 December staging check:** D1 confirmed one advance each from Steps 1 and 2 and one reach of Step 3. This test stopped before the enquiry form. [Deployment evidence](STATUS.md).

**Staging and isolated hosted QA:** Chrome verified all six steps, one advance per completed step after a backtrack, and blank enquiry validation on Webflow staging. The separate hosted form verified a failed response and a confirmed retry. Michael confirmed the notification from the authorised staging enquiry in R-017. [QA evidence](QA.md).

## Further interaction reports

### R-008 · Show clicks separately for each state of a component

**State:** built · **Evidence:** verified (live) · **Acceptance:** pending

**Depends on:** R-003

**Exit criteria:** The map and named interaction counts distinguish the same control used in different states. Verify clicks on Next at two Estimate steps and on an open menu without merging the results. Keep existing reports readable where older activity has no state label.

**Progress:** Estimate component-state filters showed project-type Next clicks increasing from 3 to 5 and website-size Next/Back counts increasing from 1/1 to 3/2 in the controlled run. This confirmed the state-click totals, while the previously blank Estimate step table now shows verified reach and advance rows after the 25 December release. The Home component-state and scroll reach views are now unlocked and checked. [Brief #625 evidence](STATUS.md), [collector checks](test/collector.test.mjs).

### R-009 · Spot repeated clicks and controls that fail to respond

**State:** built · **Evidence:** verified (live) · **Acceptance:** pending

**Depends on:** R-003

**Exit criteria:** The report counts rapid repeated clicks on the same control. For selected controls with an observable outcome, count activations where the expected response fails to happen. Verify a working control, a slow animation and a failed response so normal interaction doesn't inflate the totals.

**Progress:** Keyboard and mouse tests on Webflow staging opened the menu without adding a no-response count. The hosted QA fixture recorded one failure for the unresponsive control and one burst for three quick clicks. A working control and a 650 ms response added no failure. [QA evidence](QA.md#isolated-hosted-checks).

### R-010 · Ask one quick feedback question on a page

**State:** built · **Evidence:** verified (live) · **Acceptance:** pending

**Depends on:** R-003

**Exit criteria:** A selected page can display a dismissible one-question prompt with fixed answers. The private report shows how many times the prompt was shown and how many times each answer was chosen. Store aggregate counts.

**Progress:** Two hosted QA pages each recorded one impression and one distinct fixed answer. The private reports displayed the matching totals and collection stayed off on an ordinary visit. Choosing a question and page for madewithpixels is a separate rollout decision. [QA evidence](QA.md#isolated-hosted-checks), [demo](demo/index.html).

### R-011 · Make the tool reusable across client sites

**State:** built · **Evidence:** verified (live) · **Acceptance:** pending

**Depends on:** R-003

**Exit criteria:** Install the same collector and private report on a second Webflow or static site using site configuration and page attributes. Verify site-specific collection settings and that a reader for one site cannot access the other's report.

**Progress:** Two static QA origins used the same collector and private report with separate site settings and passcodes. Each displayed its own totals. Cross-site passcodes and PIN sessions were rejected. The QA Worker and database are separate from madewithpixels staging. The reusable [installation package](INSTALLATION.md) documents generic configuration and attributes, site-specific reader access, layout label versioning, upgrades and removal. The existing responsive [demo](demo/index.html) is the working example. [Hosted QA evidence](QA.md#isolated-hosted-checks).

**Try:** Read the [installation package](INSTALLATION.md) and open the linked [local demo](demo/index.html). The guide covers setup, site-specific reports, label versions, upgrades and removal; the hosted QA record shows the isolated reports.

## Further research

### R-012 · Decide whether to measure journeys across pages

**State:** built · **Evidence:** verified (local) · **Acceptance:** pending

**Exit criteria:** Identify a concrete question that the existing page and Estimate reports cannot answer, such as how many visits go from a project page to a submitted enquiry. Compare what can be measured with aggregate page counts against the data needed to link the steps. Record a decision on collection, visitor choice and retention before implementing linked journeys.

**Research:** Start with one named journey such as Work → Estimate → confirmed enquiry. Aggregate page counts can show how many people reach Estimate and where they drop out once there. To count the specific sequence, an approved short-lived flag in browser tab storage could carry the previous step across pages on the same origin and upload only aggregate completions. General path reports would need a separate data model. [Browser tab storage](https://developer.mozilla.org/en-US/docs/Web/API/Window/sessionStorage)

**Try:** Open the local synthetic journey page in Chrome at `file:///Users/michaelauty/Work%20on%20MacStudio/Webflow-clicks-and-heat-map/demo/journey.html`. Try Work → Estimate → fake confirmation, then backtracking, direct Estimate, expiry and withdrawal; the page shows one eligible mock completion and no network upload.

**Evidence:** [Research and data contract](docs/r012-linked-journeys.md); synthetic page checked in Chrome on 19 December 2026. No staging or live collection was added.

**Recommendation:** Narrow the future measure to one tab-level completion count, but leave real collection parked pending a separate visitor-choice and retention decision. See [research findings](docs/r012-linked-journeys.md).

### R-013 · Decide whether to add session replay

**State:** built · **Evidence:** verified (local) · **Acceptance:** pending

**Exit criteria:** Identify what replay would help diagnose on a Webflow site. Compare an off-the-shelf service with a small prototype using synthetic visits. Record what it would take to capture dynamic states and animations reliably, mask sensitive content, control access and delete recordings. Decide whether to change the project scope before collecting real recordings.

**Try:** Open the [local synthetic replay fixture](file:///Users/michaelauty/Work%20on%20MacStudio/Webflow-clicks-and-heat-map/demo/replay-lab.html) in Chrome. Record the skipped beat and apparently unresponsive control, play them back, then try the form exclusion and local delete controls.

**Research:** The synthetic player retained event order and time offsets for a missing beat, an apparently unresponsive control, menu state and changing content. A second capture stored no invented form values or masked sample text. This was a small allow-listed local recorder; it did not load rrweb, Lenis or GSAP, reconstruct the page, or measure recording overhead. Current official Clarity documentation describes masked inputs, playback controls, team roles and retention, but individual recordings cannot be deleted and external share links can be used by anyone who has them. rrweb documents input/text masking and element blocking, while hosted storage, access controls, deletion and retention must be supplied by the implementer. The repository has no replay package installed; a browser CDN attempt did not initialize. See the [full research and evidence](docs/r013-session-replay-research.md).

**Recommendation:** Keep real collection out of scope. Use aggregate reports for frequency and funnel questions; consider a separately approved hosted replay only for a concrete visual diagnosis after access, retention, deletion and capture controls are decided.

## Checks and decisions for Michael

### R-014 · Unlock the staging reports and check PIN pairing

**State:** built · **Evidence:** verified (live) · **Acceptance:** pending

**Owner:** Michael · **Supports:** R-003, R-005, R-006, R-008

**Try:** In Chrome, open the [private Home report](https://madewithpixels-dev.webflow.io/?mwp-maps). Unlock it with your saved reader passcode or paired PIN. If you need to pair this browser, use the passcode, choose **Set up PIN**, then close and reopen the tab and use the PIN. Leave the unlocked tab open if you want Codex to compare the report with the stored test counts. The [Estimate report](https://madewithpixels-dev.webflow.io/estimate?mwp-maps) uses the same pairing.

**Exit criteria:** The saved credential unlocks the published report. A paired browser opens it with the PIN after reopening. The visible Work, Estimate and scroll-pacing totals agree with the staging checks.

**Progress:** Both Home and Estimate reports unlocked in Chrome and displayed the paused state. The paired PIN reopened the Estimate report after expiry. The unlocked Estimate step table, Work counts and Home desktop pacing matched controlled staging results. The Mobile portrait report showed four measured loads and two touch passes per beat, matching D1. The Work map previously matched its zone at desktop and phone widths. [Latest report evidence](QA.md#estimate-redirect-and-emulated-touch).

### R-015 · Check touch tracking on real phones

**State:** planned · **Evidence:** none · **Acceptance:** pending

**Owner:** Michael · **Supports:** R-003, R-006

**Try:** On the iPhone 15 and a basic Android phone if available, open the [Home test page](https://madewithpixels-dev.webflow.io/?mwp-maps-test). Make a steady swipe through the opening sections, repeat with a fast swipe in a fresh tab, and tap one project on the [Work test page](https://madewithpixels-dev.webflow.io/?mwp-maps-test#portfolio). Note the project and device for the [private report](https://madewithpixels-dev.webflow.io/?mwp-maps).

**Exit criteria:** The report shows touch passes for the phone layout and places the project tap over the matching Work row.

**Emulated check:** Chrome iPhone 15 and Pixel 7 profiles recorded touch passes across all three Home beats and a click in the expected Work cell for Shepherd Machinery. D1 and the private report agreed. Actual phones still need to run the acceptance check. [Repeatable staging check](QA.md#estimate-redirect-and-emulated-touch).

### R-016 · Compare scroll performance on the iPad Air 2

**State:** planned · **Evidence:** none · **Acceptance:** pending

**Owner:** Michael · **Supports:** R-006

**Try:** On the iPad Air 2 in Safari, compare the [frame probe with collection off](https://madewithpixels-dev.webflow.io/?probe=30000) and the [same probe with collection on](https://madewithpixels-dev.webflow.io/?probe=30000&mwp-maps-test). Scroll the same sections in both runs and send a screenshot or copy of each probe result. The [device steps](README.md#check-pacing-on-physical-devices) describe how to repeat the comparison.

**Exit criteria:** Record the device mode and compare the number and duration of slow frames with collection on and off.

**Chrome baseline:** The published Home page ran three pairs each at Desktop and throttled tablet size, with identical scripted distances and the same High / Full mode. Frame p95 stayed around 16.7–16.8 ms in the repeat. Safari on the physical iPad Air 2 remains the acceptance check. [Frame timing](docs/performance-benchmark.md#collection-off-and-on-with-published-home-animations).

### R-017 · Agree a safe recipient for one staging Estimate enquiry

**State:** built · **Evidence:** verified (live) on staging · **Acceptance:** accepted by Michael on 25 December 2026

**Owner:** Michael · **Supports:** R-007

**Acceptance evidence:** Michael confirmed in chat, “Email submission received”. The single staging enquiry at 22:41 UTC was recorded in Webflow and counted once in the private report. [Submission evidence](QA.md#authorised-staging-estimate-submission).

**Saved form:** Webflow identifies this as **Estimate Tool Form** on **Estimate**. Its success route is `/estimate-consultation-success` and email confirmation to the submitter is off. The form-specific Email Notifications picker showed Michael Auty at `michael@madewithpixels.co.uk`.

**Exit criteria:** Record the agreed test recipient and verify one confirmed staging enquiry against the delivery and report count.


## Performance settings and a central report

### R-018 · Compare performance settings alongside scrolling

**State:** built · **Evidence:** verified (live) · **Acceptance:** pending
**Try:** Open the private Home report in Chrome and compare high, mid and Lite test visits. Expect separate settings counts and matching full-mode scroll passes; Lite should add a settings count without a pinned scroll pass. The [staging check](README.md#check-the-performance-update-on-staging) gives each exact page and expected result.

**From:** Michael, 9 December 2026: track the site's machine-performance choices alongside scroll-speed data.
**Depends on:** R-006
**Exit criteria:** Count selected tier, configured frame cap, full/Lite mode, reduced-motion preference and broad selection source. Group new pacing passes by those settings, keep historical rows readable, honour collection-off and keep raw hardware details out of uploads.
**Progress:** Built the collector, bounded backend validation and private overlay table for Home and Estimate. A mid-pass settings change interrupts that pass. No new frame sampler or database migration. No Webflow code changed.
**Evidence links:** [Collector tests](test/collector.test.mjs), [pacing tests](test/pace.test.mjs), [API tests](test/server.test.mjs), [overlay tests](test/overlay.test.mjs), [contract and staging check](README.md#performance-settings-alongside-scroll-pacing). On 25 December, the report and D1 showed a completed Folio and marquee pass in each of High and Mid and no pinned pass in Lite. A High catch pass verified the corrected intro selector. The staging trials verified reduced motion separately and High-to-Mid interruptions without a completed mixed-settings pass. Physical-device checks remain open. [Staging pacing evidence](STATUS.md#25-december-2026---verified-pacing-by-mode-and-restored-intro-tracking-r-006-r-018).

### R-019 · Bring website behaviour reports into Boss

**State:** built · **Evidence:** verified (local) · **Acceptance:** pending

**From:** Michael, 9 December 2026: Boss is a good place to collect and display the data. Follow-up: “Add tracking and propose the Boss integration”.
**Exit criteria:** A private Boss report reads the existing collected counts and shows performance settings alongside scroll, reach, click and Estimate results with date/page/layout filters. A signed-in server endpoint protects the reader credential and checks access to the requested site. Verify matching totals, denied access, empty states and failed reads.
**Proposal:** [Boss integration](README.md#proposed-boss-reporting-integration). Keep Cloudflare D1 as the source; add a Website behaviour view under Reports and a project link. The Boss view and server access check are built locally. In Chrome with synthetic data I verified the Reports link, filters, settings, historical pacing, Estimate totals, empty and failed views.

**Tracker foundation:** A dedicated server-only read credential can request the existing aggregates for explicitly approved sites. It cannot write collections or pair a PIN. The local API contract, synthetic multi-site fixture and separate deployment/secret setup note are in the [README](README.md#read-only-server-reporting-api) and [setup note](docs/boss-reporting-read-credential.md). The Worker code reached staging on 25 December. The unauthenticated boss function route returned HTTP 404 `Requested function was not found` that day. Configure the dedicated reader and use Switch on before verifying real counts and live staff access. [Boss activation checklist](../boss/docs/website-behaviour.md#switch-on).

**Local integration:** The actual tracker Worker and boss report handler read identical Home, Estimate, Mobile portrait and empty results from disposable totals. The rehearsal covers filtered rows, summary counts, denied sessions and scope enforcement. The site mapping and live staff access still need checking after activation. [Integration rehearsal](docs/boss-reporting-read-credential.md#local-integration-rehearsal).

### R-020 · Compare two reporting periods

**State:** built · **Evidence:** verified (live) · **Acceptance:** pending

**Try:** Open the [private Home report](https://madewithpixels-dev.webflow.io/?mwp-maps), select **Compare with**, choose two date ranges, and press **Download report data**. Expect the counts, rates, differences and labels to match the selected ranges.

**From:** Michael selected the proposed reporting extension in Brief #632 on 19 December 2026.
**Exit criteria:** The private report compares two explicit date ranges for one site, page and layout. It shows source counts, denominators, rates and differences for section reach, named interactions and Estimate step progress where valid. Pacing buckets remain distinct from navigation jumps and are compared only for matching beat labels. Historical pacing without performance settings remains labelled separately; performance-setting rows are never treated as unique visitors. A downloadable aggregate JSON export contains the selected filters, measurement labels, beat labels and generation time, with no credentials, visitor identifiers or form data. Deterministic tests cover empty periods, zero denominators, mismatched beat labels and historical data.

**Progress:** The comparison shipped in the 25 December Worker release. The downloaded JSON for Desktop Home contained the selected dates and matched the private report's 34 measured loads and one Work menu click at the time of download. It included all three unmatched pacing labels. Empty 24 December rates and differences were null.

### R-021 · Show dark and light browser preferences

**State:** built · **Evidence:** verified (live) on staging · **Acceptance:** pending

**From:** Michael, 26 December 2026, asked for dark and light mode counts.

**Exit criteria:** Home and Estimate count the browser's dark or light preference once per opted-in page load. The private report shows counts and percentages by page, layout and dates. Old periods with no preference data report no result. Public collection follows the hold in R-004.

**Try:** Unlock the [Home report](https://madewithpixels-dev.webflow.io/?mwp-maps) or [Estimate report](https://madewithpixels-dev.webflow.io/estimate?mwp-maps) and find **Browser colour preference**. The Desktop report for 26 December has one controlled test count per page.

**Evidence:** [Browser colour preference checks](QA.md#26-december-browser-colour-preference).

**Populated Estimate comparison:** On 25 December, Chrome verified the published report and JSON for 25 versus 3 December at Desktop. Project type showed 3/3 against 1/2, with −50.0 percentage points under **Compared minus selected**. The JSON records the same direction and both periods' measures. Both periods had no pacing data. [QA evidence](QA.md#full-estimate-steps-and-populated-date-comparison).
**Evidence links:** [Published export check](STATUS.md#25-december-2026---verified-wheel-counts-visitor-choice-and-comparison-export), [comparison calculations and export fixtures](test/compare.test.mjs), [overlay range and rendering fixture](test/overlay.test.mjs), implementation commits `84bdfc0` and `0877d7d`.
