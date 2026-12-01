# Webflow Click/Heat Map - agent instructions

**Owner:** Michael Auty  
**Repository:** `madewithpixels/Webflow-clicks-and-heat-map`  
**Local folder:** `/Users/michaelauty/Work on MacStudio/Webflow-clicks-and-heat-map`  
**Webflow staging:** `https://madewithpixels-dev.webflow.io`

## Working in this repo

1. Start with [STATUS.md](STATUS.md), then read the relevant parts of [SCOPE.md](SCOPE.md), [ROADMAP.md](ROADMAP.md) and [DECISIONS.md](DECISIONS.md). Check Git history and working-tree status before editing.
2. Use the shared `project-docs` conventions. Record work state, evidence and Michael's acceptance separately. Cite the test, page or commit that supports each claim.
3. In a registered boss session, read the inbox and follow the active brief. Record progress and the final status of work there when the session calls for it. Michael directs task changes and acceptance.
4. Keep unrelated edits intact. Check for an active night-shift run before committing. Git pushes are Michael's decision.

## Testing and deployment

- The [README](README.md) covers the demo, tests, Cloudflare deployment and the staging checklist. Run `npm test` after code changes.
- Preserve the site allowlist, staging opt-in and private report access. Keep the Cloudflare read secret out of repo files, Webflow code and URLs.
- Before authorised Webflow changes, check the current footer and follow the site's backup requirements. Publish only to the authorised destination. The current roadmap covers the Webflow staging subdomain.
- Record the local tests, hosted backend checks and published Webflow checks separately. A reachable API is evidence of availability. A verified staging report also requires a test interaction, a successful write and the expected count.
