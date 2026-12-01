# Madewithpixels interaction maps

A drop-in browser client, a small Node/SQLite backend and a private overlay drawn on the page being measured. The demo uses a responsive folio and a three-question estimate with seven days of seeded reports.

## Run the prototype

Use Node 24 or later. The local demo has no runtime dependencies.

```sh
npm run demo
```

Open [the local demo](http://127.0.0.1:4173). Select **Open overlay** and enter `mwp-demo-overlay`. Switch between **Clicks**, **Movement** and **Hover**. Resize the browser and choose the matching breakpoint to compare layouts.

To add your own activity, use a fresh tab, enable **Collect demo interactions**, then try the folio and the estimate. Wait ten seconds for the counts to send, then open the overlay. The seeded demo database resets every time the process starts.

Run `npm test` for the collector, estimate transition, overlay placement and database checks.

## Install on a static site or Webflow

Add the versioned script before the closing body tag, or to **Page settings → Custom code → Before `</body>` tag** in Webflow. Set `data-site` to a key from the backend configuration and `data-endpoint` to the HTTPS API base URL. The jsDelivr example assumes the repo and pinned version are publicly readable. The API can also serve the same file at `/maps.js`.

```html
<script defer
  src="https://cdn.jsdelivr.net/gh/madewithpixels/Webflow-clicks-and-heat-map@COMMIT_OR_TAG/public/maps.js"
  data-site="example"
  data-endpoint="https://maps.example.org"
  data-estimate-steps="project,scope,timing,result"
  referrerpolicy="no-referrer"></script>
```

1. Add `data-heatmap-zone="folio"` to the element whose rectangle should hold the map. Add a different zone label to each section. Use the element’s **Settings → Custom attributes** panel in Webflow.
2. Add `data-track="project-example"` to the real link or button. Use lowercase letters, digits, hyphens and underscores. Keep labels stable across style changes. Add the matching pages, zones and labels to the backend config before testing.
3. For a control with its own preview implementation, set `data-track-hover="explicit"`. Call the preview hook from the code that actually opens or swaps the preview. Other named controls record mouse dwell after 300 ms.
4. Connect the existing consent or opt-out control to `window.MWPMaps.setCollectionEnabled(true|false)` after the script loads. The default is off. Call it with the initial consent state and whenever that state changes.
5. Visit a tagged page with `?mwp-maps` and enter the reader passcode. `window.MWPMaps.open()` opens the same overlay. Opening it discards queued activity and pauses tracking for the rest of that tab’s session, even after closing the panel.

[Webflow custom attributes](https://help.webflow.com/hc/en-us/articles/33961389460115-Custom-attributes) · [Webflow page custom code](https://help.webflow.com/hc/en-us/articles/33961357265299-Custom-code-in-head-and-body-tags)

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

D1 records a short-lived receipt and updates the daily totals in one transaction. This lets an upload retry land on any Worker instance without incrementing totals twice. A daily scheduled run removes receipts older than nine days. The collector limits request size and validates the staging origin, page and event labels. These checks constrain the inputs but cannot authenticate a visitor's public collection request.

## Standalone Node backend

Run the non-demo server behind HTTPS on a Node host. Set `MAPS_READ_TOKEN` to a high-entropy secret on the server, `MAPS_CONFIG` to the site configuration path and `MAPS_DB` to a persistent volume. Set `HOST` and `PORT` to suit the host. The default bind address is `127.0.0.1`. Use the example config as a starting point. The Node API is separate from the script served by jsDelivr.

Every report requires the reader passcode. Enter it in the overlay instead of putting it in page markup or a URL. The API checks origin, page, zone and event allowlists on writes. The collector is public by design, so apply request and body limits at the HTTPS edge if exposing it to traffic. Run one instance so the in-memory retry receipts are shared by all requests.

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
