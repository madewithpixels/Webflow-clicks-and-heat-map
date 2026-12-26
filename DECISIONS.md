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


## D-005 - Record bounded performance settings with scroll pacing

**Status:** Accepted
**Qualifier:** Technical — settled by Codex, 9 December 2026, under Michael's request to track the site's adaptive performance choices.
**Date:** 9 December 2026

Read the existing MWPPerf outcome rather than building another device detector or frame sampler. Store approved settings categories as aggregate counts and attach them to new pacing groups. Record selected caps separately from any claim about measured frame rate. Preserve old group meanings; interrupt a pass if its settings change. Count Lite settings without enabling pinned timing in Lite.

**Rationale:** Lets the report compare the experience selected by the site with observed scroll behaviour, without sending raw hardware signals or pretending old counts contained settings they never measured.
**Consequence:** Page-load settings counts can overlap after a change and must not be summed as unique visitors. Runtime FPS and stylesheet-load success are not measured by this feature. The existing staging opt-in, allowlist and private report access remain in force.
**Source:** [Implementation and storage contract](README.md#performance-settings-alongside-scroll-pacing); R-018.

## D-006 - Give approved servers a read-only aggregate credential

**Status:** Accepted
**Qualifier:** Technical — settled by Codex, 19 December 2026, under D-096, for the tracker-side R-019 brief.
**Date:** 19 December 2026

Use a dedicated server-only bearer credential for aggregate report reads. Map each credential to an explicit list of approved site keys. Accept it only for `GET /v1/report` requests without a browser `Origin`; preserve the existing browser reader and origin checks. Keep report filters exact and bounded, return an empty row list for an empty result, and use a generic private error response when a read fails.

**Rationale:** Boss needs to read the existing aggregates without reusing the administrator or browser pairing credential, gaining collection-write access, or seeing other sites' data.

**Consequence:** A Boss server must keep the credential secret and request only approved sites. Deployment and secret setup remain separate from this implementation. The Boss endpoint must still enforce signed-in user and project access.

**Source:** Brief #635; [read-only report contract](README.md#read-only-server-reporting-api).

## D-007 - Approve the initial public heatmap scope and budget

**Status:** Accepted for scope, wording and planning budget. Production switch-on pending.

**Date:** 26 December 2026

Collect daily totals on Home and Estimate after visitors accept analytics. Count clicks, pointer movement, scroll reach and Estimate progress alongside broad screen and display settings. Keep the totals for 365 days and use the agreed cookie banner and Privacy Policy wording.

Use 250 opted-in page loads per day for the initial capacity budget. Michael expects fewer than 250 visitors a day. Check observed Home and Estimate traffic and account usage against the plan.

**Source:** Michael in chat on 26 December, confirming item 1 and saying “budget agreed” for item 2. [Approved wording and release steps](docs/r004-visitor-choice.md#decisions-for-michael) · [Capacity model](docs/operations.md#public-rollout-budget)

## D-008 - Hold public heatmaps until the site is ready

**Status:** On hold at Michael's request.

**Date:** 26 December 2026

Leave the GA4-only banner live and public heatmap collection off while website work continues. Resume when Michael says he is happy with the site and asks to switch on. Use the scope, wording and budget in [D-007](#d-007---approve-the-initial-public-heatmap-scope-and-budget) when preparing that release.

**Source:** Michael in chat on 26 December, “Let’s leave it off for now. Site still needs work and no one will be looking at it this week. We’ll turn them on once I’m happy”.
