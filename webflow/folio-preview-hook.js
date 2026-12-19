// Insert inside the existing folio preview show(), immediately after scaling it to 1.
// The preview code calls show() only when opening or swapping to the loaded project image.
if (location.origin === 'https://madewithpixels-dev.webflow.io' && active?.dataset.track) {
  const label = active.dataset.track;
  const queued = window.__mwpStartupQueue?.emit?.('preview', {
    label, x: mouseX, y: mouseY
  });
  if (!queued) window.MWPMaps?.preview(label, active, { x: mouseX, y: mouseY });
}
