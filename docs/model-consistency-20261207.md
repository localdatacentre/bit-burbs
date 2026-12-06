# Model consistency pass and concept release (7 December 2026)

## Shared materials

- **Concrete.** Every lot's ground is painted once to find its own concrete, then laid in the footpath concrete (`BBStreetArt.materials.concrete`). Relative shading such as saw cuts, aggregate and kerbs is kept. Driveways and yards drawn with `k.apron` use the footpath concrete and a matching joint colour. Shadowed garage floors (tone below 148) keep their darker colour. Markings, pool coping and asphalt fall outside the concrete range and are unchanged.
- **Night light.** All warm window, lamp and sign light is drawn into one brightness band (`balancedLight`), so no building glows noticeably brighter or dimmer than its neighbours. Cool tints (unlit rooms, screens) and deliberately dark colours are left alone. Unlit surfaces already shared the same ambient formula, so concrete now matches at night as well as by day.

## Four sides everywhere

Every model in the build menu now has four genuine views:

- Park, Gum Grove, Flower Bed, Flowering Gum, Golden Bull, Wind Turbine, both Solar Farms and the Nuclear Plant are re-laid on the turned lot by `turnKit`, so props, panels and buildings sit on their real side of the lot.
- The Water Pump has a different wall on every side: door, gauge window, louvres and switchboard.
- Sprout Market was the last single-view shop. It is replaced by its concept (below).

## Released concepts

The 30 November studies are rebuilt in the live kit at game scale, with the same footprints, prices, jobs and economy values:

| Building | Live model key | Concept |
| --- | --- | --- |
| Modern House | `pavilionHouse` | Courtyard pavilion |
| Brick Apartments | `walkUpFlats` | Terracotta walk-up |
| Grumbies | `bakehouse` | Neighbourhood bakehouse |
| Sprout Market | `marketCorner` | Fresh market corner |
| Clinic | `gardenClinic` | Garden health rooms |
| School | `schoolCampus` | Banksia learning campus (already live) |

The previous models (`m1`, `apartments`, `bakery`, `grocery`, `clinic`) remain in the kit, so they can be restored by changing `SPR_KEY`. The cat lot maps were rebaked for the two new homes (`cats/lot-maps.json`).

## Approval

`model-viewer/approved-art.json` still holds the previous renderer hash. The owner updates it after reviewing the new artwork, which turns the approved-art check green again.
