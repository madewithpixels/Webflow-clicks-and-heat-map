// Add after landing(target) in the Home page head, then call recordNavigationJump(y)
// immediately before each existing immediate scroll in the menu and hash landings.
function recordNavigationJump(y) {
  if (location.origin !== 'https://madewithpixels-dev.webflow.io') return;
  window.dispatchEvent(new CustomEvent('mwp:navigation-jump', {
    detail: { from: window.scrollY, position: y }
  }));
}
