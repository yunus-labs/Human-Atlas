"""Build the independent female skeletal reference from a pinned BoneHub Git tree.
For Denver use the final female STL ZIP as sole argument (requires fast-simplification).
BoneHub inputs: tree JSON and a directory of the tree's female binary STLs (by basename).
The Git blob digest is checked for each file before conversion.
"""
import re
import zipfile
import hashlib
import json
from pathlib import Path
import struct
import sys
import numpy as np

denver = Path(sys.argv[1]).suffix == ".zip"
entries = []
components = []
chunks = []
groups = {}
if denver:
    revision = "9886eda040f6087bbb65182530f8bd262be456f366b155025c12b3dc56da774e"
    assert hashlib.sha256(Path(sys.argv[1]).read_bytes()).hexdigest() == revision
    archive = zipfile.ZipFile(sys.argv[1])
    folder = Path("public/models/female-limbs")
    source = "https://doi.org/10.56902/COB.vh.2022.1"
    title = "Visible Human Female · Denver lower extremities"
    for filename in sorted(archive.namelist()):
        if not filename.endswith(".stl"):
            continue
        _, side, category, label, _ = Path(filename).stem.split("_")
        key = side + "_" + category
        groups.setdefault(key, []).append(dict(path=filename, category=category, side=side, label=label))
    groups = {f"{key}_{start//8+1}": files[start:start+8]
              for key, files in groups.items() for start in range(0,len(files),8)}
else:
    tree = json.loads(Path(sys.argv[1]).read_text())
    revision = "c315569199186c94e72e4bc509cd0110eb3b78e6"
    assert tree["sha"] == revision
    folder = Path("public/models/female-skeleton")
    source = "https://doi.org/10.57967/hf/10464"
    title = "Visible Human Female skeletal study · BoneHub"
    for node in tree["tree"]:
        path = Path(node["path"])
        if "02_Female" in path.parts and path.suffix == ".stl":
            groups.setdefault(path.parent.name, []).append(node)
folder.mkdir(exist_ok=True)

for region, files in groups.items():
    data = bytearray()
    g = dict(asset=dict(version="2.0"), scene=0, scenes=[dict(nodes=[])],
             nodes=[], meshes=[], bufferViews=[], accessors=[], buffers=[])
    mesh_ids = []
    def accessor(array, kind, component):
        array = np.ascontiguousarray(array)
        view = len(g["bufferViews"])
        g["bufferViews"].append(dict(buffer=0, byteOffset=len(data), byteLength=array.nbytes))
        data.extend(array.tobytes())
        a = dict(bufferView=view, componentType=component, count=len(array), type=kind)
        if kind == "VEC3":
            a.update(min=array.min(0).tolist(), max=array.max(0).tolist())
        g["accessors"].append(a)
        return len(g["accessors"])-1

    for node in files:
        path = Path(node["path"])
        raw = archive.read(node["path"]) if denver else (Path(sys.argv[2]) / path.name).read_bytes()
        assert denver or hashlib.sha1(f"blob {len(raw)}\0".encode()+raw).hexdigest() == node["sha"]
        count = struct.unpack_from("<I", raw, 80)[0]
        dtype = np.dtype([("normal","<f4",3),("vertices","<f4",(3,3)),("attributes","<u2")])
        if len(raw) == 84 + count*50:
            points = np.frombuffer(raw, dtype=dtype, offset=84)["vertices"].reshape(-1,3)
        else:
            assert raw.startswith(b"solid ")
            points = np.array([line.split()[1:4] for line in raw.splitlines()
                               if line.lstrip().startswith(b"vertex ")], dtype="<f4")
            assert len(points) == 3*raw.count(b"endfacet") and len(points) > 0
        points = points[:,[0,2,1]].copy()
        points[:,0 if denver else 2] *= -1
        assert np.isfinite(points).all()
        v, indices = np.unique(points, axis=0, return_inverse=True)
        faces = indices.reshape(-1,3)
        if denver and len(faces) > 8000:
            import fast_simplification
            v, faces = fast_simplification.simplify(v, faces, target_count=max(8000,len(faces)//4))
            v = v.astype("<f4")
        indices = faces.reshape(-1)
        n = np.zeros_like(v)
        normals = np.cross(v[faces[:,1]]-v[faces[:,0]],v[faces[:,2]]-v[faces[:,0]])
        for i in range(3):
            np.add.at(n,faces[:,i],normals)
        n /= np.maximum(np.linalg.norm(n,axis=1)[:,None],1e-12)
        primitive = dict(attributes=dict(POSITION=accessor(v,"VEC3",5126), NORMAL=accessor(n,"VEC3",5126)),
                         indices=accessor(indices.reshape(-1).astype("<u4"),"SCALAR",5125))
        identity = "vhf-" + path.stem.lower().replace("_","-")
        g["scenes"][0]["nodes"].append(len(g["nodes"]))
        g["nodes"].append(dict(name=identity,mesh=len(g["meshes"])))
        g["meshes"].append(dict(primitives=[primitive]))
        mesh_ids.append(identity)
        bounds = [v.min(0).tolist(),v.max(0).tolist()]
        center = np.mean(bounds,axis=0).tolist()
        words = path.stem.lower().split("_")
        side = words[-1] if words[-1] in ("left","right") else "unspecified"
        name = " ".join([side]+words[:-1] if side != "unspecified" else words).capitalize()
        category = node.get("category","Bone")
        system = {"Muscle":"Muscular System","Bone":"Skeleton","Cartilage":"Skeleton","Ligament":"Skeleton"}[category]
        if denver:
            label = re.sub(r"(?<=[a-z])(?=[A-Z])"," ",node["label"]).lower()
            label = {"illiacus":"iliacus","quadratis femoris":"quadratus femoris","semitendonosus":"semitendinosus","calcaneous":"calcaneus"}.get(label,label)
            side = "unspecified" if label in ("sacrum","coccyx") else node["side"].lower()
            name = (label if side == "unspecified" else side+" "+label).capitalize()
        entries.append(dict(id=identity,name=name,system=system,category=category,latin=None,
            subsystem=region.replace("_"," ").title(),group=side.capitalize(),laterality=side,region=region.replace("_"," ").title(),
            fmaId=None,identified=False,parentId="vhf-"+system,meshIds=[identity],relatedIds=[],synonyms=[path.stem],
            sources=[dict(title=title,url=source)],metadataVerified=False,
            bounds=bounds,center=center,metadata=dict(description=None,location=None,function=None,origin=None,insertion=None,notes=[])))
        components.append(dict(id=identity,structureId=identity,system=system,bounds=bounds,center=center,
            original=dict(position=[0,0,0],quaternion=[0,0,0,1],scale=[1,1,1])))
    g["buffers"]=[dict(byteLength=len(data))]
    header=json.dumps(g,separators=(",",":")).encode()
    header+=b" "*((-len(header))%4)
    content=struct.pack("<IIIII",0x46546c67,2,28+len(header)+len(data),len(header),0x4e4f534a)+header+struct.pack("<II",len(data),0x004e4942)+data
    filename=region.lower()+".glb"
    (folder/filename).write_bytes(content)
    chunks.append(dict(id=region,system=system,url="/models/"+folder.name+"/"+filename,meshIds=mesh_ids,bytes=len(content),sha256=hashlib.sha256(content).hexdigest()))
bounds=[np.min([m["bounds"][0] for m in components],axis=0).tolist(),np.max([m["bounds"][1] for m in components],axis=0).tolist()]
mid=np.mean(bounds,axis=0)
for m in components:
    vector=((np.array(m["center"])-mid)*0.5).tolist()
    offset = [0,0,160] if m["system"]=="Muscular System" else [0,0,0]
    m["explode"]=dict(piece=vector,structure=vector,system=offset,hierarchy=(np.array(vector)+offset).tolist())
catalog=dict(version=3,sex="female",reference=title,structures=entries,
    components=components,chunks=chunks,bounds=bounds,hierarchy=[dict(id="vhf-"+system,name=system,level="system",parentId=None,provenance="Source tissue groups") for system in sorted({m["system"] for m in components})],
    counts=dict(catalogEntries=len(entries),identifiedConcepts=0,unclassifiedEntries=len(entries),meshComponents=len(components),verifiedMetadata=0),
    audit=dict(source=source,revision=revision,license="CC BY 4.0"))
(folder/"catalog.json").write_text(json.dumps(catalog,separators=(",",":"))+"\n")
