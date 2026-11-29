# Bit-Burbs building concepts — 30 November 2026

First review batch: six existing buildings reimagined as a cohesive Australian neighbourhood. These are review-only alternatives. No live model, approval record, save, footprint, price, job count or economy setting has been changed.

Open `model-viewer/concepts/index.html` through the repository's static host. The gallery works independently of player login. Each card rotates through front, right, rear and left; the global lighting control switches all models between day and night.

| Existing building | Concept direction | Existing footprint |
| --- | --- | --- |
| Modern House | Courtyard pavilion: layered roof planes, recessed timber entry, solar and native garden | 1 × 1 |
| Brick Apartments | Terracotta walk-up: three storeys, deep balconies and central stair lantern | 2 × 2 |
| Grumbies | Neighbourhood bakehouse: cream awning, bread display and warm masonry | 1 × 1 |
| Sprout Market | Fresh market corner: green parapet, produce crates and wraparound glazing | 1 × 1 |
| Clinic | Garden health rooms: ivory masonry, teal canopy and accessible entry path | 1 × 1 |
| School | Banksia learning campus: courtyard wings, outdoor learning canopy and solar | 3 × 3 |

## Implementation

`models.js` supplies isolated geometry and a deterministic software pixel rasterizer. Four views use genuine quarter-turn geometry, not mirrored front images. Night views darken exterior materials while windows, lamps and signs retain warm illumination. There are no image-generation dependencies, external services or account writes.

The lot dimensions use 16 model units per game tile, preserving relative lot sizes. The gallery is an inspection view; live placement integration and final in-game size testing are intentionally pending artwork selection.

## Review status

All six designs are awaiting owner review. They are not marked approved and are not registered in the game's model list. Existing art remains authoritative. Before promoting any concept: compare it at live zoom, review all four day/night views, refine the chosen design, then connect it through the established model approval workflow.

## Validation

- JavaScript syntax check.
- All 48 combinations (six models × four rotations × day/night) render deterministically into nonempty transparent canvases.
- Every rotation differs; day/night output differs for every model.
- Contact sheet visually inspected for four-side silhouette, clipped geometry and roof/door alignment.
- Existing approved live artwork baseline check passes.

The parent task performs mobile browser QA and publishes the concept gallery separately from live model replacements.
