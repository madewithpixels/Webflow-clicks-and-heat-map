# Sunday website launch check

Michael confirmed a Sunday launch target on 25 December 2026. The exact version and cutover time are still open. This record covers the tracker boundary and checks on the published staging build. The website repository owns the domain move, redirects, form setup and release selection. [Website launch checklist](../../mwp-webflow/docs/launch-seo-checklist.md) · [Website roadmap](../../mwp-webflow/ROADMAP.md#r-059--redirect-the-old-sites-addresses-and-move-the-domain)

## Verified after the 25 December staging publish

- Michael published staging at 23:00:55 UTC. All five archived paths in the audit returned HTTP 301 to their expected destinations. Three explicit rules were added in Webflow Publishing. Webflow already redirects the two trailing-slash variants. [Published redirect checks](#repeatable-release-audit-and-legacy-routes)
- Sitemap indexing is off for `/contact-success` and `/estimate-consultation-success`. The audit found both routes return 200 and contain `noindex`, and neither is in the published sitemap. All 45 listed URLs returned 200. `/style-guide` remains listed. [Webflow indexing settings](https://help.webflow.com/hc/en-us/articles/33961368603539-Disable-search-engine-indexing)
- The Home **Email Form** in Designer sends to Webflow, has Michael Auty at `michael@madewithpixels.co.uk` selected for notifications, and redirects to **Contact Success**. Its saved configuration and published confirmation route were verified. End-to-end Home submission and inbox delivery still need a test.
- Webflow confirmed backups `6b2ef4e55508ac785dfe3c52` before the redirect and indexing edits and `6b2ef5815508ac785dfe41c8` after. Both cover 61 pages in Designer.

## Earlier checks on 25 December

- All 47 URLs in the staging sitemap returned HTTP 200 at their listed paths. A deliberately unknown path returned 404. Home, Estimate, Shepherd Machinery, Privacy Policy and both form confirmation routes are present. In Chrome the privacy page scrolled at 1440 × 900 and 390 × 844. [Published staging site](https://madewithpixels-dev.webflow.io/)
- Staging `robots.txt` disallows all crawling. The checked Home, Estimate and Shepherd Machinery HTML had no canonical link. The staging sitemap included `/contact-success` and `/estimate-consultation-success`. Apply and verify the production crawl settings on the chosen build and keep both thank-you pages out of the production sitemap. Check `/style-guide` separately because it is also listed on staging. [Staging sitemap](https://madewithpixels-dev.webflow.io/sitemap.xml)
- Published staging Home and Estimate still load `localdev-1.0.0.js`. The website roadmap calls for it to be absent from production. The tracker loader has its own exact staging-host guard and collection remains off by default. The earlier intro reveal was tested only in Chrome. [Website performance item](../../mwp-webflow/ROADMAP.md#r-230--psi-re-run-after-the-jsdelivr-move-what-is-left-that-can-be-done) · [Tracker loader](../webflow/install.html)
- One authorised staging Estimate reached Webflow and redirected successfully. The private report showed one attempt and one confirmation. Michael confirmed that the email arrived. The public Estimate and Home contact routes still need a check after cutover if included in the release. [Submission evidence](../QA.md#authorised-staging-estimate-submission)
- Both public hostnames failed HTTPS validation during the check. DNS still leads to the legacy Azure app. The new Webflow site had no custom domains attached. Its Publishing settings said a paid Site plan is required to add a custom domain. [Certificate and DNS evidence](r004-visitor-choice.md#staging-switch-and-public-https) · [Webflow site plan and domain setup](https://help.webflow.com/hc/en-us/articles/33961334343827-How-do-I-connect-my-domain-to-Webflow)

## Release gate and cutover smoke check

1. Confirm the specific Sunday build and which enquiry routes it will expose. For each live form, verify the notification destination, send one agreed test, and confirm delivery and the expected success page.
2. Carry the verified redirects and thank-you settings into the selected website build. Use the DNS values Webflow displays for the site's actual custom domains. Verify which hostname is the default and keep the current DNS values and redirect inventory available for recovery. Pointing DNS back to Azure only restores usable HTTPS once the legacy certificate is valid. [Webflow custom domains](https://help.webflow.com/hc/en-us/articles/33961334343827-How-do-I-connect-my-domain-to-Webflow) · [Webflow redirects](https://help.webflow.com/hc/en-us/articles/33961294898835-How-do-I-set-up-redirects-in-Webflow)
3. After publication, check valid HTTPS on the apex and `www`, canonical-host redirection, Home, Estimate if included, one project, Privacy Policy and both configured form outcomes. Check representative legacy redirects, the real 404 behavior, the live `robots.txt` and sitemap, and canonical links on the production URLs. Keep staging separately blocked from indexing.
4. Run `node qa/collection-boundary.mjs` from this repository after public HTTPS works. It checks that the staging switch still cannot enable tracking on the public host. Launching the website with public heatmaps off leaves visitor choice, physical-device tracker acceptance, and the private boss report on their own timelines. [Tracker rollout checklist](r004-visitor-choice.md#rollout-checklist)

## Repeatable release audit and legacy routes

After the staging publish, the audit returned 200 for all 45 sitemap pages and the 45 distinct first-party destinations found in the published HTML. It also checked the two confirmation pages directly. The production check validates canonicals, the crawl rule, the expected apex-to-www route and the absence of LocalDev. The audit reads pages only. Browser form submission and inbox delivery require separate checks.

```sh
python3 qa/launch-audit.py staging --require-estimate --require-confirmation-seo --redirects docs/sunday-legacy-redirects.json
python3 qa/launch-audit.py live --require-estimate --redirects docs/sunday-legacy-redirects.json
```

Use `--require-estimate` for a release that includes Estimate. The live command uses normal HTTPS verification and currently stops at the expired public certificate. The redirect file records expected paths for inspection, independent of whether Webflow currently has the rules configured.

| Path from the archived Azure site | Expected launch destination | Staging after 23:00 UTC publish |
| --- | --- | --- |
| `/index.htm` | `/` | HTTP 301 to expected path |
| `/content-usage/` | `/content-usage` | HTTP 301 to expected path |
| `/content-usage/index.html` | `/content-usage` | HTTP 301 to expected path |
| `/privacy-policy/` | `/privacy-policy` | HTTP 301 to expected path |
| `/privacy-policy/index.html` | `/privacy-policy` | HTTP 301 to expected path |

Sources are the sibling `madewithpixels website/mwp-website` archive at `cd6c7a1`, its sitemap, its saved `web.config` and its two directory index files. The archived Home linked to 54 fragments. The staged Home HTML contains four matching IDs (`about`, `portfolio`, `pricing` and `testimonials`). Webflow's server redirects only receive the URL path. If old portfolio fragment links are still needed, check them in the browser and handle them separately. Standalone archive pages such as `/clients/dolphin/` are outside the prepared redirect set. [Expected redirect paths](sunday-legacy-redirects.json) · [Webflow 301 redirect settings](https://help.webflow.com/hc/en-us/articles/33961294898835-How-do-I-set-up-redirects-in-Webflow)
