# Boss reporting read credential: deployment and setup

This is a future release and setup note for the tracker-side Boss reporting path. Brief #635 does not authorise a deployment, credential creation or rotation. Do not set the secret until the Worker code has been released through the Boss project card's **Switch on** process.

## Secret format

Create a high-entropy secret for the Boss server, with at least 32 characters. Keep the value in the Boss server's secret store. Do not put it in browser code, a URL, a request log, a fixture or this repository.

The tracker secret `MAPS_SERVER_READERS` is a JSON object mapping that credential to the exact site keys Boss may read. For the current staging integration, its shape is:

```json
{"<Boss-only high-entropy credential>":["mwp-staging"]}
```

Use the approved site key from `webflow/sites.example.json`. An additional site needs to be named in the array explicitly. A key not listed there is refused. Keep this credential different from `MAPS_READ_TOKEN` and every `MAPS_SITE_READERS` value.

## Cloudflare Worker

After the code release is available on the Worker, open the Boss project card in the Agents page and use **Switch on** for the listed secret setup. When the setup asks for `MAPS_SERVER_READERS`, provide the JSON object through Wrangler's secret prompt for the existing Worker. Wrangler's secret prompt does not echo the saved value. Do not put the JSON in a command argument or terminal history.

No D1 migration or Webflow publication is required for this reader. The request is a server-to-server `GET /v1/report` call with the credential in the `Authorization: Bearer …` header and no `Origin` header. Keep the credential on Boss's server; never forward it to the browser.

## Standalone Node host

Set `MAPS_SERVER_READERS` in the host's server-only environment to the same JSON structure. Restart the Node service after setting it. Do not expose this environment value through a browser build or client-visible configuration.

## Check after setup

Use Boss's server endpoint to request one approved site, exact page, supported layout and date range. Confirm it receives aggregate `rows`, and confirm a request for an unlisted site is refused. These checks do not verify a Webflow page or visitor interaction. Keep response bodies and headers private, and do not record the bearer value in test output.
