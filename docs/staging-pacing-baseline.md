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

## Published wheel and catcher comparison

The Home trial used eight isolated Chrome contexts at 1440 × 900 with the same staging Worker, two repetitions per combination. Chrome positioned the page at 11,790 CSS px before the Folio exit and sent trusted wheel events through its browser input API until it crossed the end of the intro. This simulates mouse-wheel input without a physical mouse or trackpad. The large wheel inputs deliberately crossed the next catcher target in a single pulse. The deltas describe requested movement per event.

| Setting | Wheel delta per event | Folio catch speed reported by the site | Stored pre-catch band across all three beats | Folio glide duration |
| --- | ---: | ---: | --- | ---: |
| High | 280 px | 1,788–1,801 px/s | 1–2 and 2–3 screens/s | 408–410 ms |
| Mid | 280 px | 1,790–1,791 px/s | 1–2 screens/s in both runs | 410 ms |
| High | 1,800 px | 19,559–28,040 px/s | At least 12 screens/s in both runs | 350 ms |
| Mid | 1,800 px | 10,238–35,620 px/s | 8–12 and at least 12 screens/s | 350 ms |

Each run emitted site catches near 12,870 and 16,021 px and recorded one completed caught pass per beat. The later catch used 350 ms in every visit. After HTTP 204 collection responses, the exact `pace-precatch`, `pace-dwell` and `sample` bucket changes matched D1 across 38 rows. Desktop Home sample size increased from 34 to 42. The larger requested delta produced a higher pre-catch band in every pair. Measured fast catch speeds varied substantially, and both tiers used the same catch points. Compare candidate catcher settings at similar measured incoming speeds before changing production values. Physical devices still need touch and frame timing checks.

```sh
node qa/staging-wheel.mjs --diagnose
node qa/staging-wheel.mjs --write-staging-counts
```

The diagnostic intercepts uploads and prints candidate aggregate rows. The second command adds eight opted-in Chrome test visits to published staging and prints the accepted rows for D1 comparison.

### Longer glide candidate

I repeated the eight browser inputs using a 500 ms minimum glide set through the site's tuning variable in those Chrome contexts. The diagnostic intercepted every upload. Every candidate catch used 500 ms, compared with 350–410 ms in the control. The four small-input pairs had Folio catch speeds within 2% of each other. They stayed in the same exposure bands across all three beats in both runs. The closely matched fast Mid pair also stayed in the same bands. Another fast Mid pair moved Folio one exposure bucket, from 200–300 ms to 300–500 ms, with substantially different incoming speeds. The test did not establish an exposure benefit, so the published setting stayed in place.

```sh
node qa/staging-wheel.mjs --diagnose --longer-glide
```

### Longer desktop intro pin

Chrome tested a browser-only change to the published desktop intro minimum height from `350svh` to `410svh`. At 1440 × 900, the pin went from 2,250 to 2,790 CSS px. The added 540 px extended both intro text and marquee beat intervals by 540 px. The Folio exit interval stayed at 900 px.

| Input | Published intro and marquee exposure | Longer pin exposure | Entry-speed evidence |
| --- | --- | --- | --- |
| Steady, 800 px/s requested | 2–4 s in both visits | 4–8 s in both visits | All four runs were in 0.5–1 screens/s. |
| Fast, 3,600 px/s requested | 750–1,000 ms in both visits | 1–2 s in both visits | One control and both candidates were in 3–5 screens/s. The other control was faster, at 8–12 screens/s. |

All passes were measured with the same beat selectors in isolated Chrome contexts. Reduced motion and mid-pass tier changes passed in each run. The results measure time in the tracker’s visible bands. Reading comfort and physical-device behaviour still need review. The candidate was kept out of the published stylesheet and D1.

```sh
MAPS_STAGING_TRIALS=2 node qa/staging-pacing.mjs --diagnose
MAPS_STAGING_TRIALS=2 node qa/staging-pacing.mjs --diagnose --longer-intro
```

#### Visual review of the longer pin

I compared browser captures at 1440 × 900 and 1024 × 768. At the same point just past the published release, the published section had begun to slide out and the next section was visible. The longer candidate still held the text and brand panel together. The last words were still fading in at that checkpoint. At 1024 × 768, the final sentence could still be finishing its fade after the stage released and the opening text moved above the viewport.

| Chrome viewport | Requested pace | Published complete-heading time | Longer pin complete-heading time |
| --- | ---: | ---: | ---: |
| 1440 × 900 | 800 px/s | 2,083 ms | 2,767 ms |
| 1440 × 900 | 3,600 px/s | 100 ms | 250 ms |
| 1024 × 768 | 800 px/s | 1,683 ms | 2,250 ms |
| 1024 × 768 | 3,600 px/s | 0 ms | 133 ms |

Each figure is one controlled pass. The check counts intervals when the last split word has at least 98% text-colour opacity and the heading rectangle fits in the viewport. It is a proxy for seeing the whole heading. It does not account for every obstruction, reading speed, browser, or device.

Keep the published intro for now. Extending the hold helped steady visits and left the complete heading visible for a quarter second or less on these fast passes. The next design change to test is finishing the reveal earlier, then rechecking the complete heading and the transition into the next section.

```sh
node qa/review-intro.mjs /tmp/mwp-intro-review
```

The command saves before-and-after viewport captures for entry, the pinned reading position, and release. It blocks tracker uploads and applies the candidate only inside the browser.

### Earlier desktop text reveal

Two matched Chrome passes per requested pace compared the published word reveal with two browser-only timing changes. Both shortened the word animation's scroll range by 40%, from 1,350 to 810 px at 1440 × 900 and from 1,152 to 692 px at 1024 × 768. The second also reduced the animation's catch-up delay from 1 s to 0.25 s. The intro pin stayed at 2,250 and 1,920 px respectively. The temporary change targeted only the verified intro-word trigger. [How ScrollTrigger defines scrub](https://gsap.com/docs/v3/Plugins/ScrollTrigger/#scrub).

| Viewport and requested input | Published | Earlier reveal, 1 s catch-up | Earlier reveal, 0.25 s catch-up |
| --- | ---: | ---: | ---: |
| 1440 × 900 at 800 px/s | 2,083 ms | 2,683–2,700 ms | 2,967 ms |
| 1440 × 900 at 3,600 px/s | 100 ms | 217 ms | 600 ms |
| 1024 × 768 at 800 px/s | 1,683 ms | 2,183 ms | 2,483 ms |
| 1024 × 768 at 3,600 px/s | 0 ms | 83 ms | 467 ms |

The figures count complete-heading time under the same text-color and viewport rule as the longer-pin review. With the shorter catch-up, the bold closing sentence was fully painted at the 1024 px mid-pin screenshot. The published version was just starting that sentence at the same scroll position. The faster variant is the better candidate for a staging visual review. The fast pass still gave less than a second of complete-heading time, so the test doesn't establish that someone can read the whole paragraph at that pace. A separate check showed the published reduced-motion desktop heading unanimated and fully painted. The published 390 px portrait heading remained in normal document flow and painted fully. The candidate stayed in isolated Chrome.

```sh
MAPS_INTRO_REVIEW_LAPS=2 node qa/review-intro.mjs /tmp/mwp-earlier-reveal --earlier
MAPS_INTRO_REVIEW_LAPS=2 node qa/review-intro.mjs /tmp/mwp-earlier-quicker --earlier --quicker-scrub
```
