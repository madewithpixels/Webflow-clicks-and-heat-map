# Madewithpixels interaction maps

A drop-in browser client, a small Node/SQLite backend and a private overlay drawn on the page being measured. The demo uses a responsive folio and a three-question estimate with seven days of seeded reports.

For the remaining builds, release checks and recommended order, see [What remains](ROADMAP.md#what-remains). Performance tracking is built locally but not deployed; Boss reporting is a proposal.

## Run the prototype

Use Node 24 or later. The local demo has no runtime dependencies.

```sh
npm run demo
```

Open [the local demo](http://127.0.0.1:4173). Select **Open overlay** and enter `mwp-demo-overlay`. Switch between **Clicks**, **Movement** and **Hover**. Resize the browser and choose the matching breakpoint to compare layouts.

To add synthetic activity, use the visitor-choice controls at the top of the demo, allow collection, then try the folio and estimate. Wait ten seconds for the counts to send, then open the overlay. Refuse or withdraw to stop collection and discard queued activity. The choice is shared by tabs on this local origin; unavailable preference storage keeps collection off. This is an isolated demonstration using the `demo` key, not the public MWP allowlist. The seeded demo database resets every time the process starts.

The [visitor-choice prototype and rollout review](docs/r004-visitor-choice.md) records the lifecycle, data inventory, draft wording and unresolved decisions for R-004. It is not legal approval or permission to publish.

Run `npm test` for the collector, estimate transition, overlay placement and database checks.

## Install on a static site or Webflow

Add the script before the closing body tag, or to **Page settings → Custom code → Before `</body>` tag** in Webflow. Set `data-site` to a key from the backend configuration and `data-endpoint` to the HTTPS API base URL. Use the built `/maps.js` served by the Worker or Node backend for scroll pacing support.

```html
<script defer
  src="https://maps.example.org/maps.js"
  data-site="example"
  data-endpoint="https://maps.example.org"
  data-estimate-steps="project,scope,timing,result"
  referrerpolicy="no-referrer"></script>
```

1. Add `data-heatmap-zone="folio"` to the element whose rectangle should hold the map. Add a different zone label to each section. Use the element’s **Settings → Custom attributes** panel in Webflow.
2. Add `data-track="project-example"` to the real link or button. Use lowercase letters, digits, hyphens and underscores. Keep labels stable across style changes. Add the matching pages, zones and labels to the backend config before testing.
3. For a control with its own preview implementation, set `data-track-hover="explicit"`. Call the preview hook from the code that actually opens or swaps the preview. For a click-only control, set `data-track-hover="off"`. Other named controls record mouse dwell after 300 ms and need their labels in the backend's `dwell` list.
4. Connect the existing consent or opt-out control to `window.MWPMaps.setCollectionEnabled(true|false)` after the script loads. The default is off. Call it with the initial consent state and whenever that state changes.
5. Visit a tagged page with `?mwp-maps` and enter the reader passcode. `window.MWPMaps.open()` opens the same overlay. Opening it discards queued activity and pauses tracking for the rest of that tab’s session, even after closing the panel.

[Webflow custom attributes](https://help.webflow.com/hc/en-us/articles/33961389460115-Custom-attributes) · [Webflow page custom code](https://help.webflow.com/hc/en-us/articles/33961357265299-Custom-code-in-head-and-body-tags)

Use the [isolated hosted QA fixture](QA.md#re-run-the-isolated-fixture) to check installation, feedback and separate reader access before installing on a client site.

For a complete reusable package, including a realistic example, site-specific configuration, upgrades and removal, follow the [installation guide](INSTALLATION.md). The [local demo](demo/index.html) is the generic attributes example. The two isolated HTTPS origins in the [QA record](QA.md#isolated-hosted-checks) demonstrate separate hosted reports using the same collector; that fixture also uses a QA-specific adapter.

### Event hooks

```js
// After the folio app actually displays this project preview.
window.MWPMaps?.preview(link.dataset.track, link, { x: clientX, y: clientY });

// When a new estimate run presents its first step.
window.MWPMaps?.beginEstimate('project');

// After validation has passed and the new step is visible.
window.MWPMaps?.estimateTransition('project', 'scope', 'forward');

// After showing a previous step.
window.MWPMaps?.estimateTransition('scope', 'project', 'back');
```

Coordinates for `preview()` are optional. Without them the tracked control’s centre is used. `beginEstimate()` starts a fresh run and should only be called for the first step of a new run. The estimate breakpoint is fixed when each run starts.

### Configure additional reports

- **Scroll reach** Add `data-maps-scroll="on"` to the script or call `enableScrollReport()` after the page markup is ready. Add `data-heatmap-exposure="folio"` to a section and list its name in the page's `scroll.sections` allowlist. Depth measures the bottom of the viewport as a share of page height. The section report counts a section when it enters the viewport and deduplicates subsequent named clicks per measured load and breakpoint.
- **Component states** Put `data-heatmap-state="scope"` on the component's wrapper while that state is open. List allowed states in the page configuration. State-specific clicks also contribute to the ordinary click map. The report shows counts from any recorded state and aligns the map when the same state is visible on the page.
- **Friction** On known controls, use `data-heatmap-repeat` for three activations within 700 ms and `data-heatmap-response="aria-expanded"` when a working control changes that attribute. Add their tracking labels to `repeat-click` and `no-response` respectively. Allow one second for the response.
- **Feedback** Author a hidden section with `data-heatmap-feedback="work-relevance"`, fixed buttons with `data-heatmap-answer`, and a button with `data-heatmap-dismiss`. List the question and answers in the page's `feedback` config. Add `data-maps-feedback="on"` to the script or call `enableFeedback()` after the markup is ready. The [local demo](demo/index.html) includes an example and an optional acknowledgement. The prompt and its counts follow the collection switch.

### Configure a scroll beat

The MWP staging adapter reads three beats from the existing Home layout. `folio-exit-v1` covers the final viewport height before the Folio wall stops pinning. `intro-text-v1` and `logo-marquee-v1` start at viewport entry and count exposure while at least half the measured content or viewport height, whichever is smaller, is on screen. The logo beat follows the clipped mask. The intro measurement includes its CSS sticky hold on desktop and follows the normal document flow on phones. The exposure figures describe on-screen geometry. They do not measure word opacity during the text stagger.

To override a default or add a beat, set a `data-heatmap-beat` label from the page's `pace` allowlist. Use `data-heatmap-trigger` to name a known ScrollTrigger instance. The adapter reads its current start and end positions after refresh. Without a trigger ID it uses the element's document bounds. Set `data-heatmap-beat-mode="viewport"` to start measurement when an unpinned element first comes into view.

On other sites, add `data-maps-pacing-sample="0.25"` to the collector script to measure tagged beats on a quarter of page loads where collection is enabled. Use a value from 0 to 1. The script options start the selected reports when the page is ready. They still follow the site's collection switch.

Set `data-heatmap-visible-from` and `data-heatmap-visible-to` to fractions of the track that bound the visible content, such as `0.25` and `0.85`. The defaults are 0 and 1. `data-heatmap-short-ms` defaults to 300. Give a beat a new version when its bounds or short-exposure threshold change. Compare slow and fast scrolls in a test tab before using a beat for field collection.

For the MWP desktop magnet, put this hook in the site footer's `onLenisScroll`, immediately before the `l.scrollTo(hit, ...)` call in the `CATCH` branch. The published footer already computes `x` (where the glide starts), `hit` (its destination), `dur` (its duration in seconds) and `v` (the magnet's incoming speed estimate in CSS px/s). The hook uses those values and applies only on staging. A beat records a catch when the glide lands inside it or crosses its entry on the way to a later snap point.

```js
if (location.origin === 'https://madewithpixels-dev.webflow.io') {
  const motion = { kind: 'catch', from: x, position: hit, durationMs: dur * 1000, incomingPxPerSecond: v };
  if (!window.__mwpStartupQueue?.emit?.('scroll-motion', motion)) {
    window.dispatchEvent(new CustomEvent('mwp:scroll-motion', { detail: motion }));
  }
}
```

For MWP navigation, add the [Home navigation hook](webflow/home-navigation-hook.js) to Home's **Inside &lt;head&gt; tag** code after `landing(target)`. Call `recordNavigationJump(y)` immediately after `var y = landing(target);` in both the menu click and the delayed hash landing. The hook takes the exact positions already used by the page. The staging adapter observes the move and the upload contains one navigation count per crossed beat and breakpoint per load. A jump neither creates a pacing pass nor prevents a later manual pass from being counted.

For early activity, install the updated snippet in [`webflow/install.html`](webflow/install.html) in the site's **Head code**, before the Home navigation hook and the site's scripts that call the folio preview or magnet hooks. Keep its staging-host and supported-page checks intact. It loads the tracker first, then the staging adapter. During the ten-second startup window, the queue accepts only opted-in navigation jumps, scroll motions and preview labels/coordinates; it holds at most 50 records, expires them after ten seconds, and drains them in order after the adapter loads. Collection-off and opening the report clear it. The updated preview hook is inserted at the existing preview reveal point. On Estimate, retain the adapter's bounded wait for the root, progress marker and stage list. These are local installation instructions; no Webflow page or code was changed or published in this work. For this staging change, get a separate brief that authorises the edit, check its stated backup requirements first, paste the updated Head code before the existing hook and page scripts, update the Home navigation and footer catch call sites as shown above, and replace the existing preview reveal hook. Publish only the staging subdomain, then test early Home jumps/previews and Estimate progress with delayed tracker and markup fixtures in the browser.

The standalone API `enablePacing(readBeats, sampleRate)` takes a function returning `{ label, start, end, visibleStart, visibleEnd, shortMs }` definitions. Coordinates are CSS pixels from the top of the page. The sampling rate is a fraction of page loads from 0 to 1. Call `refreshPacing()` when bounds change and `paceMotion(kind, position, durationMs, approach)` before an explicit jump or catch. The optional approach has `from` and `incomingPxPerSecond` fields. Without it the sampler uses the last position and any recent forward speed.

The pacing report groups passes by layout, input, performance settings and motion; normal passes, desktop catches and navigation jumps remain separate. It shows the share of completed passes below the beat's short-exposure threshold and breaks that share down by entry speed. Entry spread is the minimum gap between the p10 and p90 speed bands, shown when the bands are separated and there are at least 10 speed samples. The report shows p95 from 100 speed samples and counts the first completed forward pass per beat and breakpoint on each page load.

For caught passes, the median before-catch speed is shown with the number of passes that supplied a measured speed and the total observed completed and interrupted passes. A missing measurement is shown as unavailable with `0 measured`, never as a speed of zero. Completed and interrupted pass counts are shown separately; quick returns use their combined observed-pass total as the denominator. Navigation-only rows show page-load jumps and do not imply a manual pass, catch or speed measurement. Small samples remain visible but should be treated as limited evidence; percentile thresholds are unchanged.

## Deploy to Cloudflare

Use the Worker and D1 for the Webflow staging installation. The Worker serves both browser scripts and the API at one HTTPS address. Its site and event allowlist is in [webflow/sites.example.json](webflow/sites.example.json).

```sh
npm ci
npx wrangler login
npm run cloudflare:deploy
npx wrangler d1 migrations apply DB --remote
npx wrangler secret put MAPS_READ_TOKEN
```

Use a high-entropy reader passcode of at least 16 characters. Keep it in your password manager and paste it into Wrangler's secret prompt. The deploy command provisions the D1 database and prints the `workers.dev` address. The API becomes usable after the migration and secret are in place.

For local Worker development, set `MAPS_READ_TOKEN` to a test value in the ignored `.dev.vars` file, run `npx wrangler d1 migrations apply DB --local`, then `npm run cloudflare:dev`. The SQLite-backed tests exercise the Worker request handler and its SQL without needing an account.

For a second site, add its own site key, origins, pages and labels to the allowlist. Keep `MAPS_READ_TOKEN` as the administrator passcode. Put distinct client passcodes in the optional `MAPS_SITE_READERS` server secret as a JSON object keyed by site. Each client passcode works only from that site's configured origins, including when pairing a PIN. Set the same optional environment variable on the Node backend for site-specific reader access. Keep all passcodes out of markup, URLs and repo files.

D1 records a short-lived receipt and updates the daily totals in one transaction. This lets an upload retry land on any Worker instance without incrementing totals twice. A daily scheduled run removes receipts older than nine days. The collector limits request size and validates the staging origin, page and event labels. These checks constrain the inputs but cannot authenticate a visitor's public collection request.

## Standalone Node backend

Run the non-demo server behind HTTPS on a Node host. Set `MAPS_READ_TOKEN` to a high-entropy secret on the server, `MAPS_CONFIG` to the site configuration path and `MAPS_DB` to a persistent volume. Set `HOST` and `PORT` to suit the host. The default bind address is `127.0.0.1`. Use the example config as a starting point. The Node API is separate from the script served by jsDelivr.

Every report requires the reader passcode. Enter it in the overlay instead of putting it in page markup or a URL. The API checks origin, page, zone and event allowlists on writes. The collector is public by design, so apply request and body limits at the HTTPS edge if exposing it to traffic. Run one instance so the in-memory retry receipts are shared by all requests.

### Read-only server reporting API

Boss and other approved server integrations can use the same `GET /v1/report` aggregate endpoint with a separate bearer credential configured in the server-only `MAPS_SERVER_READERS` secret. The secret is a JSON object whose keys are high-entropy credentials (at least 32 characters) and whose values are non-empty arrays of approved site keys. Each credential is distinct from the administrator and browser-reader passcodes. A request must omit `Origin`; a request carrying a browser origin is refused even when its credential is valid. This credential does not authenticate collection writes, PIN pairing or reader administration.

The request requires exactly one configured `site`, `page`, `bp`, `from` and `to` filter. `site` must be in that credential's approved site list; `page` must be an exact key in that site's page policy; `bp` is one of `desktop`, `tablet`, `mobile-landscape` or `mobile`; dates are valid UTC calendar dates in `YYYY-MM-DD` form, `from` cannot follow `to`, and the inclusive range is limited to 93 days. Unknown or malformed filters return `400`. A valid range with no totals returns `200` with `{"rows":[]}`. A successful response is `{"rows":[{"kind":"...","label":"...","cell":0,"count":1}]}`: rows are daily totals combined for the requested site, page, layout and dates, grouped by `kind`, `label` and `cell`. Historical rows remain in their original form; absent performance fields are not inferred. Estimate outcomes remain distinct aggregate kinds such as `estimate-attempt`, `estimate-invalid`, `estimate-failed` and `estimate-sent`.

Missing or invalid credentials return `401`; a valid credential requesting a site outside its scope returns `403`; unsupported methods return `405`; failed reads return a generic `500`. JSON responses keep `Cache-Control: no-store`. Browser readers and the existing origin allowlist remain unchanged. The fixture at [test/fixtures/boss-report.json](test/fixtures/boss-report.json) shows historical pacing without settings, current performance and pacing groups, Estimate outcomes and two isolated site datasets. Deployment and secret setup are recorded separately in [the read credential setup note](docs/boss-reporting-read-credential.md); no credential belongs in the fixture or repository.

## Use a PIN on a paired browser

On the Cloudflare-hosted overlay, unlock with the existing reader passcode and choose **Set up PIN**. Enter and confirm six digits with the keypad or your keyboard. The next time you open the overlay in that browser, use your PIN. The pairing covers both Work and Estimate on the same site.

To reset, choose **Use passcode**, unlock with the reader passcode and choose **Change PIN**. Five wrong attempts also send you back to the passcode. A pairing lasts 90 days and each PIN unlock gives you a one-hour report session. Changing the PIN revokes the old pairing and its report sessions.

The browser saves a random pairing key. D1 stores a hash of that key and a PIN verifier keyed with the Worker secret. The keypad accepts PINs only with a valid pairing key. The reader passcode still works for recovery and for browsers you haven't paired.

On an existing Worker, apply the additive D1 migration before deploying the keypad build:

```sh
npx wrangler d1 migrations apply DB --remote
npm run cloudflare:deploy
```

## Reading the maps

| View | What it counts |
| --- | --- |
| Clicks | Mouse clicks and touch taps in the zone grid, including untagged areas. Native keyboard activation contributes to the named count. |
| Movement | Mouse and trackpad pointer movement sampled at up to 8 Hz. Each cell counts at most once per page load per breakpoint. The movement scale uses measured page loads as its denominator. |
| Hover | Dwell and explicit preview triggers. Named badges say which event fired. |
| Estimate runs | Unique runs reaching or advancing from each step. Backtracking and retries within a run do not add a second reach or advance. |
| Estimate enquiries | Runs blocked by validation, attempted, failed or confirmed by the Webflow form. A run can fail and then succeed. The result uses the form's displayed response and sends no field values. |
| Scroll reach and pacing | Page-depth bands, section exposure, clicks after exposure, and measured passes through tagged beats. |
| Friction and feedback | Repeated activations and selected missing responses, plus counts for configured fixed-answer questions. |

A measured page load is attributed to the UTC date on which it first contributes to the selected breakpoint. A resized window can contribute a load to each layout it enters. The overlay shows counts for the chosen date range and breakpoint and draws the geometry when the page matches that breakpoint. The four buckets follow Webflow’s default widths. Create a new zone label when a major layout redesign would make older maps misleading.

Use **Refresh** to fetch the latest counts with the current filters. When the estimate is shown on the final question, add `data-heatmap-final-step` with that question's tracking label to the estimate section. The report shows **Final step** in place of zero advances for that question.

Reports store daily counts. The browser derives paths without query strings or fragments and sends labels, cell IDs and aggregate counts. The server checks labels against the allowlist before writing. The code reads no form values or typed text and stores no cursor trails or visitor IDs. Per-page and per-run deduplication stays in memory. Short-lived receipts prevent duplicate upload retries. The tab’s QA flag contains only an on/off value.

## Madewithpixels staging

The Work section and estimate widget have zone tags in the Webflow Designer. Project links and the estimate navigation have editable tracking labels there. The adapter also labels dynamically generated mobile estimate controls. The markup and stage behaviour were checked on [Webflow staging](https://madewithpixels-dev.webflow.io/).

1. Deploy the Worker and set the API value in [the staging footer snippet](webflow/install.html) to the HTTPS address Wrangler returns. The snippet loads both scripts from that address.
2. Add the snippet to the site footer. It loads on the staging hostname and on the home and estimate pages only. Add [the folio preview hook](webflow/folio-preview-hook.js) inside the existing folio hover preview’s `show()` function, after its visibility and opacity are set. This counts the actual preview reveal, including an image swap, rather than merely counting a hover over a row.
3. Publish to the Webflow staging subdomain. Open `/?mwp-maps-test#portfolio` and `/estimate?mwp-maps-test` in collection tabs. The test flag opts that page in on staging. Enter the passcode in a separate tab with `?mwp-maps` to inspect the counts while keeping that tab out of collection.
4. In the folio, hover until an image appears, activate a project link with the keyboard, then repeat with a phone tap. Use an untagged click to check the coordinate map. On estimate, try Next without an answer, then select an answer, advance, go back and advance again. Verify one reach and one advance per successful step. Check that the overlay follows the tagged sections as you scroll and, after resizing, select the matching breakpoint.
5. The estimate adapter observes the progress marker updated by the engine after a validated stage change. The published six-step Estimate shows the estimate and contact options on Features, which the adapter labels as the final step. For layouts with a separate result or booking route, the existing `mwp:view` event records completion once.

[Webflow staging publishing](https://help.webflow.com/hc/en-us/articles/33961419650067-Webflow-staging-subdomain)

### Verify an existing staging release

The published Webflow loader fetches the scripts from the Worker address. Use the staging publish step when the footer or Webflow markup changes. For a Worker-only update, apply any pending D1 migrations first, deploy the Worker, then check that the published pages fetch the updated scripts. The report endpoint should return `401` without a passcode.

| Check | Where to test | What to verify |
| --- | --- | --- |
| Work and scroll reach | [Work test page](https://madewithpixels-dev.webflow.io/?mwp-maps-test#portfolio) | A project click after the section comes into view counts once. Repeat the click on an ordinary staging visit and check that the totals stay the same. |
| Homepage pacing | [Home test page](https://madewithpixels-dev.webflow.io/?mwp-maps-test) | Scroll through the Folio wall and flick down as you approach the intro. Continue past the pinned intro, then reverse promptly in a repeat test. Verify a catch and pre-catch speed for the intro and marquee, and a return when you cross back within two seconds. An ordinary staging visit should leave the counts unchanged. |
| Navigation jumps | [Home test page](https://madewithpixels-dev.webflow.io/?mwp-maps-test) | From the top, use the menu to jump to Work and then back to Home. Check for one navigation count per crossed beat and no manual pass or return from either jump. Scroll through the same beats in that tab and check that their first full manual passes still count. |
| Estimate step clicks | [Estimate test page](https://madewithpixels-dev.webflow.io/estimate?mwp-maps-test) | Advance from the first two steps and check that each Next click belongs to its own step. Use a separate, agreed test for a confirmed enquiry. |
| Private report and PIN | [Work overlay](https://madewithpixels-dev.webflow.io/?mwp-maps) · [Estimate overlay](https://madewithpixels-dev.webflow.io/estimate?mwp-maps) | Unlock with the saved passcode. Set a PIN, reopen the overlay in the same browser, unlock with the PIN, then check Refresh. Use a real phone to check touch and map alignment. |

The [status log](STATUS.md) records the current Worker version. The [QA record](QA.md) lists the published-site and isolated test results with the remaining checks.

### Check pacing on physical devices

- **Touch:** On iPhone and Android, start from the top of the [Home test page](https://madewithpixels-dev.webflow.io/?mwp-maps-test). Swipe steadily through the Folio wall, intro and marquee. Repeat with a fast swipe in a fresh tab so it counts as a new pass. In the [private Home report](https://madewithpixels-dev.webflow.io/?mwp-maps), select the matching breakpoint and look for the touch rows under **Scroll pacing**. Check each completed pass and compare entry-speed and exposure bands.
- **Frame timing:** On the iPad Air 2 in Safari, alternate the [30-second probe with collection off](https://madewithpixels-dev.webflow.io/?probe=30000) and the [same probe with collection on](https://madewithpixels-dev.webflow.io/?probe=30000&mwp-maps-test). Keep each tab in front, use the same orientation and scroll through the same sections at a similar pace. Warm up both URLs once, then compare at least two runs of each. Save the frame-probe results with **Copy** or a screenshot. Record the performance mode if visible and compare the number and size of slow frames during the scroll. Lite mode skips the beat sampler, so record a Lite run as a separate check.


## Performance settings alongside scroll pacing

The staging adapter enables `MWPMaps.enablePerformanceReport()` on Home and Estimate. Other installs can call the same method after loading the bundled collector and set `performance: true` in that page's backend policy. The existing collection switch still controls all uploads.

The private overlay's **Performance settings** table counts page loads that used each combination of:

- MWPPerf tier: high, mid, low or unknown.
- Configured frame cap: 60, 30, 25 fps or unknown. This is not measured FPS.
- Selected full or Lite mode. This does not prove the Lite stylesheet loaded successfully or every animation obeyed the setting.
- The browser's reduced-motion preference, separately from Lite mode.
- Broad tier selection source: automatic, remembered, forced test, script selected or unknown.
- Primary input type, within the existing page, UTC date and breakpoint filters.

A page load counts once per settings combination and breakpoint, including settings seen after a tier change. These rows can overlap: do not add them together to estimate unique visitors or a mutually exclusive percentage. Missing MWPPerf is reported as unknown, not high performance. No cores, memory, GPU, pixel ratio, raw reason text or visitor identifiers are uploaded. No additional frame-rate loop is installed.

New pacing rows carry the same settings categories and keep the actual scroll input and normal/catch/jump grouping. A settings change interrupts an unfinished pass; it never turns a mixed-settings pass into a completed result for one tier. Historical rows keep their original meanings and have no invented settings. Lite visits still report their settings, while pinned pacing stays off. Performance counts cover opted-in page loads; pacing may cover a sampled subset, so their counts are not interchangeable.

**Source contract:** inspected `src/perf/perf.js` in the MWP site repo at HEAD `6f9fe9b` on 9 December 2026. Reads `MWPPerf.tier`, `.input`, `.fps`, `.reason`, `.stats.lite.on`, the `data-lite` attribute and the browser's motion preference. Observes `mwp:perf`, changes to `data-perf`/`data-lite`, load, resize and existing scroll sampling. This is a local-source check, not proof of the currently published bundle.

**Storage contract:** `perf-profile`, label `settings-v1`, stores its settings group in `cell`. The original 36 input/tier/motion groups remain unchanged. New groups are `36 * (profile + 1) + legacyGroup`; `profile = ((capIndex * 3 + modeIndex) * 3 + preferenceIndex) * 5 + sourceIndex`. Category ordering is defined in `public/pace.js` and must not be reordered. Pacing cells remain `group * 100 + metricBucket`. No database migration is required.

### Check the performance update on staging

Deploy the Worker with its rebuilt assets and updated page policy together. The existing Webflow loader needs no edit or publication for this change. Nothing in this update enables the public domain.

1. In Chrome, open a fresh [high-tier staging test](https://madewithpixels-dev.webflow.io/?mwp-maps-test&perf=high), scroll through a complete Folio pass, and wait for the batch to send. In the [private Home report](https://madewithpixels-dev.webflow.io/?mwp-maps), choose today's UTC date and the matching layout. Expect one additional high / 60 fps cap / Full mode / Forced test load and a matching completed pacing pass.
2. Repeat with a fresh [mid-tier test](https://madewithpixels-dev.webflow.io/?mwp-maps-test&perf=mid). Expect a separate mid / 30 fps cap / Full mode / Forced test row.
3. Repeat with a fresh [Lite test](https://madewithpixels-dev.webflow.io/?mwp-maps-test&perf=low). Expect low / 25 fps cap / Lite mode / Forced test, with no additional pinned pacing pass.
4. Check one opted-in [Estimate load](https://madewithpixels-dev.webflow.io/estimate?mwp-maps-test) in the [private Estimate report](https://madewithpixels-dev.webflow.io/estimate?mwp-maps). No enquiry is needed to check settings.
5. Repeat an ordinary staging visit without `mwp-maps-test`; expect no added settings or pacing counts. Confirm reduced-motion on/off appears separately when changed. Finish with [automatic selection](https://madewithpixels-dev.webflow.io/?perf=auto) to clear the forced test settings.

## Proposed Boss reporting integration

**Proposal only — 9 December 2026.** Michael asked to add tracking now and propose the Boss integration. No Boss code, database or deployment changed.

Add **Website behaviour** under Boss's **Reports**, with a link from the relevant project. Start with madewithpixels staging, clearly labelled as test traffic. Show page, date range and breakpoint filters; performance settings; scroll entry-speed bands and short exposures; section reach and clicks; and Estimate progress and confirmed enquiries. Keep forced-test results visibly separate from automatic selections. Show sample counts, unknown settings and empty/error states. Keep the on-page overlay for spatial heatmaps.

Retain Cloudflare D1 as the source of collected counts. Add a signed-in Boss server endpoint that reads the existing report API on demand, so no second ingestion pipeline or copied database is needed initially. Validate the Boss session and the user's access to the configured site, fix the upstream host server-side, allowlist page/breakpoint/date inputs, and keep the reader credential in a server secret. Never return that credential to the browser, put it in a URL or embed the current overlay as a way to bypass access checks. Preserve private `no-store` responses. A dedicated read-only integration credential is preferable to reusing the master pairing/recovery secret.

Implementation touchpoints inspected in the Boss repo at `ccd6a7a`: `src/pages/ReportsPage.tsx`, `src/App.tsx`, `src/lib/siteHealth.ts`, and `supabase/functions/usage-cloudflare/index.ts`. Boss already has a Reports route and signed-in server-function patterns. The new endpoint must add explicit site access checks; a valid login alone is not a future multi-client access policy.

Build acceptance should cover signed-out refusal, wrong-site refusal, no credential in browser traffic, matching counts against the existing report, filter changes, empty data and upstream failure. Deployment and secret setup remain separate from the build, using Boss's existing Switch on process. Public-site tracking remains the separate R-004 visitor-choice decision.
