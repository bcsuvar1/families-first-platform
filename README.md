# Families First Data Platform – prototype

An interactive prototype of the Families First data analysis and prevention-planning platform for the Royal Borough of Greenwich. It is filled with **100 entirely synthetic families**. No real person, address or case is used.

## Open it

Double-click `app/index.html`. It runs in any modern browser with no install or server. The base map tiles need an internet connection. Everything else works offline.

Changes you make in the demo are saved only in your browser: allocating actions, posting updates and tuning rules. Use **Reset demo changes** in the sidebar to clear them.

A short guided tour runs the first time someone opens the app. **Take the tour** in the sidebar replays it. Add `?tour=N` to the URL to open it at step N, or `?notour` to suppress it.

## What's in it

| Layer | Page | What it does |
|---|---|---|
| Oversight | **KPI overview** | A scorecard of the Phase 1 indicators against target: front door, Family Help pathways, safeguarding and care, education, workforce and prevention. **Click any measure** to see what it means, its trend since launch, the wards involved and the underlying families, children or actions, each linked to the case. It also shows monthly flow, ethnicity disproportionality and wards. Filter by ward or ethnicity. |
| Oversight | **Borough map** | Families by priority band or level of need, with temporary accommodation, Family Hubs and schools as layers. |
| Prevention | **Prioritisation** | A ranked queue for every family with an explainable score. Filters cover emerging families (not yet known), support gaps (need exceeds the current level), rising signals and unactioned flags. Recommended actions can be allocated in one click to a suggested owner, based on team capacity. |
| Prevention | **Support actions** | The multi-agency task portal. It lists tasks by priority, shows status and owner, and lets partners report back. |
| Prevention | **Risk matrix & rules** | The Red/Amber Early Warning Indicator Matrix (family × agency), plus an editable rule table for weights, thresholds and look-back windows. |
| Cases | **Family view** | Summary with the "why prioritised" breakdown. Network diagram of family, professionals, schools/GP, addresses and *linked families*. Places map, multi-agency timeline, actions and history. |
| Platform | **Data & governance** | Source systems, phase, data-sharing agreement status, freshness, match rate, the Five Safes and CSV downloads. |

**Scoring is rule-based, not predictive.** This follows the review's Phase 1 advice. Each point traces to a recorded signal, decayed by age. There are uplifts for repeat domestic abuse, repeat A&E visits, re-referral, signals across 3+ agencies, a rising trend, and an adult in the household linked to domestic abuse in another family.

## Synthetic data

`python generator/generate_data.py [--seed N]` rebuilds `app/data/data.js` and `app/data/csv/*.csv`:

- 100 families
- about 580 people and 1,300 relationships
- about 800 signals from Housing, DWP/LIFT, Met Police, NHS, schools and MASH
- episodes, referrals, about 340 actions, worker allocations and family feedback
- 32 staff across services
- 10 cross-family links: a parent in two households, a partner with DA history in another family, a shared grandparent

Ward names and centroids are real. Schools, GP practices, Family Hubs, temporary accommodation and every person are fictional.

## Files

```
app/index.html          app shell
app/css/app.css         styles
app/js/core.js          indexes, rules engine, scoring, recommendations, demo state
app/js/charts.js        SVG chart kit with tooltips
app/js/network.js       family network graph + layout
app/js/views-*.js       pages
app/vendor/leaflet.*    map library (local copy)
app/data/               generated data (data.js + CSVs)
generator/              synthetic data generator (Python 3, standard library only)
```
