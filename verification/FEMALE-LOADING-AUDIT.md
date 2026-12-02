# Female loading correction — 2026-12-01

Original Site retained; no replacement Site or UI redesign.
Baseline commit: b006cdfb3a86c31be43ba1fb9a103b6e0c40ac54.

## Implemented
- Female overview download jobs reduced from 130 to 18 lossless bundles. Full-detail files remain original and load on selected-structure inspection.
- Female mobile parser concurrency reduced from four to two to reduce simultaneous main-thread work. This is not a measured FPS improvement.
- Invalid/incomplete bundle manifests fall back to the original chunk manifest.
- Existing Male/Female switch, All Systems, skin control, default 0%, Every Piece layout and all original geometry remain unchanged.
- All 1227 original Female mesh IDs and registry entries preserved; no deletions or repositioning.

## Executed verification
- 52 Node tests passed, including per-mesh equality of positions/normals/indices in every bundle, lossless gzip decode and desktop/mobile reversible Every Piece targets.
- 12 UI/viewer integration tests passed. Renderer is mocked; real GLTF parsing, skin visibility, selection/refinement, all-piece expansion and restoration are exercised.
- TypeScript and production build passed.
- 43 Male catalog, source and overview/compressed assets byte-identical to baseline.
- Female registry excluding the new bundle manifest deep-equal to baseline.

## Unresolved — do not claim complete
- Female still has 76 muscle entries from existing hip/leg coverage. Upper-body muscle geometry is not supplied by the original assets.
- Audited candidate HiMahendraBeniwal/female-atlas b0a20fa3a009ca5f6bfa07b7479312e04c862af2 reshapes male-derived geometry for appearance (shoulder/arm scaling). It is not validated against this Female skeleton and was NOT merged.
- Upper-body anatomical registration, existing cross-study alignment and incomplete right forearm geometry remain unresolved. A compatible anatomical asset or validated registration is required; runtime visibility cannot create absent muscles.
- Real GPU rendering and phone FPS/load timing were not verified in this execution environment. Request-count reduction is verified, speed improvement is not measured.
