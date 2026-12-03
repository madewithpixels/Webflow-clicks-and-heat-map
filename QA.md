# Staging verification and second-site pilot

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

- Open the unlocked [madewithpixels staging report](https://madewithpixels-dev.webflow.io/?mwp-maps) with the site's existing passcode or paired PIN and compare the visible reports with the published-site counts above. The hosted fixture has its own credentials.
- Check actual touch, mobile map placement and slow versus fast swipes on the physical phones. Compare the iPad Air 2 frame probe with tracking off and on using the [device steps](README.md#check-pacing-on-physical-devices).
- Estimate failure and confirmation were verified against the isolated fixture. A check of the published site's actual enquiry delivery needs an agreed test recipient.

## Re-run the isolated fixture

Open the relevant QA page with `?mwp-maps-test` in a fresh collection tab. Work through the fixture controls, then select **Upload test counts**. Inspect the private report in a separate tab with `?mwp-maps`. Compare against the counts before the new visit because QA reports aggregate by day. Use only the QA readers for these pages.

To rebuild the fixture, run `node qa/prepare.mjs <QA_D1_UUID>`. The preparation script rejects the database ID from the staging config and writes the disposable Worker's configuration and assets to `.maps/qa-fixture`. The generated adapter uses the QA origins while keeping the Estimate logic from the real staging adapter.

```sh
npx wrangler d1 migrations apply DB --config .maps/qa-fixture/wrangler.json --remote
npx wrangler deploy --config .maps/qa-fixture/wrangler.json
npx wrangler versions upload --config .maps/qa-fixture/wrangler.json --preview-alias fixture
```

For an initial deployment, supply the same separate QA `MAPS_READ_TOKEN` and `MAPS_SITE_READERS` secrets to both Worker versions. The reader map has an independent passcode for each of `qa-main` and `qa-second`. Keep the secrets outside the repo. The Cloudflare [version alias](https://developers.cloudflare.com/workers/versions-and-deployments/version-urls/#aliased-version-urls) shares the QA database with the main QA origin.
