import { useEffect, useMemo, useRef, useState } from "react";
import * as T from "three";
import { anatomyLoadJobs } from "./femaleLoading";
import { fetchModel } from "./modelLoading";
import { addSurfaceColour, updateSurface } from "./surface";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { createCameraControls } from "./cameraControls";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshBVH, acceleratedRaycast } from "three-mesh-bvh";
import {
  colors,
  type Catalog,
  type ExplodeMode,
  type SectionPlane,
  type Component,
} from "./types";
import { displacement, pieceLayout, orientations, fitDistance, fetchAsset, visibleChunks, renderHidden } from "./core";
export interface ViewerStats {
  meshes: number;
  triangles: number;
  drawCalls: number;
  geometries: number;
  fps: number;
  heapMB: number | null;
}
export interface ViewerProps {
  catalog: Catalog;
  natural?: boolean;
  hidden: string[];
  selected: string[];
  active: string | null;
  explode: number;
  mode: ExplodeMode;
  view: { name: string; seq: number };
  clip: { plane: SectionPlane; offset: number; flip: boolean };
  retry: number;
  onSelect: (id: string, add: boolean) => void;
  onHover: (s: string) => void;
  onStatus: (s: string) => void;
  onProgress: (loaded: number, total: number) => void;
  onStats: (s: ViewerStats) => void;
}
function dispose(root: T.Object3D) {
  root.traverse((o) => {
    if (o instanceof T.Mesh) {
      (o.geometry as T.BufferGeometry & { boundsTree?: MeshBVH }).boundsTree =
        undefined;
      o.geometry.dispose();
      (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) =>
        m.dispose(),
      );
    }
  });
}
export default function Viewer(p: ViewerProps) {
  const el = useRef<HTMLDivElement>(null),
    latest = useRef(p);
  const assembled = p.explode === 0, sectioned = p.clip.plane !== "none";
  const hiddenForView = useMemo(() => renderHidden(p.catalog,p.hidden,assembled,sectioned),
    [p.catalog,p.hidden,assembled,sectioned]);
  latest.current = {...p,hidden:hiddenForView};
  const [epoch, setEpoch] = useState(0);
  useEffect(() => {
    if (!el.current) return;
    const host = el.current;
    const female = p.catalog.sex === "female";
    const mobileFemale = female && (window.innerWidth <= 760 || window.matchMedia?.("(pointer: coarse)").matches);
    let interacting = false;
    let dead = false,
      frame = 0,
      lost = false;
    const abort = new AbortController(),
      scene = new T.Scene();
    scene.background = new T.Color("#f4f5f2");
    const camera = new T.PerspectiveCamera(35, 1, 0.005, 1000);
    let renderer: T.WebGLRenderer;
    try {
      renderer = new T.WebGLRenderer({
        antialias: !mobileFemale,
        powerPreference: "high-performance",
      });
    } catch {
      p.onStatus(
        "WebGL unavailable. Search and metadata remain usable. Enable hardware acceleration or use a WebGL-capable browser, then Retry.",
      );
      return;
    }
    const maxPixelRatio = Math.min(devicePixelRatio, mobileFemale ? 1 : female ? 1.25 : 1.75);
    let pixelRatio = maxPixelRatio, frameSum = 0, frameSamples = 0, previousDraw = false;
    renderer.setPixelRatio(pixelRatio);
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.localClippingEnabled = true;
    const canvas = renderer.domElement;
    host.appendChild(canvas);
    canvas.tabIndex = 0;
    canvas.setAttribute(
      "aria-label",
      "3D anatomy. Arrow keys orbit; plus/minus zoom. Select structures using the keyboard-accessible sidebar.",
    );
    const controls = createCameraControls(camera, canvas);
    controls.addEventListener("start", () => { interacting = true; });
    controls.addEventListener("end", () => { interacting = false; });
    const pmrem=new T.PMREMGenerator(renderer), room=new RoomEnvironment();
    const environment=pmrem.fromScene(room,0.04);
    scene.environment=environment.texture;
    scene.environmentIntensity=0.55;
    room.dispose();pmrem.dispose();
    scene.add(new T.HemisphereLight(0xfffaf4, 0x66717b, 0.65));
    for (const [pos, intensity] of [
      [[-3, 4, 5], 2.3],
      [[4, 1, -4], 1.0],
    ] as [[number, number, number], number][]) {
      const l = new T.DirectionalLight(0xfff9ee, intensity);
      l.position.set(...pos);
      scene.add(l);
    }
    const nativeBox = new T.Box3(
        new T.Vector3(...p.catalog.bounds[0]),
        new T.Vector3(...p.catalog.bounds[1]),
      ),
      center = nativeBox.getCenter(new T.Vector3()),
      size = nativeBox.getSize(new T.Vector3()),
      scale = 2.85 / size.y,
      root = new T.Group();
    root.scale.setScalar(scale);
    root.position.copy(center).multiplyScalar(-scale);
    scene.add(root);
    let layout = new Map<string, [number, number, number]>();
    let layoutVisibility = latest.current.hidden;
    const meshes: T.Mesh[] = [],
      components = new Map(p.catalog.components.map((m) => [m.id, m])),
      structures = new Map(p.catalog.structures.map((s) => [s.id, s])),
      plane = new T.Plane();
    let hover: T.Mesh | null = null,
      triangles = 0,
      lastSelection = "",
      lastView = -1,
      lastClip = "",
      lastVisual = "",
      lastExplosion = "",
      targetPos: T.Vector3 | null = null,
      targetLook: T.Vector3 | null = null,
      dirty = true,
      lastFrame = performance.now(),
      lastStats = performance.now(),
      frames = 0;
    const fit = (box: T.Box3, dir?: T.Vector3) => {
      if (box.isEmpty()) return;
      targetLook = box.getCenter(new T.Vector3());
      const s = box.getSize(new T.Vector3());
      const direction = (dir || camera.position.clone().sub(controls.target)).normalize();
      let distance = fitDistance([s.x, s.y, s.z], camera.aspect);
      const q = latest.current;
      if (q.mode === "piece" && q.explode > 0 && Math.abs(direction.z) > 0.999) {
        // Include the frontmost surface in the fit so the tighter margin cannot crop it.
        const halfFov = Math.tan(T.MathUtils.degToRad(camera.fov / 2));
        distance = 1.1 * Math.max(s.y, s.x / Math.max(camera.aspect, 0.1)) / (2 * halfFov) + s.z / 2;
      }
      targetPos = targetLook.clone().addScaledVector(direction, distance);
      dirty = true;
    };
    // Use target bounds, including unloaded pieces, so camera fit never races
    // progressive loading or interpolation. Catalog bounds are native-world bounds.
    const boxFor = (ids?: Set<string>) => {
      const b = new T.Box3(), q=latest.current;
      const hidden=new Set(q.hidden);
      for (const c of p.catalog.components) {
        if (hidden.has(c.structureId) || (ids && !ids.has(c.structureId))) continue;
        const offset=displacement(c,q.mode,q.explode,layout);
        for (const corner of c.bounds)
          b.expandByPoint(new T.Vector3(...corner).add(new T.Vector3(...offset))
            .sub(center).multiplyScalar(scale));
      }
      return b;
    };
    let layoutRevision = 0;
    const resize = () => {
      renderer.setSize(host.clientWidth, Math.max(host.clientHeight, 1));
      camera.aspect = host.clientWidth / Math.max(host.clientHeight, 1);
      camera.updateProjectionMatrix();
      if (latest.current.explode > 0) layout = pieceLayout(p.catalog, latest.current.hidden, camera.aspect);
      layoutRevision++;
      const q = latest.current;
      fit(boxFor(q.selected.length && !(q.mode === "piece" && q.explode > 0) ? new Set(q.selected) : undefined));
      dirty = true;
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();
    camera.position.set(
      0,
      0,
      fitDistance([size.x * scale, 2.85, size.z * scale], camera.aspect),
    );
    const jobs = [...anatomyLoadJobs(p.catalog)];
    const loader = new GLTFLoader(),
      queue = [...jobs].sort(
        (a, b) =>
          Number(b.system === "Skeleton") - Number(a.system === "Skeleton") || b.bytes - a.bytes,
      );
    let activeLoads = 0;
    const completed = new Set<string>();
    const overviewMeshes = new Map<string,T.Mesh[]>();
    const detailLoaded = new Set<string>();
    const detailFailedAt = new Map<string,number>();
    let refining = false;
    const extraGeometry = new Set<T.BufferGeometry>();
    const clipPlanes = [plane];
    const applyPose = (geometry: T.BufferGeometry, c: Component) => {
      if (c.displayMatrix) geometry.applyMatrix4(new T.Matrix4().fromArray(c.displayMatrix));
      addSurfaceColour(geometry,structures.get(c.structureId));
      geometry.computeBoundingBox();
    };
    async function refine(url: string, group: T.Mesh[]) {
      refining = true;
      try {
        const bytes = await fetchAsset(url,abort.signal);
        if (dead) return;
        const gltf = await loader.parseAsync(bytes,"");
        if (dead) { dispose(gltf.scene); return; }
        const full = new Map<string,T.Mesh>();
        gltf.scene.traverse(o => { if (o instanceof T.Mesh) full.set(o.name,o); });
        if (group.length !== full.size || group.some(m => !full.has(m.name))) {
          dispose(gltf.scene);
          throw Error("Invalid detail mapping");
        }
        for (const [index,m] of group.entries()) {
          if(index%8===0) {
            await new Promise(resolve=>setTimeout(resolve,0));
            if(dead) { dispose(gltf.scene); return; }
          }
          const source = full.get(m.name)!;
          const geometry = source.geometry;
          applyPose(geometry,m.userData.component);
          m.userData.fullGeometry = geometry;
          extraGeometry.add(geometry);
          (Array.isArray(source.material) ? source.material : [source.material]).forEach(mat => mat.dispose());
        }
        detailLoaded.add(url);
        if (detailFailedAt.delete(url) && detailFailedAt.size === 0 && failures.length === 0) latest.current.onStatus("");
      } catch {
        if (!dead) {
          detailFailedAt.set(url,performance.now());
          latest.current.onStatus("Full detail could not load. The overview is available. Retry to reload.");
        }
      } finally {
        refining = false;
      }
    }
    const viewPoint = new T.Vector3();
    function updateDetail() {
      let request: [string,T.Mesh[]] | undefined;
      let priority = 0;
      const focalPixels = host.clientHeight / (2*Math.tan(T.MathUtils.degToRad(camera.fov/2)));
      for (const [url,group] of overviewMeshes) {
        for (const m of group) {
          if (!m.visible) continue;
          const c = m.userData.component as Component;
          viewPoint.set(...c.center).add(m.position).sub(center).multiplyScalar(scale);
          const pixels = m.userData.span * focalPixels / Math.max(0.001,viewPoint.distanceTo(camera.position));
          const score = selected.has(c.structureId) ? Infinity : pixels;
          const detail = female ? selected.has(c.structureId) : score >= (m.geometry === m.userData.fullGeometry ? 95 : 135);
          const desired = (detail && m.userData.fullGeometry) || m.userData.overviewGeometry;
          if (m.geometry !== desired) {
            triangles += (desired.index.count-m.geometry.index!.count)/3;
            m.geometry = desired;
            dirty = true;
          }
          if (detail && score>priority && !detailLoaded.has(url) &&
              (!detailFailedAt.has(url) || performance.now()-detailFailedAt.get(url)!>30000)) {
            priority = score;
            request = [url,group];
          }
        }
      }
      if (female && !refining) for (const [url, group] of overviewMeshes) {
        if (!detailLoaded.has(url) || group.some(m => m.visible && selected.has(m.userData.structureId))) continue;
        for (const m of group) {
          const full = m.userData.fullGeometry as T.BufferGeometry | undefined;
          if (!full) continue;
          if (m.geometry === full) {
            const overview = m.userData.overviewGeometry as T.BufferGeometry;
            triangles += (overview.index!.count-full.index!.count)/3;
            m.geometry = overview;
            dirty = true;
          }
          extraGeometry.delete(full);
          (full as T.BufferGeometry & {boundsTree?: MeshBVH}).boundsTree = undefined;
          full.dispose();
          delete m.userData.fullGeometry;
        }
        detailLoaded.delete(url);
      }
      if (request && !interacting && !refining && (priority === Infinity || activeLoads === 0)) void refine(...request);
    }
    let wantedVisibility: string[] | undefined;
    let wantedUrls = new Set<string>();
    const wanted = () => {
      if (latest.current.hidden !== wantedVisibility) {
        wantedVisibility = latest.current.hidden;
        const visible = new Set(visibleChunks(p.catalog, wantedVisibility).flatMap(c => c.meshIds));
        wantedUrls = new Set(jobs.filter(c => c.meshIds.some(id => visible.has(id))).map(c => c.url));
      }
      return wantedUrls;
    };
    const reportProgress = () => {
      const needed = wanted();
      latest.current.onProgress([...needed].filter(url => completed.has(url)).length, needed.size);
    };
    const failures: string[] = [];
    latest.current.onStatus("");
    latest.current.onProgress(0, queue.length);
    async function load() {
      activeLoads++;
      while (queue.length && !dead) {
        const ids = wanted();
        const index = queue.findIndex(c => ids.has(c.url));
        if (index < 0) break;
        const [chunk] = queue.splice(index, 1);
        try {
          let bytes: ArrayBuffer;
          let overview = true;
          try {
            bytes = await fetchModel(chunk.sourceUrls ? chunk.url : chunk.url.replace("/models/","/models/overview/"), abort.signal);
          } catch (error) {
            if (dead || abort.signal.aborted || chunk.sourceUrls) throw error;
            overview = false;
            bytes = await fetchAsset(chunk.url, abort.signal);
          }
          if (dead) return;
          if (!wanted().has(chunk.url)) { queue.push(chunk); continue; }
          const g = await loader.parseAsync(bytes, "");
          if (dead) {
            dispose(g.scene);
            return;
          }
          const chunkMeshes: T.Mesh[] = [];
          g.scene.traverse((o) => {
            if (o instanceof T.Mesh) chunkMeshes.push(o);
          });
          if (
            chunkMeshes.length !== chunk.meshIds.length ||
            new Set(chunkMeshes.map(m => m.name)).size !== chunk.meshIds.length ||
            chunkMeshes.some((m) => !chunk.meshIds.includes(m.name) || !components.has(m.name))
          ) {
            dispose(g.scene);
            throw Error("Invalid mesh mapping");
          }
          for (const [meshIndex, o] of chunkMeshes.entries()) {
            if (meshIndex % 8 === 0) {
              await new Promise(resolve => setTimeout(resolve, 0));
              if (dead) { dispose(g.scene); return; }
            }
            const c = components.get(o.name)!;
            o.userData.component = c;
            o.userData.structureId = c.structureId;
            (Array.isArray(o.material) ? o.material : [o.material]).forEach(
              (m) => m.dispose(),
            );
            o.material = mobileFemale ? new T.MeshStandardMaterial({
              color: colors[c.system] || "#c4b7a4", roughness: 0.72, side: T.DoubleSide,
            }) : new T.MeshPhysicalMaterial({
              color: colors[c.system] || "#c4b7a4",
              roughness: 0.55,
              clearcoat: 0.12,
              clearcoatRoughness: 0.45,
              side: T.DoubleSide,
            });
            o.position.set(...c.original.position);
            applyPose(o.geometry,c);
            o.userData.newMesh = true;
            if (overview) {
              o.userData.overviewGeometry = o.geometry;
              extraGeometry.add(o.geometry);
              o.userData.span = Math.max(...c.bounds[1].map((v,i) => v-c.bounds[0][i]))*scale;
            }
            o.material.clippingPlanes = latest.current.clip.plane === "none" ? null : clipPlanes;
            o.quaternion.set(...c.original.quaternion);
            o.scale.set(...c.original.scale);

            o.visible = !latest.current.hidden.includes(c.structureId);
            meshes.push(o);
            triangles +=
              (o.geometry.index?.count ||
                o.geometry.attributes.position.count) / 3;
          }
          if (overview) {
            if (chunk.sourceUrls) {
              const byId = new Map(chunkMeshes.map(m => [m.name,m]));
              for (const url of chunk.sourceUrls) {
                const source = p.catalog.chunks.find(c => c.url === url)!;
                overviewMeshes.set(url,source.meshIds.map(id => byId.get(id)!));
              }
            } else overviewMeshes.set(chunk.url,chunkMeshes);
          }
          root.add(g.scene);
          completed.add(chunk.url);
          lastVisual = "";
          dirty = true;
          reportProgress();
        } catch (e) {
          if (dead) return;
          if (chunk.sourceUrls) {
            // Replace the unavailable bundle with independently schedulable source chunks.
            const urls = new Set(chunk.sourceUrls);
            const sources = p.catalog.chunks.filter(source => urls.has(source.url));
            jobs.splice(jobs.indexOf(chunk), 1, ...sources);
            queue.push(...sources);
            wantedVisibility = undefined;
            reportProgress();
            continue;
          }
          failures.push(chunk.system);
          latest.current.onStatus(
            `Failed systems: ${(female ? [...new Set(failures)] : failures).join(", ")}. Loaded systems remain usable. Retry to reload.`,
          );
        }
      }
      activeLoads--;
    }
    function scheduleLoads() {
      const ids = wanted();
      if (queue.some(c => ids.has(c.url))) {
        const slots = (mobileFemale ? 2 : 4) - activeLoads;
        for (let i = 0; i < slots; i++) void load();
      }
      reportProgress();
    }
    scheduleLoads();
    const ray = new T.Raycaster() as T.Raycaster & { firstHitOnly: boolean };
    ray.firstHitOnly = true;
    const pointer = new T.Vector2();
    let down = [0, 0],
      lastPick = 0;
    const pickRay = new T.Ray();
    const inverseMesh = new T.Matrix4();
    const hit = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      pointer.set(
        ((e.clientX - r.left) / r.width) * 2 - 1,
        (-(e.clientY - r.top) / r.height) * 2 + 1,
      );
      ray.setFromCamera(pointer, camera);
      ray.firstHitOnly = latest.current.clip.plane === "none";
      return ray
        .intersectObjects(
          meshes.filter((m) => {
            if (!m.visible) return false;
            const geometry = m.geometry as T.BufferGeometry & { boundsTree?: MeshBVH };
            pickRay.copy(ray.ray).applyMatrix4(inverseMesh.copy(m.matrixWorld).invert());
            if (!geometry.boundingBox || !pickRay.intersectsBox(geometry.boundingBox)) return false;
            // Build the picking index only when the pointer can reach this mesh.
            if (!geometry.boundsTree) {
              geometry.boundsTree = new MeshBVH(geometry);
              m.raycast = acceleratedRaycast;
            }
            return true;
          }),
          false,
        )
        .find(
          (h) =>
            latest.current.clip.plane === "none" ||
            plane.distanceToPoint(h.point) >= 0,
        )?.object as T.Mesh | undefined;
    };
    const move = (e: PointerEvent) => {
      if (e.buttons || e.pointerType === "touch" || performance.now() - lastPick < 40) return;
      lastPick = performance.now();
      const next = hit(e) || null;
      if (next !== hover) {
        hover = next;
        latest.current.onHover(
          hover ? structures.get(hover.userData.structureId)?.name || "" : "",
        );
        host.style.cursor = hover ? "pointer" : "grab";
        lastVisual = "";
        dirty = true;
      }
    };
    const pd = (e: PointerEvent) => {
      down = [e.clientX, e.clientY];
      targetPos = null;
      targetLook = null;
    };
    const up = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) {
        const h = hit(e);
        if (h)
          latest.current.onSelect(
            h.userData.structureId,
            e.shiftKey || e.ctrlKey || e.metaKey,
          );
      }
    };
    const wheel = () => { targetPos=null; targetLook=null; };
    const key = (e: KeyboardEvent) => {
      const sph = new T.Spherical().setFromVector3(
        camera.position.clone().sub(controls.target),
      );
      if (e.key === "ArrowLeft") sph.theta -= 0.12;
      else if (e.key === "ArrowRight") sph.theta += 0.12;
      else if (e.key === "ArrowUp") sph.phi -= 0.12;
      else if (e.key === "ArrowDown") sph.phi += 0.12;
      else if (e.key === "+" || e.key === "=") sph.radius *= 0.85;
      else if (e.key === "-") sph.radius *= 1.15;
      else return;
      e.preventDefault();
      sph.makeSafe();
      targetLook = controls.target.clone();
      targetPos = new T.Vector3().setFromSpherical(sph).add(targetLook);
    };
    const contextLost = (e: Event) => {
      e.preventDefault();
      lost = true;
      latest.current.onStatus(
        "Graphics context lost. Waiting for automatic restoration; Retry is also available.",
      );
    };
    const restored = () => setEpoch((x) => x + 1);
    controls.addEventListener("change", () => {
      dirty = true;
    });
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerdown", pd);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("keydown", key);
    canvas.addEventListener("wheel", wheel, {passive:true, capture:true});
    canvas.addEventListener("webglcontextlost", contextLost);
    canvas.addEventListener("webglcontextrestored", restored);
    const naturalColor:Record<string,string>={Skeleton:"#e6d8b7","Muscular System":"#963e39",Heart:"#8e3539",Arteries:"#a53536",Veins:"#526c90","Cardiovascular System":"#9f454b","Nervous System":"#d6c5a0","Respiratory System":"#c88185","Digestive System":"#ad7462","Urinary System":"#9b554d","Reproductive System":"#c28484","Lymphatic System":"#bca99a","Endocrine System":"#b98770","Integumentary System":"#c3977f","Regional anatomy":"#c3aa96"};
    const temp = new T.Vector3();
    let visualHidden: string[] | undefined, visualSelected: string[] | undefined;
    let hidden = new Set<string>(), selected = new Set<string>();
    let partsMoving = false, layoutReady = false, lastDetailCheck = 0;
    const animate = () => {
      frame = requestAnimationFrame(animate);
      if (lost) return;
      const now = performance.now(), frameMs = now-lastFrame,
        dt = Math.min(0.05, frameMs / 1000);
      lastFrame = now;
      const q = latest.current;
      const visibilityChanged = q.hidden !== visualHidden;
      const selectionChanged = q.selected !== visualSelected;
      if (visibilityChanged) { visualHidden = q.hidden; hidden = new Set(q.hidden); }
      if (selectionChanged) { visualSelected = q.selected; selected = new Set(q.selected); }
      const visual = (hover?.name || "") + String(q.natural);
      const change = visibilityChanged || selectionChanged || visual !== lastVisual;
      if (q.hidden !== layoutVisibility) {
        layoutVisibility = q.hidden;
        layoutReady = false;
        scheduleLoads();
      }
      if (q.mode === "piece" && q.explode > 0 && !layoutReady) {
        layout = pieceLayout(p.catalog,q.hidden,camera.aspect);
        layoutRevision++;
        layoutReady = true;
      }
      lastVisual = visual;
      const explosion = q.mode + ":" + q.explode + ":" + layoutRevision;
      let moving = false;
      if (partsMoving || change || explosion !== lastExplosion) for (const m of meshes) {
        const c = m.userData.component as Component;
        if (change) {
          m.visible = !hidden.has(c.structureId);
          const mat = m.material as T.MeshStandardMaterial;
          mat.color.set(
            selected.has(c.structureId)
              ? "#3a9d91"
              : hover?.userData.structureId === c.structureId
                ? "#88b8ab"
                : (q.natural ? naturalColor[c.system] : colors[c.system]) || "#c4b7a4",
          );
          mat.emissive.set(selected.has(c.structureId) ? "#133b33" : "#000000");
          updateSurface(mat as T.MeshPhysicalMaterial,structures.get(c.structureId),!!q.natural,
            selected.has(c.structureId) || hover?.userData.structureId === c.structureId);
          dirty = true;
        }
        if (!m.visible) continue;
        const transformKey = explosion;
        if (m.userData.transformKey !== transformKey) {
          const offset = displacement(c, q.mode, q.explode, layout);
          m.userData.destination = new T.Vector3(
            c.original.position[0] + offset[0],
            c.original.position[1] + offset[1],
            c.original.position[2] + offset[2],
          );
          m.userData.transformKey = transformKey;
        }
        temp.copy(m.userData.destination);
        if (m.userData.newMesh) {
          // A late chunk enters at its current slider position, even during a drag.
          m.position.copy(temp);
          m.userData.newMesh = false;
        }
        if (m.position.distanceToSquared(temp) > 0.000001) {
          m.position.lerp(temp, 1 - Math.exp(-12 * dt));
          moving = true;
        } else m.position.copy(temp);
      }
      partsMoving = moving;
      if (explosion !== lastExplosion || visibilityChanged) {
        lastExplosion = explosion;
        fit(boxFor(), q.mode === "piece" ? new T.Vector3(0,0,1) : undefined);
      }
      const selection = q.selected.join("|") + ":" + q.active;
      if (selection !== lastSelection) {
        lastSelection = selection;
        fit(boxFor(selected));
      }
      if (q.view.seq !== lastView) {
        lastView = q.view.seq;
        const n = q.view.name;
        if (n === "orbit") {
          targetPos = null;
          targetLook = null;
        } else if (n === "in" || n === "out") {
          targetLook = controls.target.clone();
          targetPos = camera.position
            .clone()
            .sub(controls.target)
            .multiplyScalar(n === "in" ? 0.8 : 1.25)
            .add(controls.target);
        } else if (n === "focus") fit(boxFor(selected));
        else
          fit(
            boxFor(),
            new T.Vector3(...(orientations[n] || orientations.front)),
          );
      }
      const ck = JSON.stringify(q.clip);
      if (ck !== lastClip) {
        lastClip = ck;
        const axis =
            q.clip.plane === "sagittal"
              ? 0
              : q.clip.plane === "coronal"
                ? 2
                : 1,
          normal = new T.Vector3();
        normal.setComponent(axis, q.clip.flip ? -1 : 1);
        plane.set(
          normal,
          (((-q.clip.offset / 100) * size.getComponent(axis) * scale) / 2) *
            (q.clip.flip ? -1 : 1),
        );
        for (const m of meshes) {
          const mat = m.material as T.MeshStandardMaterial;
          const nextPlanes = q.clip.plane === "none" ? null : clipPlanes;
          if (mat.clippingPlanes !== nextPlanes) {
            mat.clippingPlanes = nextPlanes;
            mat.needsUpdate = true;
          }
        }
        dirty = true;
      }
      if (targetPos && targetLook) {
        camera.position.lerp(targetPos, 1 - Math.exp(-14 * dt));
        controls.target.lerp(targetLook, 1 - Math.exp(-14 * dt));
        moving = true;
        if (
          camera.position.distanceTo(targetPos) < 0.001 &&
          controls.target.distanceTo(targetLook) < 0.001
        ) {
          camera.position.copy(targetPos);
          controls.target.copy(targetLook);
          targetPos = null;
          targetLook = null;
        }
      }
      controls.update();
      if (now-lastDetailCheck > 350) {
        lastDetailCheck = now;
        updateDetail();
      }
      const drawing = dirty || moving;
      if (female && drawing && previousDraw && frameMs > 0 && frameMs < 250) {
        frameSum += frameMs;
        if (++frameSamples >= 24) {
          const average = frameSum/frameSamples;
          const next = average > 30 ? Math.max(Math.min(0.75,maxPixelRatio),pixelRatio-0.25)
            : average < 19 ? Math.min(maxPixelRatio,pixelRatio+0.125) : pixelRatio;
          if (next !== pixelRatio) { pixelRatio=next; renderer.setPixelRatio(next); }
          frameSum=0; frameSamples=0;
        }
      }
      previousDraw = drawing;
      if (drawing) {
        renderer.render(scene, camera);
        frames++;
        dirty = false;
      }
      if (now - lastStats > 1500) {
        const heap = (
          performance as Performance & { memory?: { usedJSHeapSize: number } }
        ).memory?.usedJSHeapSize;
        latest.current.onStats({
          meshes: meshes.length,
          triangles: Math.round(triangles),
          drawCalls: renderer.info.render.calls,
          geometries: renderer.info.memory.geometries,
          fps: Math.round((frames * 1000) / (now - lastStats)),
          heapMB: heap ? Math.round(heap / 1048576) : null,
        });
        frames = 0;
        lastStats = now;
      }
    };
    animate();
    return () => {
      dead = true;
      abort.abort();
      cancelAnimationFrame(frame);
      ro.disconnect();
      controls.dispose();
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerdown", pd);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("keydown", key);
      canvas.removeEventListener("wheel", wheel, true);
      canvas.removeEventListener("webglcontextlost", contextLost);
      canvas.removeEventListener("webglcontextrestored", restored);
      for (const m of meshes) extraGeometry.delete(m.geometry);
      for (const geometry of extraGeometry) geometry.dispose();
      dispose(scene);
      environment.dispose();
      renderer.dispose();
      canvas.remove();
    };
  }, [p.catalog, p.retry, epoch]);
  return <div className="canvas" ref={el} />;
}
