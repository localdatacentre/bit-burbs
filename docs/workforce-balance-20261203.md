# Workforce and housing balance, 3 December 2026

One resident supplies one job. Jobs stay fixed through business upgrades. Higher building levels improve earnings; housing levels increase capacity.

## Businesses

| Building | Jobs | First-copy coins | Full-staff level-1 gross coins/min |
|---|---:|---:|---:|
| Grumbies | 3 | 2200 | 24.39 |
| Bit-City Library | 6 | 5200 | 43.11 |
| Tide & Salt Fish Bar | 7 | 7400 | 49.11 |
| Sprout Market | 11 | 10320 | 56.75 |
| Spindle Cycles | 13 | 13900 | 66.41 |
| Fire Station | 15 | 17400 | 72.41 |
| Police Station | 20 | 25900 | 96.00 |
| Clinic | 25 | 36000 | 120.00 |
| Tread Shed Tyres | 30 | 75300 | 228.22 |
| Flix Cinemas | 38 | 84300 | 234.22 |
| Orbital Gym | 44 | 115300 | 240.22 |
| Wax Lane Records | 50 | 133000 | 246.22 |
| Patch Repairs | 57 | 162000 | 270.00 |
| Zip Fuel | 63 | 198000 | 300.00 |
| Ironbark Hardware | 69 | 259200 | 360.00 |
| Starquacks Coffee | 76 | 352800 | 420.00 |
| Mick's Burgers | 88 | 489600 | 510.00 |
| Vertex Offices | 151 | 972200 | 900.19 |
| Sundrop Pineapple Farm | 126 | 1087400 | 906.19 |
| Space Ex Rocket Facility | 227 | 2160000 | 1500.00 |
| Parcel Prime | 277 | 3024000 | 1800.00 |

## Housing

| Building | First-copy coins | Residents at levels 1, 2, 3, 4, 5 |
|---|---:|---|
| Modern House | 900 | 2, 3, 4, 5, 6 |
| Parkside House | 2120 | 3, 4, 5, 6, 7 |
| Coastal House | 3670 | 3, 4, 5, 6, 7 |
| Classic Queenslander | 4880 | 4, 5, 6, 7, 8 |
| Dune Keeper Cottage | 6970 | 5, 6, 7, 8, 9 |
| Banksia Court Duplex | 10001 | 10, 12, 14, 16, 18 |
| Townhouses | 25001 | 30, 33, 36, 38, 40 |
| Brick Apartments | 40000 | 45, 52, 60, 68, 75 |
| Pink Flats | 60000 | 70, 82, 95, 108, 120 |
| Banksia Quay Tower | 100000 | 120, 145, 170, 195, 220 |
| Sky Tower | 180000 | 200, 240, 280, 320, 360 |
| Southerly Tower | 300000 | 300, 360, 420, 480, 540 |

## Utilities and pricing

Housing demand grows with capacity: at least 1 power per started 12 residents and 1 water per started 16 residents, retaining any higher model demand. Business power and water demand uses the version 4 workplace sizes. The additional jobs use existing utility capacity. Utility output grows with the existing upgrade multipliers. Level-1 supplies: wind 60 power, solar 150, large solar 400, nuclear 2000; water tower 60 water, pump 250.

Business purchase targets progress from roughly 1.5 to 28 hours of full-staff gross income, with an existing-price floor. Actual net payback is longer because of restock costs and downtime. Upgrades and repeat purchases use the current catalogue quote mechanism. These are simulated design targets, not measured player progression.

## Save migration and validation

Version 5 retains earlier housing, jobs, supply, demand and earnings rules until historical time has been settled. Then new rules apply. Balances, building levels and paid purchase records are retained. Excess residents stay in the existing returning-resident count. Larger workplaces can require additional housing before reaching full earnings.

Tests cover starter, mid-game, industrial and mixed cities; all five business and housing levels; finite prices and net earnings; partial staffing; offline timing and replay; and idempotent save migration. The mixed simulation supports 1396 jobs with 1410 residents and uses 281 power and 216 water. This checks workforce and utility budgets with valid connections, not pedestrian or road-layout behavior.

Real-player cohort calibration remains pending an owner-authenticated data read. No iOS payment or new shop items are included in this balance change.

Large-site staffing reduction: prices and full-staff earnings are unchanged. Version-3 saves settle historical time using their prior worker requirements before the newer rules apply.

Version 5 adds approximately 20% more positions to purchasable businesses beyond the starter bakery. Fully staffed earnings and prices stay the same. Returning version 4 cities settle offline earnings at their previous staffing before hiring into the additional positions.

Version 6 adds approximately 5% more jobs to the version 5 counts, with at least one extra position per purchasable business beyond the starter bakery. Prices, utility demand and full-staff earnings stay the same.
