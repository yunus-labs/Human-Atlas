import type { Catalog, Component, ExplodeMode, Vec3 } from "./types.ts";
export interface ExplorerState {
  selected: string[];
  active: string | null;
  hidden: string[];
  restoreHidden: string[] | null;
}
export type Action =
  | { type: "select"; id: string; add?: boolean; system?: boolean }
  | { type: "clear" }
  | { type: "toggle" | "hide" | "reveal" | "isolate"; ids: string[] }
  | { type: "restore" | "reset" };
export function initialState(c: Catalog): ExplorerState {
  return {
    selected: [],
    active: null,
    hidden: c.structures
      .filter(p => p.study ? p.study !== "Whole-body skeleton" : p.system !== "Skeleton" && !p.secondarySystems?.includes("Skeleton"))
      .map((p) => p.id),
    restoreHidden: null,
  };
}
export function members(c: Catalog, system: string) {
  return c.structures.filter((p) =>
    system === "Cardiovascular System"
      ? ["Heart", "Arteries", "Veins", "Cardiovascular System"].includes(p.system)
      : p.system === system || p.secondarySystems?.includes(system),
  );
}
export function reduce(c: Catalog, s: ExplorerState, a: Action): ExplorerState {
  const known = new Set(c.structures.map((p) => p.id));
  const hidden = new Set(s.hidden);
  switch (a.type) {
    case "reset":
      return initialState(c);
    case "clear":
      return { ...s, selected: [], active: null };
    case "select": {
      const p = c.structures.find((p) => p.id === a.id);
      if (!p) return s;
      const selected = a.add
        ? s.selected.includes(a.id)
          ? s.selected.filter((id) => id !== a.id)
          : [...s.selected, a.id]
        : [a.id];
      (a.system ? members(c, p.system) : [p]).forEach((p) =>
        hidden.delete(p.id),
      );
      return {
        ...s,
        selected,
        active: selected.includes(a.id) ? a.id : selected.at(-1) || null,
        hidden: [...hidden],
      };
    }
    case "toggle": {
      const ids = a.ids.filter((id) => known.has(id)),
        show = ids.some((id) => hidden.has(id));
      ids.forEach((id) => (show ? hidden.delete(id) : hidden.add(id)));
      return { ...s, hidden: [...hidden] };
    }
    case "hide":
      a.ids.filter((id) => known.has(id)).forEach((id) => hidden.add(id));
      return { ...s, hidden: [...hidden] };
    case "reveal":
      a.ids.forEach((id) => hidden.delete(id));
      return { ...s, hidden: [...hidden] };
    case "isolate": {
      const ids = a.ids.filter((id) => known.has(id));
      return ids.length
        ? {
            ...s,
            restoreHidden: s.restoreHidden ?? [...s.hidden],
            hidden: c.structures
              .filter((p) => !ids.includes(p.id))
              .map((p) => p.id),
          }
        : s;
    }
    case "restore":
      return s.restoreHidden
        ? { ...s, hidden: s.restoreHidden, restoreHidden: null }
        : s;
  }
}
export function selectedPieces(c: Catalog, ids: string[]) {
  const set = new Set(ids);
  return c.components.filter((m) => set.has(m.structureId)).map((m) => m.id);
}
export interface Filters {
  text: string;
  system: string;
  side: string;
  category: string;
}
const aliases: Record<string, string[]> = {
  skull: [
    "cran",
    "frontal bone",
    "parietal",
    "occipital",
    "temporal bone",
    "sphenoid",
    "ethmoid",
  ],
  brain: ["cerebr", "medulla", "pons", "midbrain"],
  lungs: ["lung"],
  muscles: ["muscle"],
  nerves: ["nerve"],
  arteries: ["arter"],
  veins: ["vein"],
};
export function search(c: Catalog, f: Filters) {
  const tokens = f.text.toLowerCase().trim().split(/\s+/).filter(Boolean),
    allowed = new Set(members(c, f.system).map((p) => p.id));
  return c.structures
    .filter((p) => {
      if (
        (f.system && !allowed.has(p.id)) ||
        (f.side && p.laterality !== f.side) ||
        (f.category && p.category !== f.category)
      )
        return false;
      const hay = [
        p.name,
        p.id,
        p.study || "",
        p.ontologyId || "",
        ...p.meshIds,
        p.latin || "",
        p.fmaId || "",
        p.system,
        p.category,
        ...p.synonyms,
      ]
        .join(" ")
        .toLowerCase();
      return tokens.every(
        (t) =>
          hay.includes(t) || (aliases[t] || []).some((a) => hay.includes(a)),
      );
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}
function orderedPieces(catalog: Catalog, hidden: readonly string[]) {
  const excluded = new Set(hidden);
  const structures = new Map(catalog.structures.map(s => [s.id, s]));
  const compare = new Intl.Collator("en", { numeric: true, sensitivity: "base" }).compare;
  const name = (c: Component) => (structures.get(c.structureId)?.name || c.id)
    .replace(/\b(left|right)\b/gi, "").replace(/\s+/g, " ").trim();
  return catalog.components.filter(c => !excluded.has(c.structureId)).sort((a, b) =>
    compare(a.system, b.system) || compare(name(a), name(b)) ||
    compare(structures.get(a.structureId)?.laterality || "", structures.get(b.structureId)?.laterality || "") ||
    compare(a.structureId, b.structureId) || compare(a.id, b.id));
}

/** Find compact shelves without changing the dimensions of any part. */
export function pieceLayout(catalog: Catalog, hidden: readonly string[] = [], viewportAspect = 1.6): Map<string, Vec3> {
  const gap = 12;
  const aspect = Math.max(0.25, Math.min(5, viewportAspect));
  const items = orderedPieces(catalog, hidden).map(c => ({
    c, w: c.bounds[1][0] - c.bounds[0][0], h: c.bounds[1][1] - c.bounds[0][1],
  }));
  const totalWidth = items.reduce((sum, item) => sum + item.w + gap, 0);
  function pack(count: number) {
    const rows: { items: typeof items; width: number; height: number }[] = [];
    let index = 0;
    let remainingWidth = totalWidth;
    for (let r = 0; r < count && index < items.length; r++) {
      const row = { items: [] as typeof items, width: 0, height: 0 };
      const target = remainingWidth / (count - r);
      while (index < items.length) {
        const item = items[index];
        const width = row.width + gap + item.w;
        if (row.items.length && r < count - 1 &&
          (items.length - index <= count - r - 1 ||
            Math.abs(row.width - target) <= Math.abs(width - target))) break;
        row.width = row.items.length ? width : item.w;
        row.height = Math.max(row.height, item.h);
        row.items.push(item);
        remainingWidth -= item.w + gap;
        index++;
      }
      rows.push(row);
    }
    const height = rows.reduce((sum, row) => sum + row.height + gap, 0) - gap;
    const width = Math.max(0, ...rows.map(row => row.width));
    return { rows, height, score: Math.max(width / aspect, height) };
  }
  let best = pack(1);
  for (let count = 2; count <= Math.min(72, items.length); count++) {
    const candidate = pack(count);
    if (candidate.score < best.score) best = candidate;
  }
  const { rows, height } = best;
  const mid=catalog.bounds[0].map((v,k)=>(v+catalog.bounds[1][k])/2);
  const result=new Map<string,Vec3>();let y=height/2;
  for(const r of rows){
    let x=-r.width/2;
    for(const {c,w} of r.items){
      result.set(c.id,[x+w/2+mid[0]-(c.bounds[0][0]+c.bounds[1][0])/2,
        y-r.height/2+mid[1]-(c.bounds[0][1]+c.bounds[1][1])/2,
        mid[2]-(c.bounds[0][2]+c.bounds[1][2])/2]);
      x+=w+gap;
    }
    y-=r.height+gap;
  }
  return result;
}
export function displacement(
  c: Component,
  mode: ExplodeMode,
  percent: number,
  layout?: Map<string, Vec3>,
): Vec3 {
  return (mode === "piece" && layout ? (layout.get(c.id) || [0,0,0]) : c.explode[mode]).map(
    (v) => (v * Math.max(0, Math.min(100, percent))) / 100,
  ) as Vec3;
}
export const orientations: Record<string, Vec3> = {
  front: [0, 0, 1],
  back: [0, 0, -1],
  left: [1, 0, 0],
  right: [-1, 0, 0],
  top: [0, 1, 0.001],
  bottom: [0, -1, 0.001],
};
export function fitDistance(size: Vec3, aspect: number, fov = 35) {
  const tan = Math.tan((fov * Math.PI) / 360);
  return (
    Math.max(
      size[1] / (2 * tan),
      size[0] / (2 * tan * Math.max(aspect, 0.1)),
      size[2],
    ) *
      1.3 +
    0.15
  );
}
export function validateCatalog(c: Catalog) {
  const errors: string[] = [],
    ids = new Set<string>(),
    meshes = new Set<string>(),
    nodes = new Map(c.hierarchy.map((n) => [n.id, n]));
  for (const p of c.structures) {
    if (ids.has(p.id)) errors.push("Duplicate structure " + p.id);
    ids.add(p.id);
    if (p.identified && !/^FMA[0-9]+$/.test(p.fmaId || "") && !/^(FMA|UBERON):[0-9]+$/.test(p.ontologyId || ""))
      errors.push("Invalid FMA identity " + p.id);
    if (p.sources.some((s) => !/^https:\/\//.test(s.url)))
      errors.push("Invalid source reference " + p.id);
    if (!nodes.has(p.parentId)) errors.push("Missing parent " + p.id);
    if (!p.meshIds.length) errors.push("Missing meshes " + p.id);
    if (p.metadataVerified && !p.sources.length)
      errors.push("Missing verified source " + p.id);
    const side = p.name.toLowerCase().match(/\b(left|right)\b/)?.[1];
    if (side && side !== p.laterality)
      errors.push("Laterality mismatch " + p.id);
  }
  for (const p of c.structures)
    for (const id of p.relatedIds)
      if (!ids.has(id) || id === p.id) errors.push("Invalid relation " + p.id);
  for (const m of c.components) {
    if (meshes.has(m.id)) errors.push("Duplicate mesh " + m.id);
    meshes.add(m.id);
    if (
      Object.values(m.original)
        .flat()
        .some((v) => !Number.isFinite(v))
    )
      errors.push("Invalid original transform " + m.id);
    const p = c.structures.find((p) => p.id === m.structureId);
    if (!p || !p.meshIds.includes(m.id))
      errors.push("Orphan component " + m.id);
    if (p && p.system !== m.system) errors.push("System mismatch " + m.id);
    for (const v of Object.values(m.explode))
      if (v.length !== 3 || !v.every(Number.isFinite))
        errors.push("Invalid vector " + m.id);
  }
  for (const p of c.structures)
    for (const id of p.meshIds)
      if (
        !meshes.has(id) ||
        c.components.find((m) => m.id === id)?.structureId !== p.id
      )
        errors.push("Mapping mismatch " + id);
  for (const n of c.hierarchy) {
    const visited = new Set<string>();
    let next: typeof n | undefined = n;
    while (next) {
      if (visited.has(next.id)) {
        errors.push("Hierarchy cycle " + n.id);
        break;
      }
      visited.add(next.id);
      if (next.parentId && !nodes.has(next.parentId))
        errors.push("Orphan hierarchy " + n.id);
      next = next.parentId ? nodes.get(next.parentId) : undefined;
    }
  }
  const chunkIds = c.chunks.flatMap((x) => x.meshIds);
  if (
    chunkIds.length !== meshes.size ||
    new Set(chunkIds).size !== meshes.size ||
    chunkIds.some((id) => !meshes.has(id))
  )
    errors.push("Chunk coverage mismatch");
  if (
    c.counts.identifiedConcepts !==
      c.structures.filter((p) => p.identified).length ||
    c.counts.meshComponents !== c.components.length ||
    c.counts.catalogEntries !== c.structures.length ||
    c.counts.verifiedMetadata !==
      c.structures.filter((p) => p.metadataVerified).length
  )
    errors.push("Count mismatch");
  return errors;
}
export function layoutMode(width: number) {
  return width <= 760 ? "mobile" : width <= 1100 ? "tablet" : "desktop";
}
export async function fetchAsset(url: string, signal?: AbortSignal, timeoutMs = 30_000) {
  const deadline = AbortSignal.timeout(timeoutMs);
  const r = await fetch(url.startsWith("/models/") ? "." + url : url, { signal: signal ? AbortSignal.any([signal, deadline]) : deadline });
  if (!r.ok) throw Error(`Asset request failed: ${r.status}`);
  return r.arrayBuffer();
}

/** Runtime chunks needed for currently visible structures; IDs resolve via registry. */
// An opaque surface occludes internal studies in the assembled exterior view.
export function renderHidden(catalog: Catalog, hidden: string[], assembled: boolean, sectioned: boolean) {
  if (catalog.sex !== "female" || !assembled || sectioned) return hidden;
  const skin = catalog.structures.find(part => part.synonyms.includes("VH_F_skin"));
  if (!skin || hidden.includes(skin.id)) return hidden;
  return catalog.structures.filter(part => part.id !== skin.id).map(part => part.id);
}

export function visibleChunks(catalog: Catalog, hiddenIds: string[]) {
  const hidden = new Set(hiddenIds);
  const ids = new Set(catalog.components.filter(c => !hidden.has(c.structureId)).map(c => c.id));
  return catalog.chunks.filter(c => c.meshIds.some(id => ids.has(id)));
}

/** Conservative source audit: matched labels are candidates, not a physical census. */
export function coverageAudit(catalog: Catalog) {
  const labels = new Map<string, Set<string>>();
  for (const part of catalog.structures) {
    const key = [part.name.trim().toLowerCase(), part.laterality, part.category].join("|");
    if (!labels.has(key)) labels.set(key, new Set());
    labels.get(key)!.add(part.study || catalog.reference || "source");
  }
  return {
    meshes: catalog.components.length,
    entries: catalog.structures.length,
    distinctOntologyIds: new Set(catalog.structures.map(p => p.ontologyId || p.fmaId).filter(Boolean)).size,
    crossStudyLabelGroups: [...labels.values()].filter(studies => studies.size > 1).length,
    muscles: catalog.structures.filter(p => p.category === "Muscle").length,
  };
}
