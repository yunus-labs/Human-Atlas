# Human Atlas release audit

## Current snapshot, 2 December 2026

The shipped catalogs contain 23 male and 37 female source-checked learning entries. The viewer schedules up to four initial model downloads, or two for the mobile female view. Female bundles fall back to individual source chunks. Selected groups can refine independently of unrelated failures.

## Historical release notes

### Human Atlas v2 implementation audit

Audit updated: 11 November 2026. Reference video key frames inspected. Its Every Piece state uses separated ordered rows. v3 implements deterministic size-aware shelves for all 983 registered components, without changing geometry or anatomical identity. Exact visual fidelity remains GPU-unverified.

## v3 reference layout update

- Every Piece now uses stable bounds-derived targets, sorted by height/width/ID into shelves with 24 native-unit gaps. At 100%, front-view component bounding boxes have no overlap. Layout is independent of visibility and progressive loading.
- Original sizes, rotations, scales, selection mappings, other explosion modes and 0% assembled positions are preserved. Transition trajectories may cross; the separation guarantee applies to the 100% front view, not arbitrary orbit projections.
- Camera fits destination bounds on slider/mode changes, including not-yet-loaded pieces. Wheel/pointer interaction cancels automatic camera movement. Every Piece is the default explosion mode.
- Executed: 27 Node tests and 5 UI tests passed; TypeScript/Vite build passed. New tests cover all-pairs spacing for 983 components, deterministic ordering under reversed input, interpolation, reset and transform preservation.
- Browser controls reached All systems / Every Piece / 100%. WebGL remains unavailable in the cloud browser, so animation appearance and GPU picking remain unverified.
- Existing 983 meshes remain the asset limit; this does not create 2,234 independent parts or supply missing segmentation.

## Inspection findings from v1

The original app had a flat mesh registry, single selection, name search, visibility/isolation, camera presets, a single exploded slider and a simple reveal exercise. It treated 983 mesh nodes as 983 structures, had duplicate FMA concepts, loaded one large GLB and lacked a multi-selection reducer, recovery path, clipping, test suite and detailed metadata.

The existing design and original assets were retained. Required state/data changes were separated into modules instead of replacing the Site or inventing new anatomical geometry.

## Requirement status

| Area | Implemented / executed | Partial, missing or unverified |
| --- | --- | --- |
| P0 Identity | Stable concept IDs, mesh components, 8 unmapped wrappers, source provenance, original transforms, regenerated counts | 826 identified FMA concepts is not a validated unique physical-entity census; 2,234 target not met |
| P0 Hierarchy | System → subsystem/category → laterality group → concept → mesh mapping; cycle/orphan checks | Navigation grouping is not a clinically validated PART-OF hierarchy; source anatomical parent relationships remain incomplete |
| P0 Validation | Duplicate IDs, coverage, source reference format, FMA syntax, laterality labels, system consistency, parent graph, mesh ownership, transforms and chunk coverage checked | Logical consistency is not expert anatomical validation of system assignments or laterality against physical geometry |
| P1 Selection | Single/multi add-remove, clear, selected-entry and selected-piece counts, component-wide selection, hover logic, visibility, multi-isolation and original visibility restoration | GPU hit-testing and highlight appearance unverified in available cloud browser |
| P1 Search | Partial/case-insensitive names, source IDs, aliases, optional Latin field, side/category/system filters, results/count/no-results/clear; search reveals associated system and meshes and requests focus | Latin metadata not supplied by source; only a bounded common-name synonym set |
| P1 Information | Correct selected ID, classification/laterality/region, mesh IDs, source links, 14 source-checked summaries, counterpart navigation and show-together | Most detailed descriptions, muscle origin/insertion, clinical notes and comprehensive relationships remain unverified and intentionally absent |
| P2 Explosion | Structure, Every Piece, system and hierarchy modes; stored deterministic spatial vectors; continuous interpolation; original rotations/scales; reversible 0% reset | Vectors are illustrative spatial separation, not clinically validated dissection planes. Animation visuals remain GPU-unverified |
| P2 Cameras | Anterior/posterior/lateral/superior/inferior directions, orbit, focus selected, fit visible anatomy, zoom, smooth transitions and reset | Direction and fit math tested; actual framing/interaction across devices unverified |
| P3 Interface | Existing branding, light workspace, sidebar, info panel, bottom controller and camera toolbar retained; selected counts, filters and responsive controls added | Reference inspected; exact visual match remains GPU-unverified; real mobile layout/touch-device testing pending |
| P4 Sections | Real material clipping planes for sagittal/coronal/transverse, adjustable position and reversal; picking excludes clipped-away hits | Clipped surfaces are not capped and do not represent tissue cross-sections; GPU visual verification pending |
| P4 Learning | Independent guided exploration, location MCQs, isolated-structure identification, 2/4/6-choice levels, upper/lower-limb topics, feedback, explanations and local progress | Content limited to 14 source-checked bone entries; broad curriculum and identification visuals pending GPU validation |
| P5 Loading | 14 progressive system chunks, two concurrent fetches, chunk progress, partial-failure message, retry, request abort and disposal | All chunks eventually load; no visibility-demand eviction/cache budget or bandwidth benchmark |
| P5 Performance | BVH raycasting, hover throttling, frustum culling, capped pixel ratio, render-on-change, draw/geometry/JS heap counters, lazy viewer/learning bundles | No runtime multi-resolution LOD, Draco, GPU-memory measurement, rendering batches or instancing; no FPS/GPU performance claim |
| P5 Stability | WebGL failure fallback preserves catalog access; context-loss message and restoration reinitialization; resource cleanup | Context restoration implemented but not exercised on a working GPU |
| P5 Accessibility | Keyboard controls, native selects/details, explicit labels, visible focus, modal focus trap/Escape, selected/expanded states, touch-sized mobile actions | Formal screen-reader and cross-device accessibility audit pending |

## Executed verification

- 25 Node/TypeScript tests: registry graph and identity; count separation; duplicate/orphan/laterality detection; single and multi-selection; clear; system and individual visibility; isolation/restore; search aliases/filters/Latin field/no-results; search-to-mesh mapping; all explode modes at 0/50/100; Every Piece; original transform retention; camera directions and portrait fit; responsive breakpoint rules; asset HTTP failure; all 14 GLBs parse and match original position/index arrays.
- 5 jsdom UI tests: search/multi-selection/info/isolate/restore/clear; Every Piece and clipping controls passed to renderer; mobile drawer toggle preserving selection; learning feedback/local progress and preserved explorer state; catalog failure/retry recovery. GPU renderer is mocked in these tests.
- Browser checks: left/right femur multi-selection yields 2 selected entries and 2 pieces; isolate yields 2 visible entries; restore yields 200 skeleton concept entries; Every Piece at 100%; sagittal selection; guided lesson; location quiz correct feedback; explorer selection preserved after closing learning.
- Production TypeScript/Vite build executed successfully.

## Important verification boundary

The available cloud browser cannot create a WebGL context. Its actual visible result is a clear unsupported-device message, while search and metadata remain usable. Therefore model rendering, clipping visuals, smooth camera movement, WebGL restoration, frame rate, GPU memory and actual touch operation are **unverified**, not passed. The 30 tests verify data, application logic and DOM wiring, not full GPU end-to-end behavior.

## Release acceptance still required

Run the published build on WebGL-capable desktop and mobile devices. Verify all 983 components load, identify representative single/multi-component concepts, clip and pick through cut geometry, exercise every camera/explosion mode, simulate context loss/restoration and network failures, and record frame-time/memory results. Have an anatomy-qualified reviewer check categories, physical laterality, concept-instance ambiguity and any new educational content before describing this as a production medical atlas.

## v4 docked workspace — 11 November 2026

Removed promotional title/empty details card, docked desktop systems/details outside the renderer, collapsed initial hierarchy, compacted explosion controls and moved camera orientations into a select. Systems and details can collapse independently; closing details preserves selection. Focus mode hides side panels and secondary actions; Escape restores the workspace. ResizeObserver now refits camera bounds when renderer dimensions change. Mobile panels remain dismissible drawers.

Executed: 27 core tests and 6 UI tests passed. Browser inspected selected-details layout: canvas x224–1103/y104–812; left dock x0–224; right dock x1103–1363; camera row y812–852; explosion row y852–910. No persistent panel intersects the desktop canvas. Focus toggle/Escape restored selected femur. GPU rendering and real-device mobile operation remain unverified because this cloud browser cannot create WebGL.

## v5 visible-piece sequencing correction — 11 November 2026

The user screenshot exposed empty reserved slots when only Skeleton was visible. Every Piece now packs only visible component IDs, sorted by system then numeric-aware name with left/right qualifiers removed for grouping, then laterality and component ID. Rows are centered and vertically aligned; each system starts a new row. Visibility/isolation changes recompute targets and trigger smooth refit; progressive loading does not change targets. Hidden pieces use zero displacement until revealed. Original geometry, sizes and reset transforms are unchanged. This supersedes v3's visibility-independent slot policy and height ordering. Alphabetic/numeric sequencing is not a claimed clinical PART-OF hierarchy; rows may wrap between related structures.

Executed tests: 29 core tests plus 6 UI tests. Added visible-only equivalence/spacing, empty layout, deterministic restore and paired-femur row checks. Full 983-component front-view spacing still passes. GPU visual confirmation remains unavailable in the cloud environment.

## v6 horizontal overview — 11 November 2026

User screenshot showed the area-based shelf width made a narrow vertical block. Replaced it with explicit width-balanced horizontal rows: up to 50 visible components use one row, larger sets use up to five rows. Full atlas and Skeleton-only cases are tested to use four or five rows and be wider than tall. System boundaries no longer force new rows. Name/number sequencing, actual component dimensions, visible-only packing, camera refit, reversible interpolation and selection remain intact. Full 983-piece overview necessarily requires zoom to inspect small anatomy; no components are omitted or artificially resized. The generated reference image is only an illustrative layout concept, never a rendered-app test or anatomical asset.

Executed: 30 core and 6 UI tests passed. New tests assert row counts, horizontal aspect and coverage for full atlas/Skeleton. Existing all-pairs spacing and isolation tests pass. GPU appearance remains unverified in the WebGL-unavailable cloud browser.

## v7 — Female reference and natural materials (2026-11-11)
- Male reference preserved: 983 mesh components. Female: 956 source entries/components, 742 ontology-linked entries, 214 without ontology IDs; these are not unique-entity counts. Zero curated female metadata summaries.
- Actual HRA female geometry, 101 progressive chunks, approximately 75.25 MB total; maximum chunk approximately 5.22 MB. Original high-resolution source is not bundled; import script and source attribution supplied.
- Female skin initially hidden to expose internal structures. Female bones/muscles are incomplete. Male learning exercises are explicitly unavailable for the female reference.
- Body switching resets selection, visibility state, search and explode position. Natural materials toggle uses illustrative tissue colors and studio lighting, not photographic tissue textures.
- Executed: 31 core tests and 7 DOM interaction tests passed; TypeScript and Vite production build passed. Female tests parse every GLB and compare actual mesh names against registry mappings; source labels, uterus search, component layout and switch reset are checked.
- WebGL rendering/FPS and photorealistic appearance remain unverified: available browser environment did not support WebGL. DOM tests mock the renderer. No anatomical expert validation is claimed. Existing broader audit limitations remain applicable.

## Cursor zoom correction — 2026-11-16
Enabled OrbitControls zoomToCursor with screen-space target translation. Wheel input cancels automatic camera fitting in capture phase. Existing selection focus is preserved. Three new tests exercise the real OrbitControls with wheel events at left/right edge positions from anterior, lateral and superior camera positions, checking projected-point stability, reversible zoom, and selected centre pivot. Executed 34 core/control tests + 7 DOM tests, all passed; production build passed. Browser QA reached the explicit WebGL-unavailable fallback, so rendered visual zoom remains unverified in this environment.

## Visible anatomy loading and workspace correction — 2026-11-16
Visible structures now determine requested chunks; hidden chunks remain queued until a system/search/reveal needs them. At most two loads run concurrently. Male default skeleton GLB bytes: 3,148,064 instead of eager 23,583,440 (87% less initial model data; not a measured wall-clock speedup). All-systems still loads the complete original runtime asset set. Mesh setup yields every eight components. Chunk completion no longer retriggers selection camera fitting. Resizing preserves selected-structure framing. Loading progress occupies a separate grid row, not the viewport; tablet side panels are narrower.
Executed: 35 core/control tests and 7 DOM tests passed, production build passed. Browser shell inspected; WebGL unavailable in QA browser, so actual rendered anatomy, FPS and network load-time improvements remain unverified. No geometry was reduced or removed.
