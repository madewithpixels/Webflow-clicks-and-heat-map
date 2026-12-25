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
