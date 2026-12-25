import assert from 'node:assert/strict';

export async function useLongerIntro(page, entryUrl) {
  await page.route(entryUrl, async route => {
    const current = await route.fetch();
    const html = await current.text();
    assert.ok(html.includes('<head>'));
    await route.fulfill({ response: current, body: html.replace('<head>',
      '<head><style>@media (min-width: 992px) { #about.intro { min-height: 410svh !important; } }</style>') });
  });
}
