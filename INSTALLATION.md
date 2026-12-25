# Reusable installation guide

This package uses one generic collector and report for multiple sites. A site gets a distinct key, allowed origins, page rules, labels and reader passcode. Pages opt in through script settings and documented `data-*` attributes. The collector aggregates approved counts; it does not send form contents, typed text or visitor IDs.

Use the local [responsive demo](demo/index.html) to see navigation, changing component states, a long page, a multi-step estimate funnel and fixed-answer feedback using the generic collector. The [hosted QA pair](QA.md#isolated-hosted-checks) demonstrates two origins using the same collector and database while keeping reports separate; its fixture uses a QA-specific adapter for the simulated Estimate behaviour. Use only the QA pages and their own reader credentials when repeating the hosted check.

## Add a site

1. **Choose a site key and origin.** Add an entry to the server's site configuration. List only exact HTTPS origins you control and each page path separately. Never add a client origin without its explicit authorisation. Do not include passcodes in the file committed to the repository.
2. **Describe allowed labels.** For each page, list zones, events, component states, scroll sections, beats and feedback questions/answers that the page actually uses. Use lowercase stable names with letters, digits, hyphens or underscores. Keep site keys and page paths unique.
3. **Give the site its own reader access.** Configure a distinct high-entropy passcode for the site's key in the server-only `MAPS_SITE_READERS` secret. Keep the administrator `MAPS_READ_TOKEN` server-side as well. Do not put either value in page markup, a URL or a checked-in file. The report checks the request origin and reader scope against the requested site.
4. **Install the generic collector.** Add the shared `/maps.js` script to the page footer, with `data-site` set to that site key and `data-endpoint` set to the backend HTTPS origin. Add optional report switches such as `data-maps-scroll="on"`, `data-maps-feedback="on"` and `data-maps-pacing-sample="0.25"` only for features in the configuration. Connect the site's existing consent control to `window.MWPMaps.setCollectionEnabled(true|false)`; collection defaults off.
5. **Tag authored markup.** Put `data-heatmap-zone="pricing"` on the section whose bounds should hold the map, and `data-track="pricing-cta"` on its actual link or button. Put `data-heatmap-state="menu-open"` on a stateful component wrapper, `data-heatmap-exposure="pricing"` on a section to measure reach, and `data-heatmap-beat="pricing-scroll-v1"` on a scroll beat. For fixed-answer feedback use `data-heatmap-feedback`, `data-heatmap-answer` and `data-heatmap-dismiss` as described in [README's feature attributes](README.md#configure-additional-reports).
6. **Add a site adapter only for behaviour markup cannot express.** Keep it as a separate file loaded after the generic collector. Use the generic `MWPMaps` hooks (`preview`, `beginEstimate`, `estimateTransition`, `refreshPacing` and `paceMotion`) at the point the site's own code confirms a behaviour. Do not copy MWP selectors, menu logic or Estimate internals into a generic install. The MWP-specific adapter and hooks stay under `webflow/` and are not required by this package. For an explicit navigation measurement call `paceMotion('navigation', destination, durationMs)`; for a catch, call `paceMotion('catch', destination, durationMs, approach)` from the site's own navigation code.
7. **Verify before real collection.** First use an isolated fixture and synthetic traffic. Check the configured page, label and feature sets; exercise collection off and on; compare expected report counts; unlock each report with its own reader; and attempt each reader against the other site's origin and site key. Wrong-site access must be refused and the other report must remain empty. Do not use an existing client site as a test target without explicit authorisation.

## Example content and collection choices

The local demo presents the reusable attributes in context: a responsive folio with navigation and component states; long sections with tagged zones and beats; and a step-by-step estimate ending in fixed-answer feedback. Its seeded report is deliberately synthetic. Hosted Site A and Site B in [QA.md](QA.md#isolated-hosted-checks) use separate site keys and readers: Site A's fixed answer is “Yes”, Site B's is “No”, and the report access test rejects cross-site passcodes, PIN sessions and wrong-origin access.

Collection is a site decision. Keep it off until the site's authorised consent or test opt-in enables it. The `?mwp-maps-test` switch is specific to MWP staging, not a generic production opt-in. Don't copy it into another site. Configure the report's allowed page paths and labels explicitly; unknown labels are rejected by the backend.

## Labels and layout changes

Treat a zone label as the identity of one map rectangle. Keep the label when only colour, typography or spacing changes and the measured region still means the same thing. Assign a new label when a redesign changes the region enough that old hotspots would mislead; for example, use `pricing-v2` after replacing a single pricing panel with a materially different layout. Add the new zone to the page allowlist before tagging it. Historical counts stay under the old label, so compare the versions separately.

Treat a beat label as one stable scroll measurement with fixed boundaries and exposure rules. Version it when its start/end bounds, trigger, visible fractions or short-exposure threshold changes (`pricing-scroll-v1` to `pricing-scroll-v2`). Keep the old definition available for historical interpretation, and do not combine the versions as though they measured the same thing. After changing a zone or beat, verify the page at each configured breakpoint and confirm that the map rectangle or beat bounds match the intended content.

## Upgrade checklist

- Read the release notes and check the current collector, backend and database migration versions together.
- Back up the site's current embed and adapter text in its own change record; never overwrite unrelated site code.
- Review the configuration diff: site keys, exact origins, page paths, zones, event labels, states, beats, feedback answers and reader scopes.
- Apply additive database changes before deploying code that requires them. Deploy the collector and backend as a compatible pair.
- Confirm the installed script points at the intended backend and the site's own key. Keep reader credentials server-side.
- Test collection disabled, then an explicitly opted-in synthetic visit. Check one expected click, state change, section reach, funnel step and feedback answer where configured.
- Refresh the site's report and verify its filters and totals. Confirm its reader is refused for the other site's report and the other report has no new rows.
- Check MWP staging separately if the change touches shared collector behaviour. Do not change MWP-specific selectors or hooks as part of another site's install.
- Record local automated results separately from hosted counts and page checks. A responding endpoint alone does not prove a working install.

## Uninstall procedure

1. Disable that site's collection at its own consent switch, then remove the shared collector script and any site-specific adapter/hook from the site pages.
2. Remove only this site's matching entry from the server allowlist and its reader entry from the server-only reader secret. Leave other site entries, shared collector assets and MWP's configuration intact.
3. Deploy the server configuration change through the site's authorised release process. Do not delete shared scripts or data tables used by other sites.
4. Open the removed site's page and confirm no collector request is made. Attempt its old reader against its report and confirm access is refused. Check a second site's collection and report still work.
5. Retain or remove that site's aggregate rows only under the site's agreed data-retention policy. Removing the script or allowlist does not erase historical rows; do not delete them without the required authorisation and an explicit retention instruction.

For Webflow, put the generic embed in the page or site footer code area and use **Settings → Custom attributes** for tags. A site-wide footer embed runs everywhere, so the allowlist and script page guard must exclude unrelated pages. Publish only to an expressly authorised staging destination; this repository's MWP staging footer and adapter are not a template to paste into client sites.

## Check the page policy before release

From the tracker repository, run `node webflow/validate-config.mjs` for the MWP policy or pass another site policy JSON file as an argument. The QA preparation command checks both disposable site policies with the same validator. Fix the reported site, page and field before deploying.

For a new site, match the collector's site key and exact HTTPS origin to the policy, then add its normalised paths and stable zone, event, state, scroll and feedback labels. Keep the old label while older embeds are still served. Give a changed measurement meaning its own label, and record when the page switched so historical reports can still be interpreted. Run the read-only `diagnosePage` check in `webflow/diagnose-page.mjs` after the adapter has tagged the page. Pass the page document and its approved page policy. For MWP Home also pass `{ adapter: 'mwp-home', startup: true }` when checking the early-activity install. The check lists missing configured labels and counts unapproved ones without reporting the page's raw values or contacting the collector.

### Audit the published madewithpixels install

From the tracker repository in Terminal, run:

```sh
cd '/Users/michaelauty/Work on MacStudio/Webflow-clicks-and-heat-map'
npm run qa:diagnose-staging
```

The audit opens published Home and Estimate in fresh Chrome contexts at desktop, tablet, mobile landscape and mobile portrait widths. It checks the loader and adapter, click labels, unique zones, Estimate step order and expected pacing markup. Ordinary visits must attempt zero collection requests. Every collection request is blocked. Each line reports the page, layout and findings. A finding sets a non-zero exit code.

Use `npm run qa:diagnose-staging -- --candidate` to substitute the local adapter while keeping the published Webflow markup and loader. Names reported as missing come from the approved policy. Unknown labels are counted without reproducing their values.
