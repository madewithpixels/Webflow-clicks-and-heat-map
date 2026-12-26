# Legacy portfolio bookmarks

The archived Home page at `cd6c7a1` contains 40 visible portfolio cards. The 39 matching Webflow project URLs all returned `200` on staging on 25 December 2026. The archive used both a card ID and a link fragment. The table records both spellings, including case and old typos, so a later compatibility change can handle existing bookmarks.

The server never receives a URL fragment. The six verified server redirects cover old page paths. Supporting old portfolio bookmarks separately would require a client-side check on Home. This inventory leaves those bookmarks unchanged. [Cutover checklist](sunday-launch-check.md#repeatable-release-audit-and-legacy-routes)

| Archived card ID | Archived link fragment | Published staging path |
| --- | --- | --- |
| `#farmernorton` | `#farmernorton` | `/portfolio/farmer-norton` |
| `#origin` | `#origin-doors-and-windows` shared | `/portfolio/origin-global` |
| `#shepherd` | `#shepherd-machinery` | `/portfolio/shepherd-machinery` |
| `#halstead` | `#halstead-glass` | `/portfolio/halstead-glass` |
| `#travelledger` | `#travel-ledger` | `/portfolio/travel-ledger` |
| `#shogun` | `#shogun-nutrients` | `/portfolio/shogun-nutrients` |
| `#Dolphin` | `#dolphin-dynamics` | `/portfolio/dolphin-dynamics` |
| `#provision` | `#provision-recriutment` | No matching project |
| `#ay-pe` | `#ay-pe-site` | `/portfolio/ay-pe` |
| `#continuum` | `#continuum-group` | `/portfolio/continuum-group` |
| `#mwa` | `#mwa-site` | `/portfolio/marek-wojciechowski` |
| `#futura` | `#futura-site` | `/portfolio/futura` |
| `#jessop` | `#jessop-financial-planning` | `/portfolio/jessop-financial-planning` |
| `#kadow` | `#kadow-site` | `/portfolio/erich-kadow` |
| `#nowthen` | `#now-then-magazine` | `/portfolio/now-then-magazine` |
| `#fairness` | `#fairness-on-the-83` | `/portfolio/fairness-on-the-83` |
| `#opus` | `#opus-independents` | `/portfolio/opus-independents` |
| `#guild` | `#guild-of-st-george` | `/portfolio/guild-of-st-george` |
| `#writing` | `#writing-sheffield` | `/portfolio/writing-sheffield` |
| `#castle` | `#trading-histories` | `/portfolio/trading-histories` |
| `#coronationstreet` | `#corontation-street-tour` | `/portfolio/coronation-street-the-tour` |
| `#oxfordcastle` | `#oxford-castle` | `/portfolio/oxford-castle` |
| `#kentlife` | `#kent-life` | `/portfolio/kent-life` |
| `#antonine` | `#the-antonine-wall-toolkit` | `/portfolio/the-antonine-wall` |
| `#creswell` | `#creswell-crags` | `/portfolio/creswell-crags` |
| `#blackcatwhitecat` | `#black-cat-white-cat` | `/portfolio/black-cat-white-cat` |
| `#Mustt` | `#mustt-audio` | `/portfolio/mustt-audio` |
| `#Club60` | `#club-60` | `/portfolio/club-60` |
| `#Dionne` | `#dionne-bromfield` | `/portfolio/dionne-bromfield` |
| `#SoYo` | `#soyo` | `/portfolio/soyo` |
| `#soyo-live` | `#soyo-live` | `/portfolio/soyo-live` |
| `#molly-malones` | `#molly-malones` | `/portfolio/molly-malones` |
| `#code` | `#code-sheffield` | `/portfolio/code` |
| `#mrwilsons` | `#mr-wilsons` | `/portfolio/mr-wilsons` |
| `#ohm` | `#ohm-sheffield` | `/portfolio/ohm` |
| `#mcculley` | `#stephen-mcculley` | `/portfolio/stephen-mcculley` |
| `#insight` | `#insight-cbt-partnership` | `/portfolio/insight-cbt-partnership` |
| `#mednet` | `#mednet-consult` | `/portfolio/mednet` |
| `#aquaculture` | `#aquaculture-site` | `/portfolio/aquaculture` |
| `#originecomm` | `#origin-doors-and-windows` shared | `/portfolio/origin-e-commerce` |

The Origin Global and Origin E-commerce cards share `#origin-doors-and-windows`. Their card IDs are distinct. Keep the shared fragment unresolved until there is an agreed fallback. The archive also contains a commented-out Spinnaker Tower card. Provision Recruitment is the only active archive card without a corresponding project in the staging sitemap.

None of the listed card IDs or link fragments collide with IDs on the verified staging Home. Recheck that before installing any lookup. In particular, `#about`, `#portfolio`, `#pricing` and `#testimonials` already have destinations on staging. Compare the exact fragment value and leave all unmatched URLs on Home.

The separate path `/portfolio/mednet-consult` was seen in a staging Home response and returned 404. Webflow identifies `/portfolio/mednet` as the published page. The 26 December staging publish activated the 301 from the old path. The old `#mednet-consult` fragment still needs client-side handling.
