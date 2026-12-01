// Insert inside the existing folio preview show(), immediately after scaling it to 1.
// The preview code calls show() only when opening or swapping to the loaded project image.
if (location.origin === 'https://madewithpixels-dev.webflow.io' && active?.dataset.track) {
  window.MWPMaps?.preview(active.dataset.track, active, { x: mouseX, y: mouseY });
}
