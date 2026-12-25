# Tracker overhead benchmark

Run the browser benchmark from the tracker repository in Terminal with the development dependencies and Chrome installed.

```sh
cd '/Users/michaelauty/Work on MacStudio/Webflow-clicks-and-heat-map'
npm run qa:benchmark
MAPS_BENCH_CPU_RATE=4 npm run qa:benchmark
```

The first command runs three trials by default. The second repeats the matrix with Chrome's simulated fourfold CPU slowdown. Set `MAPS_BENCH_TRIALS` to change the number of trials. The historical report is read from Git commit `a6f3d99`. A fresh Chrome context intercepts requests to a synthetic page with eight zones and 96 controls. It runs the same long scroll, menu changes, resize burst and performance-setting change under each mode. Report trials then close the overlay, measure the browser, and reopen and close it four times. No requests go to hosted data.

The script reports each scenario's median across trials. Frame p95 means the 95th percentile of frame intervals during the scripted scroll. Geometry reads count calls on the fixture zones and named controls over 30 idle frames. Heap is measured after a requested garbage collection. Listener totals are Chrome's counts for the page. Collection output measures synthetic upload requests and body sizes.

## 25 December 2026 results

Chrome `159.0.8154.113`, three trials per mode at each CPU setting.

| Scenario | Scroll frame p95, normal / 4× (ms) | Idle geometry reads over 30 frames | Uploads, normal / 4× | Aggregate rows submitted, normal / 4× |
| --- | ---: | ---: | ---: | ---: |
| No tracker | 16.7 / 16.8 | 0 | 0 / 0 | 0 / 0 |
| Collection off | 16.7 / 16.7 | 0 | 0 / 0 | 0 / 0 |
| Collection on | 16.8 / 16.7 | 0 | 2 / 2 | 46 / 46 |
| Lite collection | 16.7 / 16.7 | 0 | 2 / 2 | 43 / 41 |
| Legacy report | 16.7 / 16.7 | 3,120 | 0 / 0 | 0 / 0 |
| Current report | 16.8 / 16.7 | 0 | 0 / 0 | 0 / 0 |

The current report performed zero idle reads where the older report performed 104 per frame. The Full collection scenarios emitted one completed pacing row each. The Lite scenarios emitted settings rows and zero completed pacing rows. The normal-speed Full workload submitted 1,615 bytes and Lite submitted 1,463. Under slowdown those counts were 1,615 and 1,391 bytes.

After the first report closed, the four additional open/close cycles added zero listeners in both versions. The current report retained about 161 KiB at normal speed and 173 KiB under slowdown across those four cycles. The legacy report retained about 161 KiB and 172 KiB. The short run cannot establish long-term heap growth. Frame intervals were refresh-rate limited for this fixture, so it did not demonstrate a frame-rate gain.

## Deterministic check

Run `node --test test/overlay.test.mjs` for the smaller marker-positioning fixture. The old report read two marker rectangles per frame with one zone and one named control. The current report reads those two rectangles on the initial paint and again when a scroll requests a repaint. It leaves no frame queued while idle. The fixture also verifies resize and scroll alignment and that closing removes the scroll listener.

The synthetic browser benchmark is separate from the published Webflow site, physical touch and the iPad Air 2 collection-on/off check.
