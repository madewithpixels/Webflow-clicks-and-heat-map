# Tracker overhead benchmark

This is a repeatable local check of the private report's marker positioning. It uses the same synthetic report data, one heatmap zone and one named control each time. The deterministic fixture is `test/overlay.test.mjs`; it counts geometry reads and queued animation frames without relying on a device clock.

## Recipe

1. Run `node --test test/overlay.test.mjs` from the project folder.
2. In the overlay test, load the fixed synthetic report and draw its zone and control markers.
3. Drain the initial paint frame, leave the page idle, then trigger one scroll and one resize. Compare geometry reads and pending frames.
4. Close the overlay and check that its scroll listener is removed. The same fixture checks map alignment after scrolling and resizing, breakpoint changes, report refresh and a failed refresh.
5. For collector semantics, run the matching opt-in/off, scroll, resize, settings and Lite regressions in `test/collector.test.mjs` and `test/pace.test.mjs`. Compare aggregate rows as counts; do not reinterpret them as visitors.

## Before and after

The baseline is the prior `public/maps.js` in commit `a6f3d99`. With one zone and one named control drawn, `paintPositions` read both rectangles and scheduled another frame continuously. That is 2 layout reads per frame while the report stayed open, including idle time; the callback kept one frame pending.

The updated fixture observes 2 geometry reads for the initial paint, 2 for a requested scroll repaint, and no pending frame while idle. Resizes request a single paint and the existing report redraw path still follows breakpoints. Closing removes the added scroll listener. Collection counts and their meanings are unchanged.

## Limits

This deterministic fixture measures pending frame work and geometry-read counts, not actual frame duration, heap growth, or browser-wide listener totals. It cannot establish a desktop throttling result or the physical iPad Air 2 comparison. The broader synthetic page scenario (dense controls, long scrolling, resize bursts, menu and performance-setting changes, and repeated report opening) remains a manual browser exercise; no claim about those timing or memory results is made here.
