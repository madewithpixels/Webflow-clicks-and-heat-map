# Webflow Click/Heat Map - Roadmap

**Last updated:** 1 December 2026 - Codex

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

**State:** in progress · **Evidence:** verified (live) · **Acceptance:** pending  
**Task:** 43612572 in your boss list
**Depends on:** R-002  
**Covers:** R-001, R-002  
**Exit criteria:** Publish the staging loader and preview hook to the Webflow subdomain. Verify Work click and preview counts, keyboard or touch activation, map placement on scroll and resize, and one reach and advance per valid Estimate transition. On the current Estimate, Features is the final step and displays the estimate and contact form. Verify ordinary staging visits leave collection off and the report opens with the reader passcode.  
**Evidence links:** Michael's screenshots and the controlled Chrome checks in [STATUS.md](STATUS.md) cover the [Work overlay](https://madewithpixels-dev.webflow.io/?mwp-maps) and [Estimate overlay](https://madewithpixels-dev.webflow.io/estimate?mwp-maps). The [overlay test](test/overlay.test.mjs) checks resize alignment and report refresh.  
**Progress:** Desktop mouse and keyboard clicks, scroll alignment, opt-in, Estimate backtracking and final-step reach were verified against the hosted reports. D1 confirmed the phone-width Work click in the mobile bucket. A fresh staging visit loaded the deployed Refresh control and Features final-step marker. The unlocked report check for these updates, physical touch, and visual alignment in a published mobile report remain open.

### R-004 · Decide whether to use the heatmap on the live site

**State:** planned · **Evidence:** none · **Acceptance:** pending  
**Task:** 43612573 in your boss list
**Depends on:** R-003  
**Exit criteria:** Use the staging results to decide whether to enable collection on the live domain. If approved, agree where it runs, connect the visitor choice, and check traffic and database write costs before enabling it.
