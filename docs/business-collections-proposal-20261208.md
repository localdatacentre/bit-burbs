# Business collections and technology tree proposal, 8 December 2026

Reward players for building a varied town. A collection milestone grants a small permanent return on business sales. A specialisation gives one industry an advantage. Landmarks and one-time milestone rewards give players reasons to finish the tree without increasing income at every step.

## Earning a collection milestone

When a city first owns the required number of **different** businesses together, it permanently earns that tier. Qualify a type when it has a placed, road-connected, staffed building with power and water. An empty stock timer does not disqualify it. Count anchor tiles by canonical business ID, once per type. Additional copies, rotations, upgrades, construction in progress and buildings in storage add no types. Use one identity for the old Gym and Orbital Gym for retained legacy placements. The denominator is the 21 purchasable businesses in the size catalogue, including civic employers. Housing, roads, utilities and schools are outside the collection.

| Distinct types | Total permanent citywide bonus | One-time unlock |
|---:|---:|---|
| 3 | +1% | Register with a record of the first collection and remaining types |
| 7 | +2% | Choice of an eligible industry specialisation |
| 12 | +3% | Cosmetic market sign |
| 18 | +4% | Placeable trade pavilion landmark |
| 21 | +4% | Completion plaque and an alternate pavilion appearance |

Show progress towards the first tier from the start. A later sale or move leaves an earned tier in place. Cycling through one purchase at a time cannot satisfy simultaneous ownership.

## Industry specialisations

At seven distinct types, unlock eligible branches with three different qualifying types in the branch. A city may select one. It grants **+2% on sales from that branch only**, including repeat copies of its businesses. Switching to another unlocked branch is free, takes effect prospectively and has a one-economy-day cooldown. A cosmetic badge shows the choice.

| Branch | Qualifying businesses |
|---|---|
| Food and farming | Grumbies, Tide & Salt Fish Bar, Starquacks Coffee, Mick’s Burgers, Sundrop Pineapple Farm |
| Culture and leisure | Bit-City Library, Flix Cinemas, Orbital Gym, Wax Lane Records |
| Town services | Fire Station, Police Station, Clinic |
| Retail and enterprise | Sprout Market, Spindle Cycles, Ironbark Hardware, Vertex Offices |
| Industry and logistics | Tread Shed Tyres, Patch Repairs, Zip Fuel, Space Ex Rocket Facility, Parcel Prime |

The five branches cover all 21 types. Services are available relatively early. Industry has the larger late-game income base. Show the projected change in coins/min before a player chooses.

## Economy calibration

These examples use level-1 rates from `BB_ECONOMY` **after** `arrangeSizeCatalogue`, the multiplier in `economy-core.js` and Parcel Prime at 1,462.50. Each example has one fully staffed, stocked and connected copy of each listed type, working utilities, no school and no boost. Rates in this table are gross while selling.

| Illustrative city | Base gross coins/min | Extra coins/min |
|---|---:|---:|
| Three cheapest types (Grumbies, Library, Tide & Salt) | 87.46 | +0.87 from the first tier |
| Seven cheapest types | 306.14 | +6.12 citywide. This mix has no three-type branch yet. |
| Twelve cheapest types, Culture and Leisure selected | 1,107.79 | +33.23 citywide and +11.46 on the branch, about +44.69 total |
| All 21 types, Industry and Logistics selected | 6,445.08 | +257.80 citywide and +63.72 on the branch, about +321.53 total |

A flat 20% on the complete city would add **1,289.02 coins/min**, more than another fully staffed level-1 Space Ex at 1,125/min. The proposed endgame example adds about 5.0% overall. A city concentrated in its chosen branch can approach 6%. Three early businesses get about 52 extra coins over an hour of stocked trading. At level 5, one of each earns about 16,757.20 gross/min before bonuses, so the percentage budget continues to matter.

Apply collection and branch percentages to usual staffed, eligible sales. Add them to the school percentage in the same calculation. A level-5 school plus maximum collections and a matching specialisation gives that business +11% before a temporary 2× boost. Preserve the offline fraction, stock eligibility, boost expiry and rounding. At the maximum +6% from collections and specialisation, Parcel Prime rises to 1,550.25 gross/min and Space Ex to 1,192.50. Keeping their base restock fees at 42,120 and 32,400, the 240-minute stocked / 20-minute delivery cycle paybacks become approximately 39.72 and 36.88 hours respectively. Space Ex still pays back sooner.

## Scope and existing cities

Apply bonuses to ordinary operating sales. Use the same credited sales in the HUD and dashboard. Keep catalogue prices, upgrade and restock quotes, and the base reward-scaling input for crates, wheel and small tasks. The latter currently has a live-income input, so implementation would need to supply its pre-collection value explicitly. The landmark has a free first placement, no jobs or income, a permanent ownership record and normal move/store support. Reaching 21 types requires no premium purchase.

On first load, settle elapsed income at the city’s saved rules, then evaluate existing placed businesses and award each earned tier and cosmetic once. Save tier flags, unlocked/selected branches, effective time and reward receipts with the city revision. Settle the previous rate before an unlock or branch switch. Historical purchases alone cannot prove simultaneous ownership.

Before release, exercise distinct versus duplicate ownership, footprint markers, the Gym alias, storage, demolition, moving the same building, simultaneous unlocks, reload and retry. Check partial staffing, closed businesses, boosts, old offline settlements, school stacking, restock fees and parity between the HUD, dashboard and coins awarded. During beta, measure time to each tier and gross/net income by city level and industry mix before raising the percentages.
