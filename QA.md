# Staging verification and second-site pilot

## 26 December live boss report

- Boss frontend commit `60ca168` was released as Worker version `22ecbb67-5fb1-40d5-a695-550ba841d7c3`. The switch-on request selected `website-behaviour` alone. Its immediate version check failed, then Supabase independently showed the service active at version 1 and the signed-in report loaded. Request 39 was corrected to match the verified result.
- In the signed-in boss app for 20–26 December UTC, Desktop Home showed 43 loads, dark **1 / 1 (100%)** and light **0 / 1 (0%)**. Desktop Estimate showed six loads, dark **0 / 1 (0%)**, light **1 / 1 (100%)**, and Project type advanced **5 / 6 (83%)**. Estimate Mobile portrait showed one run, one first-step advance and no recorded colour preference. The figures matched D1. [Report](https://boss.madewithpixels.workers.dev/reports/website-behaviour)
- The unsigned Boss function request returned `401` with `Cache-Control: private, no-store`. The scoped reader succeeded for staging server reads and was refused for browser-origin reads, writes and access to the public site key. The public preflight returned `405` and D1 contained zero public totals. The live non-staff path remains covered by the disposable access fixture.

## 26 December browser colour preference

- The published-page rehearsal used dark desktop Chrome and light phone-size Chrome against the checked-in Worker and disposable SQLite. Home and Estimate each stored one matching preference after analytics consent. The private Estimate report showed the expected count and percentage. The report tab, project page and both withdrawn tabs added no uploads. The tested batches contained 13 aggregate rows for Home and 42 for Estimate in each viewport. No public map data or enquiry was sent.
- Unit tests covered discarded preferences on withdrawal, one count after resizing and theme changes, unsupported preferences, backend validation and private access. A report with three dark and one light count among ten measured runs showed 75% and 25% based on four known preferences. Older dates cleared both percentages.
- Worker version `cadcae25-bc14-44d9-95ac-38586365f04e` deployed with `MAPS_ENABLE_MWP_LIVE=false`. All three hosted browser assets matched the build, the public preflight returned `405` and the unauthenticated staging report returned `401` with `Cache-Control: no-store`. The retention schedule remains at 03:17 UTC. The previous version was `64b9263e-b14d-423d-8948-53fd278b2677`.
- Starting from zero preference rows, a published staging Home visit with a dark preference and an Estimate visit with a light preference each returned `204`. D1 held exactly one matching desktop count on each page. In the PIN-unlocked staging overlays, Home showed dark **1 / 1 (100%)** and Estimate showed light **1 / 1 (100%)**. Both reports were locked again after checking.
- All twelve collection-boundary cases passed after deployment. The six public cases attempted zero uploads, and a count-only D1 query found zero public totals. No Webflow publish was required.
- All 77 unit tests, the configuration check, the isolated Chrome suite, the demo consent suite and the existing Boss report integration rehearsal passed. Boss was tested with disposable counts. Its deployed access and the colour preference display in Boss are still outside this check.

## 26 December public maps release rehearsal

- Current public Home, Estimate and Shepherd Machinery returned HTTP `200` and matched the GA4-only `mwp-1` snippets built from cookie banner checkout `aafb175`. A fresh run of `qa/launch-audit.py live --require-estimate --redirects docs/sunday-legacy-redirects.json` passed 44 sitemap pages, 46 internal destinations, six permanent redirects, the apex path and query redirect and the two `noindex` confirmation pages. It still flagged the LocalDev script on all 44 pages.
- The maps rehearsal replaced only the consent snippets in those pages in desktop Chrome (1440 × 900) and phone portrait touch emulation (390 × 844). After accepting GA4 in `mwp-1`, `mwp-2` asked for consent again and loaded no tracker before acceptance. A pre-consent click never appeared in the totals. After acceptance, Home stored one Shepherd Machinery click and one Work section reach. Estimate stored one reach at each of six steps and one advance at each of the first five.
- The private report returned `401` unauthenticated. Unlocking the Estimate overlay with a disposable reader showed Project type **1 / 1 (100%)** and the report tab added zero uploads. The project page loaded no tracker. Withdrawal in Cookie preferences reloaded both open tabs and stopped map requests. Each viewport produced two Home batches with 12 aggregate rows and one Estimate batch with 41 aggregate rows. Tracker requests ran through the checked-in Worker and disposable SQLite. Google Analytics was intercepted and no enquiry was sent.
- Separately, the hosted public collection preflight still returned `405`, and a read-only D1 count found zero `mwp-live` totals. Live verification of accepted writes and reports is pending switch-on. [Switch-on runbook](docs/r004-visitor-choice.md#switch-on-runbook)
- All 73 unit tests, the isolated Chrome regression suite and the synthetic consent check passed.

```sh
node webflow/prepare-maps-consent.mjs
node webflow/build-worker-assets.mjs
node qa/live-consent.mjs
node qa/published-maps-rehearsal.mjs
```

## 26 December post-cutover and Worker verification

- The [live release audit](docs/sunday-launch-check.md#26-december-production-verification) checked all 44 sitemap pages, six permanent redirects, the two exact form destinations and the default `www` redirect with a query. LocalDev was the only failure.
- `node qa/sunday-browser.mjs --live` completed Contact, Work, Shepherd Machinery, all six Estimate questions and both thank-you pages after rejecting analytics. Chrome covered desktop keyboard, phone portrait touch emulation and two LocalDev-omitted runs. No enquiry, analytics upload or map batch was sent on the public site.
- `node qa/production-consent.mjs` checked the actual GA4-only banner in Chrome 159, Firefox 162 and Playwright WebKit 27.2. Default and saved refusal produced zero tracking requests. After acceptance the banner requested one GA4 tag per consenting page. The preferences menu showed Necessary and Analytics, and withdrawal reloaded both same-origin tabs without another tag. Google code and all collection endpoints were intercepted. This verifies the banner wiring and request boundary. [Test script](qa/production-consent.mjs)
- After Worker version `64b9263e-b14d-423d-8948-53fd278b2677` deployed, the six staging and six public opt-in cases passed with writes intercepted. A separate desktop staging Estimate test sent one real first-step advance. It returned `204`, the D1 total for 26 December went from zero to one, and the private Estimate report showed project type **1 / 1 (100%)**, with website size reached once. The browser report was locked again after the check. The live partition had zero rows. [Hosted deployment](docs/operations.md#26-december-hosted-deployment-with-public-collection-off)
- The staging Estimate regression passed at all four breakpoints with one recorded blocked Next attempt, six reaches and five advances per run. The test now dismisses the consent banner first. The banner had intercepted the original phone-portrait test tap. [Estimate rehearsal](qa/staging-estimate-layouts.mjs)

## Repeatable local Chrome suite

From the tracker repository in Terminal, run:

```sh
cd '/Users/michaelauty/Work on MacStudio/Webflow-clicks-and-heat-map'
npm run qa:browser
```

With the development dependencies installed, the command launches your installed Chrome in a fresh profile. Set `MAPS_QA_CHROME` to the executable path for a nonstandard Chrome installation. The test intercepts both fixture origins in that profile and answers from the current Worker and a fresh in-memory database. It reads and writes only disposable test counts. The simulated enquiry uses `example.invalid` and sends no message.

The checks exercise both site policies, collection off, slow and missing control responses, clicks, scroll reach and pacing, feedback, delayed Estimate markup, backtracking, validation and simulated failure/retry. The suite checks that retrying after a committed upload loses its response adds no stored rows. It also verifies report recovery after a failed Refresh, the comparison download and its aggregate-only contents, scroll and resize alignment, and an empty mobile filter that a delayed desktop response cannot overwrite. Withdrawing collection while a committed upload loses its response prevents a retry, and the next opt-in counts only its new click. A separate intercepted staging page runs the real Head snippet with a delayed collector and verifies one stored early preview and one stored navigation jump, with no fabricated manual pass. A failure reports the expected and stored count for that interaction where applicable. Run `npm test` alongside it. This is separate from the 3 December hosted QA evidence below and the [25 December staging release checks](STATUS.md#25-december-2026---released-and-checked-the-staging-reports-624-625).

## Published startup check on 25 December

The staging-only release was verified with a held collector request on the real Home page. A Work jump buffered before startup added one stored jump each for Folio exit, intro text and logo marquee. Shepherd Machinery added one preview on that test and one in a separate short hash-landing test. The two visits added no manual passes. The ordinary preview emitted zero uploads. Estimate advanced once from Project type to Website size, and both the report and D1 matched the test. The private report tab stayed paused even with the staging test flag. [Release evidence](STATUS.md#25-december-2026---published-and-verified-early-home-tracking-627-642).

## Follow-up browser checks on 25 December

| Check | Observed |
| --- | --- |
| Local demo visitor choice (R-004) | `node qa/visitor-browser.mjs` verified actual same-origin tab synchronization, reload, queued activity discard, failure of preference storage and the private report's per-tab pause. [Evidence](docs/r004-visitor-choice.md#browser-verification). |
| Published desktop wheel and catches (R-006, R-018) | Eight opted-in Chrome wheel visits produced separated pre-catch bands for small and large input. The accepted batches matched all 38 D1 bucket changes, including eight added desktop Home loads. [Evidence and commands](docs/staging-pacing-baseline.md#published-wheel-and-catcher-comparison). |
| Published comparison JSON (R-020) | Chrome downloaded the unlocked Desktop Home report for 25 December against 24 December. The file held 34 measured loads, one named Work menu click, and three unmatched pacing labels. The empty period had no aggregate rows and unavailable rates were null. [Published report](https://madewithpixels-dev.webflow.io/?mwp-maps). |

### Estimate redirect and emulated touch

- `node qa/staging-estimate.mjs` uses the published stage and form scripts with an isolated transport. The browser receives a simulated failure and success redirect, and the tracker sends aggregates to a disposable database. The pre-fix tracker stored zero confirmations. The fixed staging Worker recorded one measured attempt, blank-form validation, failure and confirmation, six reaches and five unique advances despite backtracking. The hosted dashboard's Estimate load count remained at two with zero confirmations. The delivery check still requires the agreed inbox.
- `node qa/staging-touch.mjs --diagnose` intercepts collection. The explicit `--write-staging-counts` mode added two staged Home visits with iPhone 15 and Pixel 7 viewport and touch emulation in Chrome. Both completed the Folio, intro and marquee touch pacing passes. Each Shepherd Machinery tap stored one named click and one map count in cell 25. D1 reported four mobile loads and the unlocked Mobile portrait report agreed, including two touch passes for each beat. These visits establish the browser and storage path. Physical phones and Safari timing remain separate.
- `npm run qa:diagnose-staging` passed Home and Estimate at Desktop, Tablet, Mobile landscape and Mobile portrait, with zero ordinary-visit uploads.

### Full Estimate steps and populated date comparison

- `node qa/staging-estimate-layouts.mjs --diagnose` rehearses the published six-question flow with isolated collection. Use `--write-staging-counts` for an opted-in staging count check. The tested paths used desktop keyboard activation and emulated touch at Tablet, Mobile landscape and Mobile portrait. Every visit reached all six questions, counted each of the first five advances once after backtracking, and recorded one blocked first-step Next. Named Next and Back clicks retained their separate state labels. Each visit reached the contact form and left its fields empty. The browser blocked form traffic and observed no enquiry attempt.
- Accepted batches and staging D1 matched all 76 changes in load, reach, advance, validation and named state-click buckets. Desktop Estimate had three measured loads on 25 December. Tablet, Mobile landscape and Mobile portrait had one each.
- The private Desktop Estimate comparison used 25 December and 3 December, both populated. D1, the report and its downloaded JSON agreed that Project type advanced on 3 of 3 reaches on the selected date and 1 of 2 on the compared date. The comparison uses compared minus selected, so it shows −50.0 percentage points for that row. The report distinguishes an empty pacing result from pacing with unmatched beat labels.

### Intro review and boss report rehearsal

- `node qa/review-intro.mjs /tmp/mwp-intro-review` captures the published and longer-pin Home at two desktop widths. It also measures when the full heading fits within the viewport and its final word has finished fading in. The 25 December runs showed additional hold time, with a short fast-pass reading window even on the candidate. [Visual review](docs/staging-pacing-baseline.md#visual-review-of-the-longer-pin).
- `node qa/boss-report.mjs` checks the actual tracker and boss reporting code using a disposable database and fixture staff access. Both report paths read the same aggregates for approved Home and Estimate filters. A server reader could only read the approved tracker site. The live boss report still awaits activation. [Integration rehearsal](docs/boss-reporting-read-credential.md#local-integration-rehearsal).

### Earlier reveal and collection boundaries

- The desktop word-only candidate with the shorter reveal and 250 ms catch-up increased fast-pass complete-heading time at both tested widths. The tests kept the published pin and compared two passes at each speed per variant. [Intro review](docs/staging-pacing-baseline.md#earlier-desktop-text-reveal).
- The staging collection-boundary harness passed both pages in ordinary, opted-in and report modes. Every attempted upload was intercepted. The public-host check is blocked by TLS verification on the legacy Azure site. [Results and retest commands](docs/r004-visitor-choice.md#staging-switch-and-public-https).

### Authorised staging Estimate submission

On 25 December 2026 at 22:41:20 UTC, one labelled staging test form was accepted by Webflow as submission `6b2ef110189b7b85372b0147`. Chrome reached the published `/estimate-consultation-success` page. The staging D1 Desktop Estimate totals changed from zero to one for `estimate-attempt` and `estimate-sent`, and from three to four measured loads. The paired private report showed **1 attempted, 1 confirmed** and four measured loads. The report was locked after the check. Webflow Designer showed the configured recipient, and Michael confirmed inbox receipt in chat. No further enquiry was sent for this check.

### Authorised staging Home contact submission

On 25 December 2026 at 23:14:13 UTC, Chrome verified that the native form blocks an empty enquiry and focuses Name. The valid labelled test used synthetic contact details and left the optional telephone blank. Webflow saved one matching **Email Form** submission `6b2ef8c56440b9bddb0db81c` with reference `MWP-SUN-HOME-01`. The browser reached `/contact-success` and displayed “Thanks”. Email notifications are configured for Michael. Inbox receipt for this Home test is pending. [Sunday launch checklist](docs/sunday-launch-check.md#chosen-build-and-home-contact-test)

### Sunday release browser rehearsal

`node qa/sunday-browser.mjs` checked the 23:00:55 UTC staging publish. With reduced motion enabled, Chrome covered Home Contact and Work navigation, Shepherd Machinery, all six Estimate questions and the empty enquiry form, Privacy Policy and both confirmation pages. The keyboard run used 1440 × 900 and the touch-emulated run used 390 × 844. A second desktop run and a 670 × 390 touch-emulated run used the same pages while substituting an empty response for the site-wide LocalDev script. All four passed with zero form or tracker writes and zero page JavaScript exceptions. Phone tests used emulation. [Test script](qa/sunday-browser.mjs)

The Firefox and WebKit desktop runs completed the main journey in at least one pass per engine. The runs also logged Webflow JavaScript chunk-load errors while visiting pages. Both implicated chunk URLs returned HTTP 200 when requested directly. Other attempts timed out during navigation in the test harness. Full Firefox and Safari sign-off is still open. The WebKit run used Playwright's WebKit build. [Test script](qa/sunday-browser.mjs)

```sh
node node_modules/playwright-core/cli.js install firefox webkit
MAPS_QA_ENGINE=firefox node qa/sunday-browser.mjs
MAPS_QA_ENGINE=webkit node qa/sunday-browser.mjs
```

### Accessibility spot check on the selected release

On 25 December, axe scanned Home, Estimate entry, Shepherd Machinery, Privacy, both confirmation pages and the 404 page in Chrome at 1440 and 390 pixels wide. All four Home contact controls had linked native labels. The separately opened Estimate enquiry form also had labels for Name, Email Address and Comment. The scan flagged contrast on Home, Estimate, Privacy and the narrow project page, and repeated banner landmarks on all seven pages. Brand contrast is covered by the website's existing D-010 decision. [Brand contrast decision](../mwp-webflow/DECISIONS.md#d-010--the-brand-palette-doesnt-change-for-contrast-scores)

On desktop, axe also flagged the project details and images as scroll areas without explicit keyboard focus. Both could receive programmatic focus in the tested Chrome and Firefox builds. Adding explicit focus and named regions in temporary browser tabs let Arrow Down scroll both panels, and a targeted Chrome axe recheck cleared that warning on Shepherd Machinery, Farmer Norton and Halstead Glass. This experiment left Webflow unchanged. Screen-reader testing and physical-device keyboard checks are still open.

## Published and hosted evidence from 3 December

**Checked:** 3 December 2026, Chrome on the Mac Studio.

**Webflow staging Worker:** `21cadd06-6251-409e-b0b3-7eb1ef16798c`, collector from `c006950`.

**Isolated QA Worker:** `mwp-interaction-maps-qa`. The first pass used `c316cba3-ab75-4071-87ef-50847f491dde` and alias version `a45727d4-ae1b-4f40-a6b2-909aaaceda92`. The form safeguard retest used `60386b7b-ae7a-448f-b3c1-5289556bb502` and alias version `612e158d-2e7a-422a-9e0e-d359f2237e5d`. All versions use the separate `mwp-interaction-maps-qa` D1 database.

## Published madewithpixels staging

| Check | Expected | Observed |
| --- | --- | --- |
| Work click, preview and reach (R-003, R-005) | One preview and click after reaching Work on a test visit. The ordinary visit adds nothing. | Chrome followed Shepherd Machinery from both visits. The before-and-after D1 counts added one preview, one click, one Work exposure, one engagement and one measured Home load. |
| Estimate step counts (R-003, R-007, R-008) | Reach all six steps, count each valid advance once, keep clicks separate by step, and record empty form validation. | Chrome went from step 1 to 2, back to 1, then reached step 6. D1 added one advance for each of the first five steps. The two valid step 1 clicks and the separate blocked Next click were counted against step 1. Clicking Get in touch with the required fields empty focused Name and added one enquiry validation count. The published form sent no enquiry. |
| Desktop pacing (R-006) | Smaller and larger wheel inputs produce distinguishable entry-speed bands. Magnet catches and menu jumps retain separate counts. | Two Chrome visits at 2044 CSS pixels completed all three beats. The Folio wall exit recorded bands of 2–3 and at least 12 viewport heights per second. The intro text and logo marquee each recorded 1–2 and 5–8. Magnet data was present in the catch group. The earlier controlled run verified one quick return for each of the latter two beats. |
| Direct mobile-width landing (R-006) | A direct section link settles at the configured destination. | At 390 × 844 CSS pixels, Work aligned to the viewport top. The Testimonials link adjusted after load and settled 1012 CSS pixels into the section, matching its 1.2-screen offset within one pixel. This measured layout and landing in a desktop browser with a narrow viewport. |

## Isolated hosted checks

The fixtures run at [QA site A](https://mwp-interaction-maps-qa.madewithpixels.workers.dev/estimate) and [QA site B](https://fixture-mwp-interaction-maps-qa.madewithpixels.workers.dev/estimate). The form simulates its responses in the browser and sends aggregate outcomes to the QA backend. Its submit button stays disabled until the simulation is ready, and its input has no name to include in a native form submission. These pages contain synthetic test data.

| Check | Expected | Observed |
| --- | --- | --- |
| Enquiry outcomes (R-007) | Validation blocks first. The first valid submit fails. A retry confirms once. | Chrome displayed the expected states. The first run recorded one attempt, one block by validation, one failure and one confirmation. Backtracking and re-advancing added a second click while the run still had one advance. The later safeguard retest added one failure and one confirmation. |
| Friction (R-009) | A working control and a response delayed by 650 ms leave the failure count empty. An unresponsive control adds one failure. Three quick clicks add one burst. | D1 and the private report agreed. One unresponsive control and one repeat burst were recorded. The working and slow controls showed their responses without a failure count. |
| Fixed-answer feedback (R-010) | Count one impression and one allowed answer for each opted-in page load. | Site A showed one Yes and site B showed one No, each from one impression. An ordinary visit to site B hid the prompt and left its click and measured-load counts at one. |
| Reusable install and reader isolation (R-011) | The same embed works from a second origin. Each reader can access only its own records. | Both sites sent one named test click and their own feedback totals. Each passcode returned its own report. Cross-site credentials, a valid reader from the wrong origin and a missing passcode each returned HTTP 401. The hosted PIN endpoint accepted a valid fixture pairing and unlock, rejected a wrong PIN, and rejected the resulting report session on the other site. |
| Report filters and map geometry (R-003, R-008) | Refresh preserves the chosen report. Empty date or layout filters show zero. The component-state map follows the zone and hides on a mismatched layout. | On site B, Refresh retained one measured desktop load. Excluding the test date and selecting the mobile breakpoint each showed zero. On site A, the first Estimate state showed three Next clicks. The zone and map rectangles matched at desktop width and after scrolling 77 CSS pixels at a resized desktop width. The desktop marks disappeared at 390 CSS pixels. |

## Remaining checks

- Finish matching-width layout and repeatable scroll comparisons on the [madewithpixels staging report](https://madewithpixels-dev.webflow.io/?mwp-maps). The 25 December check already matched the desktop Home and Estimate totals to D1. The hosted QA fixture has its own credentials.
- Check actual touch, mobile map placement and slow versus fast swipes on the physical phones. Compare the iPad Air 2 frame probe with tracking off and on using the [device steps](README.md#check-pacing-on-physical-devices).
- Michael confirmed the staged Estimate delivery. Verify the Home contact delivery and any public Estimate delivery on the selected launch build. [Release gate](docs/sunday-launch-check.md#release-gate-and-cutover-smoke-check)

## Re-run the isolated fixture

Open the relevant QA page with `?mwp-maps-test` in a fresh collection tab. Work through the fixture controls, then select **Upload test counts**. Inspect the private report in a separate tab with `?mwp-maps`. Compare against the counts before the new visit because QA reports aggregate by day. Use only the QA readers for these pages.

To rebuild the fixture, run `node qa/prepare.mjs <QA_D1_UUID>`. The preparation script rejects the database ID from the staging config and writes the disposable Worker's configuration and assets to `.maps/qa-fixture`. The generated adapter uses the QA origins while keeping the Estimate logic from the real staging adapter.

```sh
npx wrangler d1 migrations apply DB --config .maps/qa-fixture/wrangler.json --remote
npx wrangler deploy --config .maps/qa-fixture/wrangler.json
npx wrangler versions upload --config .maps/qa-fixture/wrangler.json --preview-alias fixture
```

For an initial deployment, supply the same separate QA `MAPS_READ_TOKEN` and `MAPS_SITE_READERS` secrets to both Worker versions. The reader map has an independent passcode for each of `qa-main` and `qa-second`. Keep the secrets outside the repo. The Cloudflare [version alias](https://developers.cloudflare.com/workers/versions-and-deployments/version-urls/#aliased-version-urls) shares the QA database with the main QA origin.
