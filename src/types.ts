export interface Part {
  id: string;
  name: string;
  system: string;
  latin?: string;
  description?: string;
  location?: string;
  function?: string;
  related?: string[];
}
export const systems = [
  "Skeleton",
  "Muscular System",
  "Cardiovascular System",
  "Heart",
  "Sensory Organs",
  "Arteries",
  "Veins",
  "Nervous System",
  "Respiratory System",
  "Digestive System",
  "Urinary System",
  "Reproductive System",
  "Lymphatic System",
  "Endocrine System",
  "Integumentary System",
];
export const colors: Record<string, string> = {
  Skeleton: "#d8c8ad",
  "Muscular System": "#ab5c53",
  "Cardiovascular System": "#b84949",
  Heart: "#a43d42",
  "Sensory Organs": "#9d8a6c",
  Arteries: "#c3534e",
  Veins: "#62839e",
  "Nervous System": "#c7a057",
  "Respiratory System": "#bd8e91",
  "Digestive System": "#ad7e64",
  "Urinary System": "#936b65",
  "Reproductive System": "#b6958c",
  "Lymphatic System": "#83a18a",
  "Endocrine System": "#cbad78",
  "Integumentary System": "#c9ab94",
};
export type Vec3 = [number, number, number];
export type ExplodeMode = "piece" | "structure" | "system" | "hierarchy";
export interface Structure {
  study?: string;
  id: string;
  name: string;
  fmaId: string | null;
  ontologyId?: string | null;
  identified: boolean;
  system: string;
  secondarySystems?: string[];
  subsystem: string;
  group: string;
  parentId: string;
  category: string;
  laterality: string;
  latin: string | null;
  region: string | null;
  meshIds: string[];
  relatedIds: string[];
  synonyms: string[];
  sources: { title: string; url: string }[];
  metadataVerified: boolean;
  bounds: [Vec3, Vec3];
  center: Vec3;
  metadata: {
    description: string | null;
    location: string | null;
    function: string | null;
    origin: string | null;
    insertion: string | null;
    notes: string[];
  };
}
export interface Component {
  displayMatrix?: number[];
  id: string;
  structureId: string;
  system: string;
  center: Vec3;
  bounds: [Vec3, Vec3];
  original: {
    position: Vec3;
    quaternion: [number, number, number, number];
    scale: Vec3;
  };
  explode: Record<ExplodeMode, Vec3>;
}
export interface Catalog {
  sex?: "male" | "female";
  reference?: string;
  version: number;
  structures: Structure[];
  components: Component[];
  hierarchy: {
    id: string;
    name: string;
    level: string;
    parentId: string | null;
    provenance: string;
  }[];
  chunks: {
    id: string;
    system: string;
    url: string;
    meshIds: string[];
    bytes: number;
    sha256: string;
  }[];
  overviewBundles?: { id: string; system: string; url: string; meshIds: string[]; sourceUrls: string[]; bytes: number; sha256: string }[];
  bounds: [Vec3, Vec3];
  counts: {
    catalogEntries: number;
    identifiedConcepts: number;
    unclassifiedEntries: number;
    meshComponents: number;
    verifiedMetadata: number;
  };
  audit: Record<string, unknown>;
}
export type SectionPlane = "none" | "sagittal" | "coronal" | "transverse";
