# Controlled staging pacing baseline

## 25 December 2026

I ran two rounds in installed Chrome at 1440 × 900 CSS pixels against the published Home page. Each round used three fresh High / Full visits at each requested rate, followed by a reduced-motion visit and a mid-pass tier change. The first round used browser scrolling directly. The repeat used the site's Lenis scrolling API where present and checked the expected counts. Each run used the staging opt-in and sent controlled test traffic.

The repeat started each pass at about 11,790 px and finished at 16,074 px. The observed pacing intervals were Folio 11,970–12,870 px, intro about 12,483–15,924 px, and marquee about 12,411–15,816 px.

| Section | Completed steady / fast | Steady exposure buckets | Fast exposure buckets | Below 300 ms steady / fast |
| --- | ---: | --- | --- | ---: |
| Folio exit | 3 / 3 | 500–750 ms × 3 | 0–100 ms × 2, 200–300 ms × 1 | 0 / 3 |
| Intro text | 3 / 3 | 2,000–4,000 ms × 3 | 300–500 ms × 2, 750–1,000 ms × 1 | 0 / 0 |
| Logo marquee | 3 / 3 | 2,000–4,000 ms × 3 | 200–300 ms, 300–500 ms, 750–1,000 ms | 0 / 1 |

Requested rates were 800 and 3,600 CSS px/s. The recorded entry bands overlapped or reversed their order. For example, the steady Folio samples were 8–12 screens/s or higher, while the fast Folio samples were in 5–8. The exposure results locate a difference worth repeating. They do not establish the actual entry speed or justify changing scroll depth or catcher strength. A quick reverse recorded one return each for intro and marquee in the repeat. The separate wheel-driven catch verified on the same release day remains useful as a functional check.

## Performance variants

- With Chrome set to reduced motion, both rounds stored a separate High / Full / Reduced motion on load. The other High visits kept their Reduced motion off group.
- Switching High to Mid with Folio, intro and marquee passes in flight stored one High interruption per beat in each round. Neither mixed-settings run stored a completed Folio pass. The High and Mid setting groups appeared on the same load.
- D1 held 27 desktop Home loads after both rounds, up from the 11-load release check. It showed two reduced-motion entries, two Mid entries from the change, and two High interruptions per beat.

## Repeat

From Terminal in the tracker repository, run the staging-only harness with the explicit write flag. It opens a temporary Chrome profile, checks the response from each collection request, and prints the aggregate rows and scroll positions for each controlled visit.

```sh
cd '/Users/michaelauty/Work on MacStudio/Webflow-clicks-and-heat-map'
node qa/staging-pacing.mjs --write-staging-counts
```

Set `MAPS_STAGING_TRIALS` from 1 to 5 to change repetitions per requested rate. Preserve the viewport size, beat version and mode for comparisons. For an animation design decision, repeat with calibrated physical wheel inputs and catch strength, then compare the entry and exposure bands at matching actual speeds. The phone and iPad frame timing checks remain separate.

## Entry-speed clock diagnosis and fix

The read-only diagnostic intercepted collection and traced the position and two clocks around each beat boundary. In the older collector, a geometry refresh could store a sample at 1,449 ms and a delayed animation-frame callback could read a later position while still carrying a frame timestamp of 1,437 ms. That sample could be dropped on the floor or leave the next movement with an artificially short time interval. The collector now timestamps every position with the clock at the point it reads the position. The regression test uses a delayed callback and checks the emitted speed bucket.

The browser harness now caps each scripted scroll increment at 34 ms of travel. This prevents a paused browser frame from catching up with a large artificial jump. Use the read-only trace when comparing the served collector with a local candidate:

```sh
cd '/Users/michaelauty/Work on MacStudio/Webflow-clicks-and-heat-map'
MAPS_STAGING_TRIALS=2 node qa/staging-pacing.mjs --diagnose
MAPS_STAGING_TRIALS=2 node qa/staging-pacing.mjs --diagnose --candidate
```

Diagnostic runs intercept every tracker upload in the test tab and print the position and timing samples locally. The original same-day aggregates include the earlier collector and the uncapped test driver. Use batch-level evidence from the corrected runs or start comparison on a fresh UTC day. These remain browser checks of the instrumentation. A physical wheel trial is still needed before tuning scroll depth or catcher strength.

### Published retest

Worker `1252efd3-2736-4afc-a4dc-431b4d637b46` served the tested collector. At 1440 × 900, the corrected repeat used the same requested 800 and 3,600 CSS px/s rates, two runs per rate.

| Section | Steady entry (screens/s) | Fast entry (screens/s) |
| --- | --- | --- |
| Folio exit | 1–2 × 2 | 3–5 × 2 |
| Intro text | 0.5–1 × 2 | 3–5 × 2 |
| Logo marquee | 0.5–1 × 2 | 3–5, 5–8 |

Each beat completed in all four runs. Chrome's accepted batches showed the separated groups, and D1 added four speed rows to the summed count for each beat. The reduced-motion and mid-pass tier checks passed again. Results reflect scripted scroll under controlled conditions.
