# Tracker release and recovery

## What the workload measured

Run `node qa/operations.mjs` from the repository. It sends synthetic batches through the Worker against disposable SQLite with the real D1 schema and Worker SQL.

| Aggregate rows in one POST | JSON bytes | SQLite rows changed | Rows changed on repeating the receipt |
| ---: | ---: | ---: | ---: |
| 1 | 141 | 2 | 0 |
| 25 | 684 | 26 | 0 |
| 192 | 4,617 | 193 | 0 |

Each accepted batch changed one receipt and one total per aggregate row. A report covering the resulting data returned 192 grouped rows. SQLite change counts exclude index writes. Report rows returned are a response-size measure. For D1 billing, use the query's `meta.rows_read` and `meta.rows_written` or the dashboard's D1 usage graph. Inspect the busiest day and the combined account usage before changing collection scope. [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) · [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/)

### Example traffic scenarios

Assume two accepted 25-row batches per opted-in visit, 10% extra POSTs for receipt retries, up to one CORS preflight per POST, and one receipt index write per accepted batch. Add the report reads, PIN requests and other workloads on the Cloudflare account separately.

| Opted-in page loads per day | Collect POSTs including retries | Collect requests including upper-bound preflights | Estimated D1 rows written before cleanup |
| ---: | ---: | ---: | ---: |
| 100 | 220 | 440 | 5,400 |
| 1,000 | 2,200 | 4,400 | 54,000 |
| 5,000 | 11,000 | 22,000 | 270,000 |

With those assumptions, 5,000 opted-in loads a day would exceed the current Workers Free D1 write allowance of 100,000 rows per day. Over 30 days it would use about 8.1 million D1 writes before cleanup, within the paid plan's 50 million included monthly writes if the account has that much capacity available. The cost model is most sensitive to accepted batches per visit, rows per batch, and how much of the site's traffic opts in. Peak day traffic matters for the Free allowance. [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/)

### Staging workload for a live rollout decision

On 25 December 2026, controlled Chrome visits exercised the published staging collector. The table uses the aggregate request bodies from those visits. The Estimate rehearsal used the served tracker and mocked form responses with an in-memory database. The receipt and totals statements ran through the same Worker code. This measures the test interactions and selected flush times. Public traffic, opt-in rates and accounting usage remain inputs to the rollout decision.

| Visit | Collection POSTs | Aggregate rows per visit | JSON bytes per visit | Estimated D1 writes per visit |
| --- | ---: | ---: | ---: | ---: |
| Ordinary Home and Estimate, four layouts | 0 | 0 | 0 | 0 |
| Desktop Home, eight wheel visits | 1 | 15–21 | 653–900 | 17–23 |
| Phone-size Home, swipes and a Work tap | 2 | 19–23 | 872–1,034 | 23–27 |
| Estimate, six questions, validation, failure and redirect | 2 | 53–58 | 2,206–2,325 | 57–62 |

Add one receipt row and one receipt-index write to each accepted batch. The published Estimate rehearsal stored 53 aggregate rows and two receipts in SQLite, for 55 table writes. The estimate of 57 D1 writes includes the two index writes. D1 staging had 46 measured loads across Home and Estimate and 52 accepted receipts before the two new emulated touch trials. The usage snapshot query itself wrote zero rows. [Cloudflare D1 billing metrics](https://developers.cloudflare.com/d1/platform/pricing/#billing-metrics)

An example mix of 80% Home at 27 writes and 20% Estimate at 62 writes yields 34 estimated writes per opted-in load. Budget two accepted POSTs per load with 10% additional requests for retries. A receipt retry consumes another request but leaves the aggregate totals unchanged.

| Opted-in loads per day | Collection POSTs including retries | Estimated D1 writes per day |
| ---: | ---: | ---: |
| 250 | 550 | 8,500 |
| 1,000 | 2,200 | 34,000 |
| 5,000 | 11,000 | 170,000 |

If a deployment adds headers that trigger preflights, allow up to one additional request per collection POST. D1 Free includes 100,000 writes daily, so 5,000 opted-in loads in this model exceeds that allowance even before cleanup and other database activity. The public budget below includes the separate live retention index and account baseline. [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) · [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/)

On 25 December the site’s Webflow Analyze endpoint returned HTTP 403 `Analyze entitlement required` for the Home and Estimate pageview query covering 25 November through 24 December UTC. Peak public traffic remains unverified.

## Public rollout budget

On 26 December, Cloudflare's `d1AnalyticsAdaptiveGroups` reported combined account usage by UTC day. From 12 through 25 December, the busiest complete day for writes was 25 December with **1,051 rows written** and **16,005 rows read**. The account subscription response listed Teams Free Base with no Workers Paid subscription. The model uses the Workers Free allowances of 100,000 writes and 5 million reads per day. The observed peak leaves 98,949 writes before new public traffic and cleanup. [D1 account analytics](https://developers.cloudflare.com/d1/observability/metrics-analytics/) · [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/)

The latest `mwp-2` rehearsal on copies of the published pages produced two Home batches with 13 aggregate rows and one Estimate batch with 42 rows in each viewport. Applying one receipt and receipt-index write per batch and up to one live index write per aggregate row, those visits model up to 30 writes for Home and 86 for Estimate. Use **66 writes per opted-in load** for an 80% Home, 20% Estimate mix. That adds up to two writes for the browser colour preference to the earlier 64-write staging model. Longer visits, a larger Estimate share, report reads, cleanup and concurrent account activity need separate allowance. [Rehearsal evidence](../QA.md#26-december-browser-colour-preference)

| Opted-in Home and Estimate loads per UTC day | Modeled maps writes | Modeled account writes with the observed baseline |
| ---: | ---: | ---: |
| 250 | 16,500 | 17,551 |
| 1,000 | 66,000 | 67,051 |
| 1,500 | 99,000 | 100,051 |

26 December was the cutover day and only a partial UTC day at the time of the check. Michael approved the initial budget of 250 opted-in page loads per day and expects lower daily visitor traffic. Compare representative public Home and Estimate load counts and their split with the model before switch-on. Use total eligible loads as a stress case when consent rates are unknown. The candidate has no sampling or daily volume cap. Check combined D1 writes and collection errors during the first release window and after the first full UTC day. If activity exceeds the agreed budget, pause public collection using the Worker flag and recheck the traffic mix and accounting usage. [Approval](../DECISIONS.md#d-007---approve-the-initial-public-heatmap-scope-and-budget) · [Switch-on runbook](r004-visitor-choice.md#switch-on-runbook)

## Check growth without deleting data

Open Terminal in this repository. Use the existing, authorised database binding to run the count-only query against its remote database.

```sh
cd '/Users/michaelauty/Work on MacStudio/Webflow-clicks-and-heat-map'
npx wrangler d1 execute DB --remote --command "$(sed '/^--/d' qa/maintenance-preview.sql)"
```

The output gives totals and eligible row counts for two existing expiry rules and three possible totals windows. The query returns counts only. A dry run on the synthetic fixture found one expired receipt, one expired reader device and one historical daily total in both the 90- and 180-day options.

- Batch receipts. The scheduled Worker already expires them after nine days. Keep the cleanup window longer than the accepted late-upload period so a retry cannot be accepted twice.
- Paired reader devices. The scheduled Worker already removes expired rows. Check expiry counts and PIN failures together before changing how long a device stays paired.
- Daily totals. The Worker deployed on 26 December includes indexed 365-day expiry for public-site totals. The comparison query continues to show possible windows across existing data.

On 25 December 2026, the staging preview returned 520 daily aggregate rows, 65 receipts and one reader device. It scanned 3,193 rows and wrote zero. The disposable QA database returned 44 aggregate rows, five expired receipts and one reader device. It scanned 281 rows and wrote zero. Treat these as dated growth checks, not report-read billing estimates.

## Live totals retention

Migration `0003_live_totals_retention.sql` adds a partial index on the day for `mwp-live`. The migration and Wrangler deploy dry run passed. `EXPLAIN QUERY PLAN` on disposable local D1 and hosted D1 returned `SEARCH totals USING INDEX totals_mwp_live_day (day<?)`. The local scheduled expiry test includes the oldest retained day, the exact expiry day, older live totals, a second run and an old staging row that stays in place. The 03:17 UTC scheduled job runs separately from the flag allowing new public writes. Measure its cleanup workload on hosted D1 after the public site has eligible rows. [Cloudflare partial indexes and query plans](https://developers.cloudflare.com/d1/best-practices/use-indexes/)

Budget for index writes on new live buckets and on expiry. An upper bound adds one index write per aggregate row in the staging model. At 23 aggregate rows for Home and 58 for Estimate, an 80/20 mix increases the estimate from about 34 to about 64 writes per opted-in load before cleanup. Use public traffic and D1 usage to revise that estimate before activation. [Cloudflare D1 billing](https://developers.cloudflare.com/d1/platform/pricing/#billing-metrics)

## 26 December hosted deployment with public collection off

- Built from `4db1a64`. Worker version `64b9263e-b14d-423d-8948-53fd278b2677` is active with `MAPS_ENABLE_MWP_LIVE=false`. The previous version is `d142fc0d-4f04-4b6e-ab61-4105c3c8834f`. Before applying migration `0003`, the remote migration list showed only that migration pending, the live partition was empty and a D1 Time Travel bookmark was recorded.
- The migration completed. All three served browser assets matched the build. A staging preflight returned `204` with the staging origin, the public preflight returned `405` without an allowed origin, and the unauthenticated staging report returned `401` with `Cache-Control: no-store`.
- A controlled staging Estimate advance returned `204`. The 26 December desktop first-step total went from zero to one in D1 and the private report displayed one of one. The public partition still had zero rows. The scheduled deletion trigger is deployed. The hosted index check was read-only. [Browser and stored-count evidence](../QA.md#26-december-post-cutover-and-worker-verification)
- Before the migration, the tracker database reported 975 rows written and 10,478 rows read in the previous 24 hours. The subsequent rollout check measured all D1 databases on the account. [Public rollout budget](#public-rollout-budget)

## Release and verify

1. Record the Git commit, current Worker deployment ID, exact Webflow asset URLs and applied D1 migrations. Check that the existing Webflow footer targets the staging-only Worker and retains explicit collection opt-in.
2. Run `npm test`, `npm run qa:browser`, and `npx wrangler deploy --dry-run` on the intended source. Verify the database binding. Review each pending migration for compatibility with both Worker versions before applying it.
3. Deploy the Worker, built browser assets and page policy from the same commit. Compare the served assets with the build and verify the unauthenticated report returns 401. If Webflow code changes, take the site backup before an authorised staging-only publish.
4. Record a staging aggregate baseline, then follow the [performance checklist](../README.md#check-the-performance-update-on-staging). Confirm one ordinary visit adds zero and controlled interactions produce matching accepted uploads, stored counts and report totals. Keep physical-device evidence separate.

## Roll back safely

1. Identify whether the break is in the Webflow markup/loader, the Worker assets/policy, or D1 schema. Use the recorded versions and a controlled test to reproduce it. Keep report credentials out of logs and commands.
2. For a Worker regression with compatible D1 state, roll back to the recorded version through Cloudflare and allow time for distribution. Verify the older assets are available and that a fresh load and a tab opened before rollback both handle the change. If a Webflow edit contributed, use the saved code blocks to revert the scoped staging edit and verify the staging domain again.
3. Treat a schema fault separately. Rehearse a compatibility repair or restore on a separate disposable database first. A rollback of Worker code does not roll back D1. Any restore of a shared database requires assessing writes since the restore point and Michael's approval.
4. Re-run the release counts and locked-report checks. Record which deployment is active and whether the data collected during the failed release can still be read.

The local rehearsal exported the disposable database, simulated an incompatible schema, observed a generic 500 and restored an identical authorised report from the saved copy. Cloudflare deployment rollback and D1 Time Travel are distinct operations. [Worker rollbacks](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/) · [D1 Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/)
