# Anatomical model attribution

BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International.

- Source dataset: BodyParts3D 4.0, IS-A polygon mesh archive (99% reduction), https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html
- Official license: https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html (updated 27 February 2025)
- License text: https://creativecommons.org/licenses/by/4.0/
- Dataset DOI: https://doi.org/10.18908/lsdba.nbdc00837-000
- Research: Mitsuhashi N, Fujieda K, Tamura T, Kawamoto S, Takagi T, Okubo K. BodyParts3D: 3D structure database for anatomical concepts. Nucleic Acids Research 37, D782–D785 (2009). https://doi.org/10.1093/nar/gkn613

Changes: selected source meshes, converted OBJ to GLB, rotated from Z-up to Y-up, generated smooth normals, applied schematic system colors, and reduced polygon count using quadric edge-collapse simplification for interactive browser display. Native millimeter dimensions retained. English names and FMA identifiers come from the original OBJ headers. Some distinct mesh elements share a concept name; mesh IDs remain unique. System classification is an application grouping, not a validated clinical ontology.

The archive's older OBJ headers refer to CC BY-SA 2.1 Japan. The current official archive license page supersedes that historical label with CC BY 4.0. Attribution is retained here. Commercial reuse is permitted by CC BY 4.0 subject to its attribution and change-notice conditions. This dataset depicts an adult male reference body and is not patient-specific or suitable for diagnosis. Decimation reduces fine surface detail.

## v2 changes

Original model and registry retained. Identical geometry arrays split into 14 GLBs; repeated source FMA concepts grouped, missing identities explicitly labeled, and deterministic illustrative exploded offsets added. Application hierarchy is not a source-validated anatomical ontology. Educational summaries paraphrase OpenStax Anatomy and Physiology, sections 8.2 (https://openstax.org/books/anatomy-and-physiology/pages/8-2-bones-of-the-upper-limb) and 8.4 (https://openstax.org/books/anatomy-and-physiology/pages/8-4-bones-of-the-lower-limb). These links are also recorded per summarized entry.

## Female reference (v7)
Human Reference Atlas / HuBMAP, Kristen Browne, Heidi Schlehlein and contributors.
CC BY 4.0: https://creativecommons.org/licenses/by/4.0/
License statement: https://humanatlas.io/3d-reference-library
Metadata: https://lod.humanatlas.io/ref-organ/united-female/v1.10/
Source: https://cdn.humanatlas.io/digital-objects/ref-organ/united-female/v1.10/assets/3d-vh-f-united.glb
Source SHA256: 95f0c3d2f918582608692ca1139e8bdb18c147a16470e9ee9af8b276bd77c422

Adaptations: world transforms baked in millimetres, coincident vertices welded within components, dense components simplified to the greater of 6,000 faces or 18% of their original faces, normals recomputed, split into progressive chunks. Original node names and ontology references retained. Materials are illustrative; the source supplies no photographic textures. Female coverage is partial, especially skeleton and muscles. No male geometry is substituted. Import pipeline: scripts/import-hra-female.py (requires numpy and fast-simplification).

Three.js RoomEnvironment provides procedural studio reflections under Three.js MIT license. No paid assets are included.

## Additional male neck anatomy

BodyParts3D 4.3, © DBCLS, distributed with the source collection under CC BY-SA 2.1 Japan. The seven adapted neck meshes FJ3670–FJ3676 retain that license. Source OBJ header identities and checksums are recorded in the registry. Conversion preserves source millimetres, rotates Z-up to Y-up, welds coincident positions and regenerates normals. The thyroid cartilage common to both releases was checked in this coordinate frame before import.

https://github.com/olivercase/body_parts_3d_api
https://creativecommons.org/licenses/by-sa/2.1/jp/

## Independent female skeletal study

Alavi, S. H. and Asseln, M. (2026), visible-human-3d-models. https://doi.org/10.57967/hf/10464
Andreassen et al. (2023), Three Dimensional Lower Extremity Musculoskeletal Geometry of the Visible Human Female and Male. https://doi.org/10.1038/s41597-022-01905-2
CC BY 4.0. https://creativecommons.org/licenses/by/4.0/
Female STL collection from https://github.com/BoneHub/Educational-Atlas/tree/c315569199186c94e72e4bc509cd0110eb3b78e6/webpage/Mesh/02_Female
Adaptations include axis conversion, vertex welding, regenerated normals, and conversion to regional GLB files. Source pose and units retained independently of HRA.

## Female hip and leg anatomy

Center for Orthopaedic Biomechanics, University of Denver, Thor E. Andreassen, Donald R. Hume, Landon D. Hamilton, Karen E. Walker, Sean E. Higinbotham and Kevin B. Shelburne. Visible Human Female, final STL collection. CC BY 4.0. https://doi.org/10.56902/COB.vh.2022.1
https://creativecommons.org/licenses/by/4.0/
Original relative positions retained in a separate reference. Adaptations include axis conversion to Y-up, vertex welding, normal regeneration, reduction of dense meshes and regional GLB chunking.

## Male lymph nodes and sciatic nerves

Z-Anatomy contributors, derived from BodyParts3D (© DBCLS). The 148 source lymph-node entries and bilateral sciatic nerves are distributed under CC BY-SA 4.0. The upstream anatomy-explorer project adapted the positions to BodyParts3D using a bone-anchored warp. Local positioning remains approximate. Human Atlas rotated the coordinates to Y-up, generated normals and packaged the meshes into system GLBs.
https://www.z-anatomy.com/
https://creativecommons.org/licenses/by-sa/4.0/
https://github.com/followorbounce/anatomy-explorer/tree/81dd68dc0b275a17e9213a64152d6996b7e079f7

The assembled Female view applies regional rigid transforms to the BoneHub and Denver meshes for approximate educational placement in the HRA frame. Original mesh files are preserved.

Female overview meshes are simplified derivatives of the corresponding credited studies, under their respective licenses. Full-resolution source meshes are used for close inspection.
