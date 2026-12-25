// Insert inside the existing folio preview show(), immediately after scaling it to 1.
// The preview code calls show() only when opening or swapping to the loaded project image.
if (location.origin === 'https://madewithpixels-dev.webflow.io' && active) {
  const url = new URL(active.href, location.href);
  const slug = url.origin === location.origin && /^\/portfolio\/([a-z0-9-]+)\/?$/.exec(url.pathname)?.[1];
  const label = active.dataset.track || (slug ? 'project-' + slug : '');
  if (label) {
    const queued = window.__mwpStartupQueue?.emit?.('preview', { label, x: mouseX, y: mouseY });
    if (!queued) window.MWPMaps?.preview(label, active, { x: mouseX, y: mouseY });
  }
}
