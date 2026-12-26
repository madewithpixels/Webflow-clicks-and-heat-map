# Boss reporting read credential: deployment and setup

The private report is live for signed-in staff and reads staging only. On 26 December 2026, Michael authorised setup and switch-on. The scoped reader was provisioned on tracker Worker version `c4fc69cb-1704-4d2d-a27c-339ec4530e1c`, and the boss function went live at version 1. The signed-in report matched the staging counts. [Release evidence](../QA.md#26-december-live-boss-report)

## Secret format

Create a high-entropy secret for the Boss server, with at least 32 characters. Keep the value in the Boss server's secret store. Do not put it in browser code, a URL, a request log, a fixture or this repository.

The tracker secret `MAPS_SERVER_READERS` is a JSON object mapping that credential to the exact site keys Boss may read. For the current staging integration, its shape is:

```json
{"<Boss-only high-entropy credential>":["mwp-staging"]}
```

Use the approved site key from `webflow/sites.example.json`. An additional site needs to be named in the array explicitly. A key not listed there is refused. Keep this credential different from `MAPS_READ_TOKEN` and every `MAPS_SITE_READERS` value.

## Cloudflare Worker

Configure `MAPS_SERVER_READERS` in the approved Cloudflare secret store and the same credential as `WEBSITE_BEHAVIOUR_READ_KEY` in the approved boss function secret store. Preserve any other approved reader entries when updating the Worker secret. Once the scoped reader is configured, Michael can use **Switch on** for the function on the boss project card.

No D1 migration or Webflow publication is required for this reader. The request is a server-to-server `GET /v1/report` call with the credential in the `Authorization: Bearer …` header and no `Origin` header. Keep the credential on Boss's server; never forward it to the browser.

## Standalone Node host

Set `MAPS_SERVER_READERS` in the host's server-only environment to the same JSON structure. Restart the Node service after setting it. Do not expose this environment value through a browser build or client-visible configuration.

## Check after setup

Open **Reports → Website behaviour** as approved staff. Select Home, Desktop and 25 December 2026 in UTC. Match the aggregate totals with the private Webflow Home report. Repeat with Estimate and Mobile portrait to check that layout filtering changes the results. Check an empty day and a signed-in account without the approved site access. Keep response bodies and credential values out of shared output. [Boss activation guide](../../boss/docs/website-behaviour.md#switch-on).

## Local integration rehearsal

Run `node qa/boss-report.mjs` in the tracker repository with the boss checkout at `../boss`. Pass its path as the first argument if it is elsewhere. The script imports the actual Worker, boss report handler and boss report summary. It uses synthetic uploads, a disposable database, and fixture access decisions. The 25 December run against boss checkout `3283e5c` matched browser-reader and boss rows for Home, Estimate, Mobile portrait, an empty Tablet filter and an empty day. It confirmed the server key was refused for browser-origin, other-site and write requests. Missing and unapproved sessions stopped before the Worker was called. Supabase staff access and the live site mapping still need the post-activation check.

The 26 December deployment rehearsal passed again against `3283e5c`. The hosted Worker still needs the scoped server reader before activation. Staging browser access was verified separately through the PIN-protected Estimate report. [Release verification](../QA.md#26-december-post-cutover-and-worker-verification)
