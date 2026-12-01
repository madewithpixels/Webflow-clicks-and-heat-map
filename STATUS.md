# Webflow Click/Heat Map - Status

**Stage:** Webflow staging has recorded desktop and phone-width Work clicks and Estimate progress. Refresh and the Estimate final-step update are deployed.  
**Last updated:** 1 December 2026 - Codex  
**Reviewed at commit:** `710ebdf` on `main`.
**Next action:** Check Refresh and the final-step row in an unlocked published report. Finish the physical touch and mobile alignment checks (R-003).  
**Needs Michael:** The unlocked report check uses the saved reader passcode. A real phone can test physical touch.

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
