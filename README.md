# Human Atlas — implementation preview v2

This extends the original React/TypeScript/Vite/Three.js project and preserves its model, branding, sidebar, camera controls, search, isolation and educational intent. It is **not a clinically validated or fully verified production medical atlas**.

## Run and verify

- `npm ci`
- `npm run dev` starts a local-only preview. Use `npm run dev:lan` for phone testing over your local network.
- `npm run data:build` regenerates catalog and system chunks from the retained original assets. Requires Python 3.9+, NumPy and SciPy. Set `PYTHON` to select a specific interpreter.
- `npm test` runs data/state/geometry tests.
- `npm run test:ui` runs jsdom interaction tests with the GPU renderer explicitly mocked.
- `npm run build` type-checks and creates the production bundle.

## Model coverage

| Reference | Registry entries | Meshes | Ontology-linked entries | Chunks |
| --- | ---: | ---: | ---: | ---: |
| Male BodyParts3D + Z-Anatomy supplement | 991 | 1140 | 833 | 14 |
| Combined Female explorer | 1227 | 1227 | 742 | 130 |
| Female HRA organs and regions | 956 | 956 | 742 | 101 |
| Female skeletal study | 143 | 143 | 0 | 11 |
| Female hip and leg study | 128 | 128 | 0 | 18 |

Female All systems opens internal anatomy at 0% with only the outer skin hidden. Move the slider to separate its parts or toggle Body surface to show the skin. The HRA study supplies the reference pose. Rigid regional transforms place the BoneHub skeleton and Denver hip and leg study into this frame at native scale. Alignment across individuals is approximate, especially for hands and soft tissue. Counts include overlapping representations from each study. Rebuilding female placement requires NumPy and SciPy.

## Architecture

- `scripts/build-catalog.py`: reproducible catalog, grouping, provenance, stored displacement vectors, original transforms and lossless GLB splitting.
- `src/core.ts`: pure selection/visibility/search/explosion/camera-fit rules and catalog integrity validation.
- `src/Viewer.tsx`: preserved Three.js rendering approach extended with progressive loading, BVH picking, grouped selection, clipping, animation, context restoration and cleanup.
- `src/main.tsx`: explorer UI and central state; explicit counts, filters, hierarchy and accessible controls.
- `src/InfoPanel.tsx`: ID-linked metadata, sources and relationships.
- `src/Learning.tsx`: independent guided lessons, location MCQs and structure-identification view; local progress only.
- `src/useDialog.ts`: keyboard focus trap, Escape dismissal and focus restoration.
- `tests/`: data/geometry/state and DOM interaction tests.

The original `anatomy.glb` and registry remain intact. New system chunks do not apply further polygon reduction. No database, credentials, external API keys, patient information or backend are needed.

## Assets and sources

See `public/ATTRIBUTION.md`. BodyParts3D © The Database Center for Life Science, CC BY 4.0 per the official archive license updated 2025-02-27. Commercial reuse requires attribution and change notices. Existing meshes were already decimated in v1; this update preserves those bytes. Educational summaries are concise paraphrases of OpenStax Anatomy and Physiology §§8.2 and 8.4, linked per entry.

## Release audit

See `public/AUDIT.md` for implemented, partial, missing and unverified requirements. This release is a functional implementation preview; passing unit/DOM tests does not prove GPU behavior or anatomical correctness.

Female full-body views use compact overview geometry. Selection requests original geometry for detailed inspection; zoom alone keeps overview geometry. The original chunk is also the fallback if an overview chunk is unavailable. Regenerate overview GLBs with `node scripts/build-female-overview.mjs`.

## Female audit and performance limits

Female full-detail geometry is requested for selected entries only. On deselection, original-detail buffers are disposed and overview geometry is restored. On small/coarse-pointer devices, Female uses standard PBR materials, a pixel ratio capped at 1 and no multisample antialiasing. Male rendering policy is unchanged. These policies limit rendering cost; they do not establish an on-device FPS guarantee.

The wrist and forearm now share a rigid transform, preserving their original spatial relationship. Measured nearest mesh distances: left radius–scaphoid 1.27 mm (previous composite 9.78 mm), right 1.22 mm. These are mesh measurements, not clinical joint-space measurements. The right humerus–ulna gap is already 67.16 mm in the source; missing geometry cannot be repaired by moving a truncated bone. The 76 muscle entries all come from the hip/leg study; upper-body muscles remain unavailable. No source pieces were removed or substituted.

Data & credits reports distinct ontology identifiers and cross-study matching-label groups separately from mesh/entry counts. Matching labels are overlap candidates, not proof of duplicate physical structures. A complete unique-entity count remains unverified.

## GitHub Pages deployment

The public site is served from the root of the `gh-pages` branch. Build with `npm ci`, `npm run test:all` and `npm run build -- --base=./`, then publish the contents of `dist` and an empty `.nojekyll` file to that branch. The optional Actions workflow is stored in `.github/templates/pages.yml`.
