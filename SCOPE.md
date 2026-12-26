# Webflow Click/Heat Map - Scope

**Owner:** Michael Auty  
**Baseline:** 1 December 2026

## Purpose

Give Michael a low-cost way to see where people interact with Webflow pages. Start with the madewithpixels Work section and estimate tool. The prototype combines click maps, desktop mouse coverage, portfolio previews and estimate step counts in a private overlay on the page.

## Principles

- **S-01 · Show interactions in context.** Draw maps over the section that generated the data. Keep desktop, tablet and both phone layouts separate so hotspots line up with the right layout.
- **S-02 · Use stable names for meaningful actions.** Count labelled links and controls, actual portfolio preview reveals, and validated estimate progress. Keep the names stable when styles change.
- **S-03 · Keep collection small.** Aggregate in the browser and persist daily counts. Measure desktop movement as coverage per page load. The collector accepts counts and approved labels. Form values, typed text and visitor identifiers stay outside the data model.
- **S-04 · Keep reports private.** The reader passcode belongs in the Worker secret and Michael's password manager. Test staging with deliberate opt-in and pause collection in a tab once the overlay opens.
- **S-05 · Compare only supported aggregate measures.** A report may compare two explicitly chosen date ranges for the same site, page and layout. Show counts with rates and differences, preserve overlapping settings counts and historical unknown settings, and keep coarse pacing buckets and navigation jumps distinct. Exports contain aggregate rows and selected filters only.

## First release

- Webflow staging Home and Estimate pages, using `data-heatmap-zone` and `data-track` attributes.
- Clicks and taps by heatmap cell, named activations including keyboard, pointer movement coverage, and hover or preview counts.
- Estimate runs showing how many reach and advance from each step, with each step counted once per run.
- Date range and layout filters in an on-page overlay, a Cloudflare Worker and D1 for hosted staging, and a local demo with seeded data.

The first release is ready for review when a staged test produces the expected maps and step counts, the overlay follows the page when it scrolls, and ordinary staging visits leave collection off. Live-domain rollout and a Webflow Designer panel are separate scope decisions.

## Later releases

Extend the private report with scroll depth, section exposure and animation pacing, plus an Estimate funnel that reaches a confirmed enquiry. The [roadmap](ROADMAP.md) also covers maps for different component states, signs of interaction friction, fixed-answer feedback and a reusable site install. These features use browser-side aggregation and the existing collection switch. Live collection follows the visitor-choice decision in R-004.

Michael requested performance settings alongside pacing on 9 December 2026 (R-018), plus a proposal for private reporting in Boss (R-019). The proposed Boss view reads the existing counts; its build is tracked separately from the tracker features.

Michael requested dark and light preference counts on 26 December 2026 (R-021). The report counts the browser's preference once per measured page load, without identifying visitors or reading a site's own theme switch.

On 19 December 2026 Michael selected the proposed comparison extension (R-020). It compares two date ranges for the same site, page and layout; reports section reach, named interactions, Estimate step progress and pacing where the aggregate denominators support a meaningful measure; and offers a downloadable aggregate JSON export. Comparisons do not estimate unique people from overlapping settings rows, merge navigation jumps with manual pacing, or infer exact percentiles from histogram buckets.

Linked cross-page journeys and session replay are research items. Any implementation that stores linked visits or recordings needs a separate decision on data collection, visitor choice and retention.

The [status log](STATUS.md) records which reports are deployed on staging and which checks remain.

**Source:** The project brief and the install, backend and map behaviour described in [README.md](README.md).
