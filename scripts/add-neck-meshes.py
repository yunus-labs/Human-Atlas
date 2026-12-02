"""Append seven BodyParts3D 4.3 meshes to the retained male model.
Usage: python scripts/add-neck-meshes.py DIR (FJ2808.obj and FJ3670..3676.obj).
Inputs: https://github.com/olivercase/body_parts_3d_api/tree/main/meshes
Run data:build afterward. Existing mesh buffers are preserved byte-for-byte.
"""
import hashlib
import json
from pathlib import Path
import re
import struct
import sys
import numpy as np

models = Path("public/models")
archive = models / "anatomy.glb"
registry_path = models / "registry.json"
registry = json.loads(registry_path.read_text())
raw = archive.read_bytes()
size = struct.unpack_from("<I", raw, 12)[0]
g = json.loads(raw[20:20+size])
binary = bytearray(raw[28+size:])
known = {p["id"]: p for p in registry}

def read_mesh(fid):
    data = (Path(sys.argv[1]) / (fid + ".obj")).read_bytes()
    lines = data.decode().splitlines()
    header = dict(line[2:].split(" : ", 1) for line in lines if line.startswith("# ") and " : " in line)
    assert header["File ID"] == fid and header["Compatibility version"] == "4.3"
    vertices = np.array([line.split()[1:4] for line in lines if line.startswith("v ")], dtype="<f4")
    vertices = vertices[:, [0, 2, 1]].copy()
    vertices[:, 2] *= -1
    faces = [[int(t.split("/")[0])-1 for t in line.split()[1:]] for line in lines if line.startswith("f ")]
    faces = np.asarray(faces, dtype="<u4")
    assert faces.shape[1] == 3 and faces.max() < len(vertices) and np.isfinite(vertices).all()
    return vertices, faces, header, hashlib.sha256(data).hexdigest()

def add_accessor(values, kind, component, target):
    values = np.ascontiguousarray(values)
    binary.extend(bytes((-len(binary)) % 4))
    view = len(g["bufferViews"])
    g["bufferViews"].append(dict(buffer=0, byteOffset=len(binary), byteLength=values.nbytes, target=target))
    binary.extend(values.tobytes())
    accessor = dict(bufferView=view, type=kind, componentType=component, count=len(values))
    if kind == "VEC3":
        accessor.update(min=values.min(axis=0).tolist(), max=values.max(axis=0).tolist())
    g["accessors"].append(accessor)
    return len(g["accessors"])-1

def neck_records():
    anchor = read_mesh("FJ2808")[0]
    assert np.max(np.abs(np.array(known["FJ2808"]["bounds"]) - [anchor.min(0), anchor.max(0)])) < 0.1
    for number in range(3670, 3677):
        fid = f"FJ{number}"
        v, f, header, digest = read_mesh(fid)
        yield fid, v, f, header["English name"], header["Concept ID"], digest, "Endocrine System", "BodyParts3D 4.3"

def z_anatomy_records():
    # Pinned upstream release: followorbounce/anatomy-explorer @ 81dd68dc.
    base = Path(sys.argv[1])
    hashes = {"organs.js":"8d8930a1dcb9f2be58f210bffa47505a7328326b158ec396a2af8a37edf53a1e",
              "skeleton.bin":"011edd50b6672154684336994600e796085c8bef9b7de3a58f80864215b0e609",
              "nerves.bin":"a6b3560db4bfaebb0d4295620795a5e873e1fdbcd611c831c8464d8e105d3665",
              "lymph.bin":"7fcc202435699c261008a091e86cc016d8479c54c1242ee8f1e4c1afef2fd2c4"}
    files={name:(base/name).read_bytes() for name in hashes}
    assert all(hashlib.sha256(files[name]).hexdigest()==digest for name,digest in hashes.items())
    records=[json.loads(line.strip().rstrip(",")) for line in files["organs.js"].decode().splitlines()
             if line.strip().startswith('{"id":')]
    anchors = {"left femur","left patella","right humerus","right patella","thyroid cartilage"}
    checked=set()
    for record in records:
        name,group=record["name"],record["system"]
        if name not in anchors and group != "lymph" and name not in ("left sciatic nerve","right sciatic nerve"):
            continue
        buf=files[group+".bin"]
        pos=np.frombuffer(buf,"<f4",record["v"]*3,record["o"]).reshape(-1,3)[:,[0,2,1]].copy()
        pos[:,2]*=-1
        if name in anchors:
            matching=next(r for r in registry if r["name"].lower()==name)
            assert np.max(np.abs(np.array(matching["bounds"])-[pos.min(0),pos.max(0)])) < 1
            checked.add(name)
            continue
        assert record["src"]=="Z-Anatomy" and record.get("sex") != "f"
        faces=np.frombuffer(buf,"<u4",record["t"]*3,record["o"]+record["v"]*12).reshape(-1,3)
        assert faces.max()<len(pos) and np.isfinite(pos).all()
        digest=hashlib.sha256(pos.tobytes()+faces.tobytes()).hexdigest()
        yield record["id"],pos,faces,name.capitalize(),None,digest,("Lymphatic System" if group=="lymph" else "Nervous System"),"Z-Anatomy"
    assert checked==anchors

records = z_anatomy_records() if "--za" in sys.argv else neck_records()
for fid, v, f, name, concept, digest, system, source in records:
    if fid in known:
        assert known[fid].get("sourceSha256") == digest
        continue
    vertices, inverse = np.unique(v, axis=0, return_inverse=True)
    faces = inverse.reshape(-1)[f]
    normals = np.zeros_like(vertices)
    face_normals = np.cross(vertices[faces[:,1]]-vertices[faces[:,0]], vertices[faces[:,2]]-vertices[faces[:,0]])
    for i in range(3):
        np.add.at(normals, faces[:,i], face_normals)
    normals /= np.maximum(np.linalg.norm(normals, axis=1)[:,None], 1e-12)
    position = add_accessor(vertices, "VEC3", 5126, 34962)
    normal = add_accessor(normals, "VEC3", 5126, 34962)
    indices = add_accessor(faces.astype("<u4").ravel(), "SCALAR", 5125, 34963)
    g["scenes"][0]["nodes"].append(len(g["nodes"]))
    g["nodes"].append(dict(name=fid, mesh=len(g["meshes"])))
    g["meshes"].append(dict(name=fid, primitives=[dict(attributes=dict(POSITION=position, NORMAL=normal), indices=indices)]))
    bounds = [vertices.min(0).tolist(), vertices.max(0).tolist()]
    registry.append(dict(id=fid, name=name, system=system,
                         fmaId=concept, bounds=bounds, center=np.mean(bounds, axis=0).tolist(),
                         meshRef=fid, source=source, sourceSha256=digest, triangles=len(faces)))
binary.extend(bytes((-len(binary)) % 4))
g["buffers"][0]["byteLength"] = len(binary)
encoded = json.dumps(g, separators=(",", ":")).encode()
encoded += b" " * ((-len(encoded)) % 4)
archive.write_bytes(struct.pack("<IIIII", 0x46546c67, 2, 28+len(encoded)+len(binary), len(encoded), 0x4e4f534a)
                    + encoded + struct.pack("<II", len(binary), 0x004e4942) + binary)
registry_path.write_text(json.dumps(registry, separators=(",", ":")))
