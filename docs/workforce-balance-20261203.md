# Workforce and housing balance, 3 December 2026

One resident supplies one job. Jobs stay fixed through business upgrades. Higher building levels improve earnings; housing levels increase capacity.

## Businesses

Rates below include the 25% business earnings reduction and the 8 December Parcel Prime revision. They assume full staffing, stock, road access, working utilities and no citywide bonuses.

| Building | Jobs | First-copy coins | Full-staff level-1 gross coins/min |
|---|---:|---:|---:|
| Grumbies | 3 | 2200 | 18.29 |
| Bit-City Library | 6 | 5200 | 32.33 |
| Tide & Salt Fish Bar | 7 | 7400 | 36.83 |
| Sprout Market | 11 | 10320 | 42.56 |
| Spindle Cycles | 13 | 13900 | 49.81 |
| Fire Station | 15 | 17400 | 54.31 |
| Police Station | 20 | 25900 | 72.00 |
| Clinic | 25 | 36000 | 90.00 |
| Tread Shed Tyres | 30 | 75300 | 171.16 |
| Flix Cinemas | 38 | 84300 | 175.66 |
| Orbital Gym | 44 | 115300 | 180.16 |
| Wax Lane Records | 50 | 133000 | 184.66 |
| Patch Repairs | 57 | 162000 | 202.50 |
| Zip Fuel | 63 | 198000 | 225.00 |
| Ironbark Hardware | 69 | 259200 | 270.00 |
| Starquacks Coffee | 76 | 352800 | 315.00 |
| Mick's Burgers | 88 | 489600 | 382.50 |
| Vertex Offices | 151 | 972200 | 675.14 |
| Sundrop Pineapple Farm | 126 | 1087400 | 679.64 |
| Space Ex Rocket Facility | 227 | 2160000 | 1125.00 |
| Parcel Prime | 277 | 3024000 | 1462.50 |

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

The original pricing formula used roughly 1.5 to 28 hours of pre-cut gross earnings with an existing-price floor. To estimate current gross payback in hours, divide the first-copy price by the listed gross coins/min and by 60. Upgrades and repeat purchases use the current catalogue quote mechanism. These are simulated design targets, not measured player progression.

## Save migration and validation

Version 5 retains earlier housing, jobs, supply, demand and earnings rules until historical time has been settled. Then new rules apply. Balances, building levels and paid purchase records are retained. Excess residents stay in the existing returning-resident count. Larger workplaces can require additional housing before reaching full earnings.

Tests cover starter, mid-game, industrial and mixed cities; all five business and housing levels; finite prices and net earnings; partial staffing; offline timing and replay; and idempotent save migration. The mixed simulation supports 1396 jobs with 1410 residents and uses 281 power and 216 water. This checks workforce and utility budgets with valid connections, not pedestrian or road-layout behavior.

Real-player cohort calibration remains pending an owner-authenticated data read. No iOS payment or new shop items are included in this balance change.

Large-site staffing reduction: prices and full-staff earnings are unchanged. Version-3 saves settle historical time using their prior worker requirements before the newer rules apply.

Version 5 adds approximately 20% more positions to purchasable businesses beyond the starter bakery. Fully staffed earnings and prices stay the same. Returning version 4 cities settle offline earnings at their previous staffing before hiring into the additional positions.

Version 6 adds approximately 5% more jobs to the version 5 counts, with at least one extra position per purchasable business beyond the starter bakery. Prices, utility demand and full-staff earnings stay the same.

## Parcel Prime and Space Ex, 8 December

Both sites have a 240-minute stock batch and a 20-minute delivery. The comparison assumes the player orders as soon as stock runs out, pays the standard 12% restock fee, and earns at the online rate while stocked. It excludes construction time, staffing and utility infrastructure, boosts, offline time, and vouchers. Net coins/min equals (240 × gross coins/min − rounded batch fee) ÷ 260. Net payback divides the first-copy price by that rate and by 60.

| Level-1 site | Gross coins/min | Restock fee | Net coins/min across a cycle | Gross payback | Net payback |
|---|---:|---:|---:|---:|---:|
| Space Ex | 1,125.00 | 32,400 | 913.85 | 32.00 h | 39.39 h |
| Parcel Prime before | 1,350.00 | 38,880 | 1,096.62 | 37.33 h | 45.96 h |
| Parcel Prime after | 1,462.50 | 42,120 | 1,188.00 | 34.46 h | 42.42 h |

The Parcel Prime gross rates from levels 1 through 5 are 1,462.50, 1,828.125, 2,340, 2,998.125 and 3,802.50 coins/min. Catalogue version 11 settles each returning city's pending stocked time under its saved catalogue before switching future earnings. A pending shipment keeps its delivery time and an order already paid retains its original charge. The increased fee applies when the player orders a new batch.

**Unlock proposal for review.** Swap the two existing unlock levels. Space Ex would become available at level 9 and Parcel Prime at level 15. That puts the 80-tile, 227-job site before the 156-tile, 277-job site and follows their price order. An unlock only makes the site available to buy. The player still needs coins, land, workers and utilities. If adopted later, grandfather existing placements, stored copies and upgrades. The current unlocks remain Parcel Prime at 9 and Space Ex at 15.
