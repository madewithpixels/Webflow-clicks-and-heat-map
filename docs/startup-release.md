# Early-activity staging release

## Released on 25 December 2026

The website bundle was shipped in `63931eceabcfa6d6c74d22ad28c4387554191b46` and verified byte for byte on jsDelivr. Webflow staging published at 12:36:52 UTC. Active Worker `cedcac69-d33a-46cd-a45a-f9597e18ba77` serves the tested collector and adapter. The Webflow backups were `6b2e62af5508ac785df8fca9` before and `6b2e64299cc02fbea1292ece` after. The pre-release and released code blocks are saved locally under `.maps/startup-release-2026-12-25/`. See [the release record](../STATUS.md#25-december-2026---published-and-verified-early-home-tracking-627-642) for browser and database evidence.

## Preflight record

Before the release, the saved Webflow code had one tracker loader at the end of the **Site footer** with no second loader in **Site head** or **Home** custom code. The previous Site footer pinned `site.min.js` to `e58900a` and the Home footer pins `home.min.js` to `c39c098`. The Site head was 14,633 characters before any changes. Confirm the code lengths, bundle pins and loader location again before writing, since the site has ongoing edits.

The existing Home navigation and site magnet scripts already emit the window events the new Head loader listens for. Keep those events, including when the portfolio preview uses them to avoid revealing a project under a stationary pointer. The existing Folio preview renderer calls the collector directly after revealing the image, and only when the adapter has assigned a tracking label. The [replacement hook](../webflow/folio-preview-hook.js) covers that gap. Insert it in `mwp-webflow/src/site/folio-preview.js` inside `show()`, at the existing tracking block, while keeping the image and animation code. A temporary build from the currently pinned site commit produced a valid 45,661-byte `site.min.js` with the replacement hook. Use the website repository's normal bundle release process for the new immutable pin.

The [Head loader](../webflow/install.html) now attaches the adapter after the document is parsed. The collector can download while it parses. The loader accepts only approved early events from staging Home visits with explicit opt-in. It clears and disables the queue on withdrawal or when the private report opens. Buffered navigation can count an already-completed jump when the current scroll position confirms it landed. The jump never adds a manual pacing pass. A stale event or a jump whose landing cannot be confirmed does not claim a completed jump. No early catch pacing is reconstructed from a motion that finished before the sampler was running.

## Release together

1. Build the tracker assets and run `npm test`, `npm run validate:config` and `npm run qa:browser`. Dry run the Worker deployment. Keep the previous Worker ID and the exact saved Site head, Site footer and Home custom code for rollback.
2. Build and ship only the scoped preview-hook change from the website repository. Verify the new `site.min.js` is available at its immutable jsDelivr URL. Ship the bundle using the approved website Git workflow.
3. With the new website bundle available, deploy the tested tracker Worker and verify the served assets. The staging Worker before this rollout was `2c337073-2bf6-4472-8ef3-53e5aad9200b`.
4. Take a Webflow backup. In the same scoped staging update, append the [Head snippet](../webflow/install.html) to Site head, remove the old footer loader as one complete script block, and update only the Site footer's `site.min.js` pin. Read back all changed blocks. Preserve the other script tags and publish only the staging subdomain.
5. In Chrome, verify one tracker and one adapter load. On an opted-in Home visit, throttle the tracker download and trigger an early menu jump and an actual portfolio preview. Check one expected stored jump per crossed beat and one preview for the project, with no extra manual pass. Confirm an ordinary visit and a private report tab produce no collection. On Estimate, wait for the page tool, advance once and confirm one matching reach and advance. Leave enquiry delivery to the separately agreed inbox test.

The isolated browser suite captured and stored one legacy jump and one early preview while the collector download was held. It checked the loaded page already sat at the jump destination, and that withdrawal refused another preview. This was the release candidate test. The published staging checks subsequently verified the actual Webflow loader and website bundle together.

For rollback, restore the saved Webflow tracker code and site bundle pin and publish to staging. The old footer loader remains compatible with the updated Worker. If the Worker itself regresses, use the previous Worker version and repeat the report and opt-in checks. Do not change the D1 schema or delete aggregates for this release.
