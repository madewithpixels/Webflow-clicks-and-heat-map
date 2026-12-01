# Webflow Click/Heat Map - Decisions

## D-001 - Draw maps over the page being measured

**Status:** Accepted  
**Qualifier:** Technical - implemented by Codex, 1 December 2026.  
**Date:** 1 December 2026

Load a browser script and draw the private overlay against named page sections. Show daily counts by layout, page and chosen date range.

**Rationale:** The published layout is the reference for interpreting a click or hotspot. Sections and named controls give the counts meaning even where several actions sit close together.  
**Consequence:** Major layout changes should get a new zone label so the map dates continue to describe comparable layouts.  
**Source:** [README.md](README.md) and [browser tracker](public/maps.js).

## D-002 - Host the staging API and scripts on Cloudflare

**Status:** Accepted  
**Qualifier:** Michael approved the Cloudflare approach in chat on 1 December 2026.  
**Date:** 1 December 2026

Serve the two browser scripts and the API from one Worker and store counts in D1. Keep the local Node and SQLite demo for development.

**Rationale:** One deployment serves the scripts and API. D1 keeps the SQLite data shape close to the prototype and supports writing totals and their retry receipt together.  
**Consequence:** The first install uses the Worker address. Database usage should be measured before visitor collection is enabled.  
**Source:** [Worker](worker.mjs), [Wrangler config](wrangler.jsonc) and [D1 migration](migrations/0001_interaction_maps.sql).

## D-003 - Make staging collection opt-in per test page

**Status:** Accepted  
**Qualifier:** Technical - implemented by Codex, 1 December 2026.  
**Date:** 1 December 2026

Enable collection only when a tester opens a supported staging page with `?mwp-maps-test`. Read reports in a separate tab with `?mwp-maps` and the reader passcode.

**Rationale:** Test interactions are attributable to deliberate checks. Reviewing a report pauses collection in that tab.  
**Consequence:** A live install needs its own explicit collection and visitor-choice setup.  
**Source:** [Staging loader](webflow/install.html) and [collector tests](test/collector.test.mjs).

## D-004 - Use a keypad after pairing the browser

**Status:** Accepted

**Qualifier:** Michael approved one-time pairing and keeping the passcode as a reset mechanism on 1 December 2026.

**Date:** 1 December 2026

Use the existing reader passcode to pair a browser. The reader chooses and confirms a six-digit PIN on the keypad. Limit attempts against each pairing and issue a short-lived report session after a successful unlock.

**Rationale:** A paired browser can use the keypad for everyday access. The longer reader passcode remains the recovery credential.

**Consequence:** The existing Worker needs the reader-device migration before it can offer PIN pairing.

**Source:** [Overlay](public/maps.js), [reader PIN code](reader-pins.mjs) and [Worker tests](test/worker.test.mjs).
