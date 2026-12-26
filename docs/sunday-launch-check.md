# Sunday website launch check

Michael confirmed the site is live at `https://www.madewithpixels.co.uk`. Webflow records the production publish of both custom domains at 11:34:42 UTC on 26 December 2026. The previous benchmarks and Home submission used the 25 December staging release. [Website launch checklist](../../mwp-webflow/docs/launch-seo-checklist.md) · [Website roadmap](../../mwp-webflow/ROADMAP.md#r-059--redirect-the-old-sites-addresses-and-move-the-domain)

## 26 December production verification

- Both HTTPS hostnames worked. The apex returned `301` to `www`, including the Privacy Policy probe with its query preserved. All 44 public sitemap URLs and 46 internal destinations worked, and all six legacy redirects returned `301` to their expected targets. Both confirmation pages returned `200` with `noindex` outside the sitemap. The Home and Estimate forms still point to their intended thank-you pages. This was a read-only check. The Home test inbox and public end-to-end deliveries remain open.
- LocalDev was the only failure reported by the production audit. The published site still loads `localdev-1.0.0.js` on all 44 reviewed sitemap pages. In Chrome at desktop and phone widths the live Contact, Work, project, Estimate and thank-you journeys passed after rejecting analytics. The same checks passed with LocalDev omitted in the browser. Detaching the site header script and publishing it remains a website release action. [Browser evidence](../QA.md#26-december-post-cutover-and-worker-verification)
- The active GA4-only banner passed default refusal, stored refusal, acceptance and two-tab withdrawal in Chrome, Firefox and WebKit with Google and collection requests intercepted. Public heatmaps stayed off, including with the staging test flags. [Consent and tracker evidence](../QA.md#26-december-post-cutover-and-worker-verification)

## Chosen build and Home contact test

- Chrome checked the published Home **Email Form** with blank fields. The browser kept the visitor on Home and focused the Name field. One valid test with the optional telephone left blank reached `/contact-success` and displayed “Thanks”. Webflow saved submission `6b2ef8c56440b9bddb0db81c` at 23:14:13 UTC. Michael can look for `MWP-SUN-HOME-01` to verify inbox receipt. [Submission evidence](../QA.md#authorised-staging-home-contact-submission)
- The pre-cutover audit verified both named staging enquiry forms point to the intended confirmation routes, both confirmations return `200` with `noindex`, all 45 sitemap URLs return `200`, and all five archived aliases redirect permanently. HTTPS on the old Azure hosts was still failing at the time.
- In Chrome, keyboard at 1440 × 900 and emulated touch at 390 × 844 passed the Home Contact and Work navigation, Shepherd Machinery page, all six Estimate questions, Privacy Policy and both confirmation pages. The same checks passed at 1440 × 900 and 670 × 390 when Chrome substituted an empty response for `localdev-1.0.0.js`. This rehearsed the change before cutover. The published staging site still loads the script. These read-only runs produced no form or tracker writes and no page JavaScript exceptions. [Browser rehearsal](../QA.md#sunday-release-browser-rehearsal)

## Verified after the 25 December staging publish

- Michael published staging at 23:00:55 UTC. All five archived paths in the audit returned HTTP 301 to their expected destinations. Three explicit rules were added in Webflow Publishing. Webflow already redirects the two trailing-slash variants. [Published redirect checks](#repeatable-release-audit-and-legacy-routes)
- Sitemap indexing is off for `/contact-success` and `/estimate-consultation-success`. The audit found both routes return 200 and contain `noindex`, and neither is in the published sitemap. All 45 listed URLs returned 200. `/style-guide` remains listed. [Webflow indexing settings](https://help.webflow.com/hc/en-us/articles/33961368603539-Disable-search-engine-indexing)
- The Home **Email Form** in Designer sends to Webflow, has Michael Auty at `michael@madewithpixels.co.uk` selected for notifications, and redirects to **Contact Success**. The later real form test verified the saved submission and confirmation route.
- Webflow confirmed backups `6b2ef4e55508ac785dfe3c52` before the redirect and indexing edits and `6b2ef5815508ac785dfe41c8` after. Both cover 61 pages in Designer.

## Mednet and portfolio bookmark follow-up

- The old Mednet path `/portfolio/mednet-consult` returned 404. The canonical project `/portfolio/mednet` returned 200. I saved the 301 in Webflow Publishing and verified it on staging after the 26 December publish. Webflow confirmed backup `6b2efcec151b842faba0739f` before and `6b2efd319cc02fbea12ea387` after the edit.
- Compared all 40 active archived portfolio cards with the Webflow site. All 39 matched project destinations returned 200 and none of their archived fragments collide with existing staging Home IDs. The two Origin projects share one old link fragment. Provision Recruitment has no corresponding project. The inventory is ready for a later bookmark compatibility change. [Portfolio bookmark inventory](sunday-portfolio-bookmarks.md)

## Google Analytics status on 26 December

Leave the built-in Google tag field in Webflow Site settings → Integrations empty. Webflow reports no built-in Google tags. The published GA4-only consent bundle already contains `G-VRSMQ9CNPH`. The production browser checks observed a single request for that tag per consenting page and zero before consent or after withdrawal. The checks intercepted Google code and data collection. [madewithpixels consent bundle](../../MWP-Cookie-Consent-Banner/sites/madewithpixels/README.md) · [Webflow Google Analytics guidance](https://help.webflow.com/hc/en-us/articles/33961293143059-How-do-I-connect-my-Webflow-site-to-Google-Analytics)

## Earlier checks on 25 December

- All 47 URLs in the staging sitemap returned HTTP 200 at their listed paths. A deliberately unknown path returned 404. Home, Estimate, Shepherd Machinery, Privacy Policy and both form confirmation routes are present. In Chrome the privacy page scrolled at 1440 × 900 and 390 × 844. [Published staging site](https://madewithpixels-dev.webflow.io/)
- Staging `robots.txt` disallows all crawling. The checked Home, Estimate and Shepherd Machinery HTML had no canonical link. The staging sitemap included `/contact-success` and `/estimate-consultation-success`. Apply and verify the production crawl settings on the chosen build and keep both thank-you pages out of the production sitemap. Check `/style-guide` separately because it is also listed on staging. [Staging sitemap](https://madewithpixels-dev.webflow.io/sitemap.xml)
- Published staging Home and Estimate still load `localdev-1.0.0.js`. The website roadmap calls for it to be absent from production. The tracker loader has its own exact staging-host guard and collection remains off by default. The earlier intro reveal was tested only in Chrome. [Website performance item](../../mwp-webflow/ROADMAP.md#r-230--psi-re-run-after-the-jsdelivr-move-what-is-left-that-can-be-done) · [Tracker loader](../webflow/install.html)
- One authorised staging Estimate reached Webflow and redirected successfully. The private report showed one attempt and one confirmation. Michael confirmed that the email arrived. The public Estimate and Home contact routes still need a check after cutover if included in the release. [Submission evidence](../QA.md#authorised-staging-estimate-submission)
- Both public hostnames failed HTTPS validation during the check. DNS still leads to the legacy Azure app. The new Webflow site had no custom domains attached. Its Publishing settings said a paid Site plan is required to add a custom domain. [Certificate and DNS evidence](r004-visitor-choice.md#staging-switch-and-public-https) · [Webflow site plan and domain setup](https://help.webflow.com/hc/en-us/articles/33961334343827-How-do-I-connect-my-domain-to-Webflow)

## Release gate and cutover smoke check

1. Before publishing, check the chosen release still matches the tested staging build and take a Webflow backup if any settings or content have changed. Carry the verified redirects and thank-you settings into production. Detach the applied `LocalDev` script (`localdev` v1.0.0 in the site header) for the production publish. The registered script can be reapplied to the header if the staging `?local` workflow needs it. [Website performance item](../../mwp-webflow/ROADMAP.md#r-230--psi-re-run-after-the-jsdelivr-move-what-is-left-that-can-be-done)
2. Attach the two production hostnames after the site has a paid plan. Use the DNS values Webflow displays for the actual site. Set `www` as the default domain and set the global canonical to `https://www.madewithpixels.co.uk` at launch. Keep the staging indexing block and verify the production crawl settings. [Webflow custom domains](https://help.webflow.com/hc/en-us/articles/33961334343827-How-do-I-connect-my-domain-to-Webflow) · [Webflow default domain](https://help.webflow.com/hc/en-us/articles/33961339571475-Set-a-default-domain) · [Webflow canonical tags](https://help.webflow.com/hc/en-us/articles/33961263684115-Set-canonical-tags-to-improve-SEO)
3. After publication, check valid HTTPS on the apex and `www`, a permanent redirect that retains paths and queries, Home, Estimate, one project and Privacy Policy. Run the public audit for the legacy redirects, 404, `robots.txt`, sitemap, canonical tags, both thank-you pages and absence of LocalDev. Send an agreed test through each enabled form and verify Webflow receipt, the redirect and inbox delivery.
4. Run `node qa/collection-boundary.mjs` from this repository after public HTTPS works. It checks that the staging switch still cannot enable tracking on the public host. Launching the website with public heatmaps off leaves visitor choice, physical-device tracker acceptance, and the private boss report on their own timelines. [Tracker rollout checklist](r004-visitor-choice.md#rollout-checklist)

### DNS recovery baseline

Public DNS on 25 December still returned an apex `A` of `13.69.68.16` and a `www` CNAME of `madewithpixels-website.azurewebsites.net`. No apex `AAAA` appeared in the query. The nameservers were `ns0.lcn.com`, `ns1.lcn.com` and `ns2.lcn.com`. Mail went to `mx0.lcn.com` and `mx1.lcn.com`, both priority 10. Use the actual Webflow instructions for web records and preserve mail and nameserver settings. Recheck the live DNS settings immediately before making changes. Pointing DNS back to Azure only restores usable HTTPS once the old certificate is valid.

## Repeatable release audit and legacy routes

After the staging publish, the audit returned 200 for all 45 sitemap pages and the 45 distinct first-party destinations found in the published HTML. It also checked the two confirmation pages directly. The production check validates canonicals, the crawl rule, the expected apex-to-www route, the absence of LocalDev and the saved Mednet redirect. The audit reads pages only. Browser form submission and inbox delivery require separate checks.

```sh
python3 qa/launch-audit.py staging --require-estimate --require-confirmation-seo --redirects docs/sunday-legacy-redirects.json
node qa/sunday-browser.mjs
python3 qa/launch-audit.py live --require-estimate --redirects docs/sunday-legacy-redirects.json
node qa/sunday-browser.mjs --live
node qa/production-consent.mjs
```

Use `--require-estimate` for a release that includes Estimate. The live command uses normal HTTPS verification and currently flags LocalDev. The redirect file records the required paths in both environments.

| Old URL path | Expected launch destination | Staging verification |
| --- | --- | --- |
| `/index.htm` | `/` | HTTP 301 to expected path |
| `/content-usage/` | `/content-usage` | HTTP 301 to expected path |
| `/content-usage/index.html` | `/content-usage` | HTTP 301 to expected path |
| `/privacy-policy/` | `/privacy-policy` | HTTP 301 to expected path |
| `/privacy-policy/index.html` | `/privacy-policy` | HTTP 301 to expected path |
| `/portfolio/mednet-consult` | `/portfolio/mednet` | HTTP 301 after 26 December publish |

Sources are the sibling `madewithpixels website/mwp-website` archive at `cd6c7a1`, its sitemap, its saved `web.config` and its two directory index files. The archived Home linked to 54 fragments. The staged Home HTML contains four matching IDs (`about`, `portfolio`, `pricing` and `testimonials`). Webflow's server redirects only receive the URL path. If old portfolio fragment links are still needed, check them in the browser and handle them separately. Standalone archive pages such as `/clients/dolphin/` are outside the prepared redirect set. [Expected redirect paths](sunday-legacy-redirects.json) · [Webflow 301 redirect settings](https://help.webflow.com/hc/en-us/articles/33961294898835-How-do-I-set-up-redirects-in-Webflow)
