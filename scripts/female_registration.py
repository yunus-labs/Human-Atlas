"""Landmark-guided educational pose registration in millimetres. No source mesh is edited."""
import json
import struct
from pathlib import Path

import numpy as np
from scipy.optimize import least_squares
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation


def read_vertices(root, catalog, attribute="POSITION"):
    meshes = {}
    for chunk in catalog["chunks"]:
        data = (root / chunk["url"].removeprefix("/models/")).read_bytes()
        size = struct.unpack_from("<I", data, 12)[0]
        gltf = json.loads(data[20:20+size])
        for node in gltf["nodes"]:
            primitive = gltf["meshes"][node["mesh"]]["primitives"][0]
            acc = gltf["accessors"][primitive["attributes"][attribute]]
            view = gltf["bufferViews"][acc["bufferView"]]
            assert acc["componentType"] == 5126 and view.get("byteStride", 12) == 12
            meshes[node["name"]] = np.frombuffer(data, "<f4", 3*acc["count"],
                28+size+view.get("byteOffset", 0)+acc.get("byteOffset", 0)).reshape(-1, 3)
    return meshes


def rigid(source, target):
    a, b = np.asarray(source, dtype=float), np.asarray(target, dtype=float)
    u, _, vt = np.linalg.svd((a-a.mean(0)).T @ (b-b.mean(0)))
    rot = vt.T @ np.diag([1., 1., np.linalg.det(vt.T @ u.T)]) @ u.T
    mat = np.eye(4)
    mat[:3,:3] = rot
    mat[:3,3] = b.mean(0)-rot@a.mean(0)
    return mat


def apply(mat, vertices):
    return vertices @ mat[:3,:3].T + mat[:3,3]


def midpoint(v):
    return (v.min(0)+v.max(0))/2


def fit_bone(v, ref):
    # Symmetric ICP on corresponding named bones only. Scale stays at one.
    a = v[::max(1,len(v)//1500)]
    b = ref[::max(1,len(ref)//1500)]
    mat = np.eye(4)
    mat[:3,3] = midpoint(ref)-midpoint(v)
    tree = cKDTree(b)
    for _ in range(35):
        moved = apply(mat, a)
        near = tree.query(moved)[1]
        other = cKDTree(moved).query(b)[1]
        mat = rigid(np.vstack((a,a[other])), np.vstack((b[near],b)))
    return mat


def joint_axis(start, end, dest_start, dest_end):
    a, b = end-start, dest_end-dest_start
    a, b = a/np.linalg.norm(a), b/np.linalg.norm(b)
    axis = np.cross(a,b)
    rot = Rotation.from_rotvec(axis / max(np.linalg.norm(axis),1e-12) *
                               np.arctan2(np.linalg.norm(axis),a@b)).as_matrix()
    mat = np.eye(4)
    mat[:3,:3] = rot
    mat[:3,3] = dest_start-rot@start
    return mat


def fit_envelope(groups, pivot, skin, normals, tree, initial_angle=0, rotation_limit=1.1, translation_limit=12):
    """Rotate a complete region about its joint. Penalise joint displacement and rotation."""
    points = np.vstack([v[::max(1, len(v)//250)] for v in groups])
    def residual(x):
        rot = Rotation.from_rotvec(x[:3]).as_matrix()
        moved = (points-pivot) @ rot.T + pivot + x[3:]
        _, idx = tree.query(moved)
        signed = np.sum((moved-skin[idx])*normals[idx], axis=1)
        return np.r_[np.maximum(signed+2, 0), x[:3]*15, x[3:]*2]
    start = np.array([np.deg2rad(initial_angle),0,0,0,0,0])
    result = least_squares(residual,start,bounds=([-rotation_limit]*3+[-translation_limit]*3,[rotation_limit]*3+[translation_limit]*3),
                           diff_step=0.001, max_nfev=60)
    rot = Rotation.from_rotvec(result.x[:3]).as_matrix()
    mat = np.eye(4)
    mat[:3,:3] = rot
    mat[:3,3] = pivot + result.x[3:] - rot@pivot
    return mat


def pose_catalog(root, folder, catalog):
    vertices = read_vertices(root, catalog)
    if folder == "female":
        return vertices, {}
    hra = json.loads((root/"female/catalog.json").read_text())
    target_vertices = read_vertices(root, hra)
    target = {s["name"].lower():target_vertices[s["meshIds"][0]] for s in hra["structures"]}
    bones = {s["name"].lower():vertices[s["meshIds"][0]] for s in catalog["structures"]
             if s["category"] == "Bone"}
    matrices = {}
    limbs = {}
    for side in ("left","right"):
        limbs[side] = {bone:fit_bone(bones[side+" "+bone],target[side+" "+bone])
                       for bone in ("femur","fibula","tibia","patella")}
    trunk = fit_bone(bones["sacrum"],target["fused sacrum"])
    arms = {}
    if folder == "female-skeleton":
        spine = [(bones[f"vertebra t{i}"],target[f"thoracic vertebra {i}"]) for i in range(1,13)]
        spine += [(bones[f"vertebra l{i}"],target[f"lumbar vertebra {i}"]) for i in range(1,6)]
        trunk = rigid([midpoint(a) for a,b in spine], [midpoint(b) for a,b in spine])
        for side in ("left","right"):
            hum = bones[side+" humerus"]
            shoulder = midpoint(hum[hum[:,1] >= np.percentile(hum[:,1],90)])
            elbow = midpoint(hum[hum[:,1] <= np.percentile(hum[:,1],7)])
            wrist = midpoint(bones[side+" scaphoid"])
            upper = apply(trunk, shoulder)
            # HRA skin cross-sections at elbow/wrist heights constrain the arm axes.
            skin = target["skin of body"]
            def arm_center(y):
                strip = skin[(np.abs(skin[:,1]-y)<5) &
                             ((skin[:,0]>180) if side=="left" else (skin[:,0]<-190))]
                assert len(strip) >= 6
                centre = midpoint(strip)
                centre[1] = y
                return centre
            elbow_target = arm_center(310)
            arm = joint_axis(shoulder,elbow,upper,elbow_target)
            joined_elbow = apply(arm,elbow)
            wrist_target = arm_center(128)
            forearm = joint_axis(elbow,wrist,joined_elbow,wrist_target)
            joined_wrist = apply(forearm,wrist)
            # Keep the hand rigidly attached to its source forearm. Independent
            # skin-envelope fits had opened the left radiocarpal joint by ~10 mm.
            hand = forearm.copy()
            arms[side] = arm,forearm,hand

    for s in catalog["structures"]:
        name = s["name"].lower()
        side = s["laterality"]
        mat = trunk
        if side in limbs:
            fits = limbs[side]
            short = name.removeprefix(side+" ")
            if short in fits and s["category"]=="Bone":
                mat = fits[short]
            elif folder=="female-limbs":
                y = s["center"][1]
                if short != "pelvis":
                    mat = fits["tibia"] if y<midpoint(bones[side+" patella"])[1] else fits["femur"]
            elif "FOOT" in s["region"].upper():
                mat = fits["tibia"]
            elif "HAND" in s["region"].upper():
                mat = arms[side][2]
            elif short in ("radius","ulna"):
                mat = arms[side][1]
            elif short=="humerus":
                mat = arms[side][0]
        matrices[s["meshIds"][0]] = mat
    skin_id = next(s["meshIds"][0] for s in hra["structures"] if "VH_F_skin" in s["synonyms"])
    skin = target_vertices[skin_id]
    skin_chunk = next(c for c in hra["chunks"] if skin_id in c["meshIds"])
    normals = read_vertices(root, {"chunks":[skin_chunk]}, "NORMAL")[skin_id]
    tree = cKDTree(skin)
    for side in ("left", "right"):
        sided = [s for s in catalog["structures"] if s["laterality"] == side]
        def posed(s):
            mesh = s["meshIds"][0]
            return apply(matrices[mesh], vertices[mesh])
        def adjust(group, joint, angle=0, guides=None, pivot=None, limits=(1.1,12)):
            if pivot is None:
                reference = next(s for s in sided if s["name"].lower()==side+" "+joint and s["category"]=="Bone")
                pivot = midpoint(posed(reference))
            correction = fit_envelope([posed(s) for s in guides or group],pivot,skin,normals,tree,angle,*limits)
            for part in group:
                mesh = part["meshIds"][0]
                matrices[mesh] = correction @ matrices[mesh]
        foot_names = {"calcaneus","cuboid","intermediate cuneiform","lateral cuneiform","medial cuneiform",
                      "navicular","phalanges","talus"}
        foot = [s for s in sided if "foot" in s["region"].lower() or
                s["name"].lower().removeprefix(side+" ") in foot_names]
        adjust(foot,"talus",-30)
        if folder=="female-skeleton":
            arm = [s for s in sided if "upper extremity" in s["region"].lower() or "hand" in s["region"].lower()]
            adjust(arm,"humerus",guides=[s for s in arm if "hand" not in s["region"].lower()])
    return vertices, matrices
