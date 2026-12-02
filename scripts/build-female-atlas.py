"""Assemble female studies in the HRA frame while preserving source mesh files."""
from pathlib import Path
import json
from female_registration import pose_catalog, apply

root = Path(__file__).resolve().parents[1] / "public/models"
male = json.loads((root / "catalog.json").read_text())
bone_lessons = {s["name"].lower(): s for s in male["structures"]
                if s["system"] == "Skeleton" and s["metadataVerified"]}
atlas = dict(version=4, sex="female", reference="Female atlas · landmark-aligned educational composite",
             structures=[], components=[], hierarchy=[], chunks=[], counts={}, audit={})

for folder, study in [("female-skeleton", "Whole-body skeleton"), ("female", "HRA organs and regions"),
                      ("female-limbs", "Hip and leg")]:
    c = json.loads((root / folder / "catalog.json").read_text())
    vertices, matrices = pose_catalog(root, folder, c)
    for k in ["structures", "components"]:
        for item in c[k]:
            mesh_id = item["id"] if k == "components" else item["meshIds"][0]
            if mesh_id in matrices:
                matrix = matrices[mesh_id]
                points = apply(matrix, vertices[mesh_id])
                low, high = points.min(0), points.max(0)
                item["bounds"] = [low.tolist(), high.tolist()]
                item["center"] = ((low+high)/2).tolist()
                if k == "components":
                    item["displayMatrix"] = matrix.T.flatten().tolist()
            if k == "structures":
                item["study"] = study
                item["parentId"] = folder + "/" + item["parentId"]
                # Published general osteology applies to the same named bone in either reference.
                lesson = bone_lessons.get(item["name"].lower())
                if lesson and (item["category"] == "Bone" or "Skeleton" in item.get("secondarySystems", [])):
                    item["metadata"] = lesson["metadata"]
                    item["sources"].extend(s for s in lesson["sources"] if "OpenStax" in s["title"])
                    item["metadataVerified"] = True
                    item["synonyms"] += lesson["synonyms"]
            atlas[k].append(item)
    for node in c["hierarchy"]:
        node["id"] = folder + "/" + node["id"]
        if node["parentId"]:
            node["parentId"] = folder + "/" + node["parentId"]
        atlas["hierarchy"].append(node)
    for chunk in c["chunks"]:
        chunk["id"] = folder + "/" + chunk["id"]
        atlas["chunks"].append(chunk)
for key in ["components","structures","hierarchy","chunks"]:
    assert len({x["id"] for x in atlas[key]}) == len(atlas[key])
atlas["bounds"] = [[op(m["bounds"][i][a] for m in atlas["components"]) for a in range(3)]
                   for i,op in enumerate((min,max))]
s = atlas["structures"]
atlas["counts"] = dict(catalogEntries=len(s), identifiedConcepts=sum(p["identified"] for p in s),
                       unclassifiedEntries=sum(not p["identified"] for p in s), meshComponents=len(atlas["components"]),
                       verifiedMetadata=sum(p["metadataVerified"] for p in s))
atlas["audit"]["placement"] = "HRA reference frame with rigid regional landmark fits. Limb, hand and soft-tissue placement is approximate."
(root / "female-atlas.json").write_text(json.dumps(atlas,separators=(",",":"))+"\n")
print(atlas["counts"])
