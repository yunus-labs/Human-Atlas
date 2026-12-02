import { useEffect, useState, useMemo, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import {
  Search,
  Layers,
  Eye,
  EyeOff,
  RotateCcw,
  Maximize,
  Plus,
  Minus,
  Activity,
  Focus,
  X,
  BookOpen,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import {
  systems,
  colors,
  type Catalog,
  type ExplodeMode,
  type SectionPlane,
} from "./types";
import {
  initialState,
  reduce,
  members,
  selectedPieces,
  search,
  validateCatalog,
  coverageAudit,
  type ExplorerState,
  type Filters,
  type Action,
} from "./core";
import InfoPanel from "./InfoPanel";
import { useDialog } from "./useDialog";
import type { ViewerStats } from "./Viewer";
import "./style.css";
const Viewer = lazy(() => import("./Viewer"));
const Learning = lazy(() => import("./Learning"));
const blank: ExplorerState = {
  selected: [],
  active: null,
  hidden: [],
  restoreHidden: null,
};
const emptyFilters: Filters = { text: "", system: "", side: "", category: "" };
export function App() {
  const [catalog, setCatalog] = useState<Catalog | null>(null),
    [body, setBody] = useState<"male"|"female">("male"),
    [natural, setNatural] = useState(true),
    [state, setState] = useState(blank),
    [expanded, setExpanded] = useState(""),
    [filters, setFilters] = useState(emptyFilters),
    [searchOpen, setSearchOpen] = useState(false),
    [explode, setExplode] = useState(0),
    [mode, setMode] = useState<ExplodeMode>("piece"),
    [view, setView] = useState({ name: "front", seq: 0 }),
    [clip, setClip] = useState<{
      plane: SectionPlane;
      offset: number;
      flip: boolean;
    }>({ plane: "none", offset: 0, flip: false }),
    [hover, setHover] = useState(""),
    [status, setStatus] = useState(""),
    [error, setError] = useState(""),
    [stats, setStats] = useState<ViewerStats>({
      meshes: 0,
      triangles: 0,
      drawCalls: 0,
      geometries: 0,
      fps: 0,
      heapMB: null,
    }),
    [progress, setProgress] = useState([0, 14]),
    [retry, setRetry] = useState(0),
    [mobile, setMobile] = useState(false),
    [sidebar, setSidebar] = useState(true),
    [details, setDetails] = useState(true),
    [focusMode, setFocusMode] = useState(false),
    [multi, setMulti] = useState(false),
    [learn, setLearn] = useState(false),
    [credits, setCredits] = useState(false),
    [options, setOptions] = useState(false),
    [diagnostics, setDiagnostics] = useState(false);
  useEffect(() => {
    const escape=(e:KeyboardEvent)=>{if(e.key === "Escape") {setFocusMode(false);setMobile(false);setOptions(false);}};
    window.addEventListener("keydown",escape);
    return ()=>window.removeEventListener("keydown",escape);
  },[]);
  useDialog(".credits-dialog", () => setCredits(false), credits);
  useEffect(() => {
    const ac = new AbortController();
    fetch(body === "male" ? "./models/catalog.json" : "./models/female-atlas.json", { signal: ac.signal })
      .then((r) => {
        if (!r.ok) throw Error("Catalog request failed");
        return r.json();
      })
      .then((c: Catalog) => {
        if(ac.signal.aborted) return;
        const errors = validateCatalog(c);
        if (errors.length) throw Error(errors[0]);
        setCatalog((previous) => previous || c);
        if (!catalog) setState(initialState(c));
        setError("");
      })
      .catch((e) => {
        if (!ac.signal.aborted)
          setError("Catalog could not be validated. " + e.message);
      });
    return () => ac.abort();
  }, [retry, body]);
  const dispatch = (a: Action) => {
    if (catalog) setState((s) => reduce(catalog, s, a));
  };
  const camera = (name: string) => setView((v) => ({ name, seq: v.seq + 1 }));
  const choose = (id: string, add = false, fromSearch = false) => {
    const skin = catalog?.sex === "female" && explode === 0 && clip.plane === "none"
      ? catalog.structures.find(part => part.synonyms.includes("VH_F_skin")) : undefined;
    dispatch({ type: "select", id, add: add || multi, system: fromSearch });
    if (skin && skin.id !== id) dispatch({ type: "hide", ids: [skin.id] });
    setSearchOpen(false);
    setDetails(true);
    setMobile(false);
    camera("focus");
  };
  const reset = () => {
    dispatch({ type: "reset" });
    setExplode(0);
    setClip({ plane: "none", offset: 0, flip: false });
    camera("front");
  };
  const results = useMemo(
    () => (catalog ? search(catalog, filters) : []),
    [catalog, filters],
  );
  const systemMembers = useMemo(() => {
    if (!catalog) return new Map<string, Catalog["structures"]>();
    const names = new Set([...systems,...catalog.structures.map(part => part.system)]);
    return new Map([...names].map(name => [name,members(catalog,name)] as const).filter(([,items]) => items.length));
  },[catalog]);
  const availableSystems = [...systemMembers.keys()];
  const hiddenIds = useMemo(() => new Set(state.hidden),[state.hidden]);
  const part = catalog?.structures.find((p) => p.id === state.active);
  const pieces = catalog ? selectedPieces(catalog, state.selected) : [];
  const onProgress = (loaded: number, total: number) =>
    setProgress(old => old[0] === loaded && old[1] === total ? old : [loaded,total]);
  const filter = (k: keyof Filters, v: string) =>
    setFilters((f) => ({ ...f, [k]: v }));
  return (
    <div className="app">
      <header inert={learn || credits}>
        <a className="brand" href="./">
          <span className="logo">
            <Activity />
          </span>
          <span>
            HUMAN<span className="light">ATLAS</span>
            <small>ANATOMY, IN PERSPECTIVE</small>
          </span>
        </a>
        <div className="search">
          <Search size={17} />
          <input
            aria-label="Search anatomy"
            placeholder="Search anatomy, names or FMA IDs…"
            value={filters.text}
            onFocus={() => setSearchOpen(true)}
            onChange={(e) => {
              filter("text", e.target.value);
              setSearchOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") setSearchOpen(false);
              if (e.key === "Enter" && results[0])
                choose(results[0].id, false, true);
            }}
          />
          <button
            aria-label="Clear search"
            onClick={() => {
              setFilters(emptyFilters);
              setSearchOpen(false);
            }}
          >
            <X size={14} />
          </button>
          {searchOpen && (
            <div className="results">
              <div className="searchfilters">
                <select
                  aria-label="Filter system"
                  value={filters.system}
                  onChange={(e) => filter("system", e.target.value)}
                >
                  <option value="">All systems</option>
                  {availableSystems.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
                <select
                  aria-label="Filter laterality"
                  value={filters.side}
                  onChange={(e) => filter("side", e.target.value)}
                >
                  <option value="">Either side</option>
                  <option value="left">Left</option>
                  <option value="right">Right</option>
                  <option value="unspecified">Unspecified</option>
                </select>
                <select
                  aria-label="Filter category"
                  value={filters.category}
                  onChange={(e) => filter("category", e.target.value)}
                >
                  <option value="">All categories</option>
                  {[...new Set(catalog?.structures.map((p) => p.category))].map(
                    (s) => (
                      <option key={s}>{s}</option>
                    ),
                  )}
                </select>
              </div>
              <p className="result-count" role="status">
                {results.length} matching entries
                {results.length > 60 ? " · first 60 shown" : ""}
              </p>
              {results.slice(0, 60).map((p) => (
                <button key={p.id} onClick={() => choose(p.id, false, true)}>
                  {p.name}
                  <small>
                    {p.study && p.study + " · "}{p.system} · {p.meshIds.length} pieces · {p.id}
                  </small>
                </button>
              ))}
              {!results.length && (
                <p>No matching entries. Try fewer filters or another name.</p>
              )}
            </div>
          )}
        </div>
        <select className="body-switch" aria-label="Body reference" value={body} onChange={e=>{
          setBody(e.target.value as "male"|"female");setCatalog(null);setState(blank);setExplode(0);setFilters(emptyFilters);setSearchOpen(false);setHover("");setStatus("");setError("");setLearn(false);setProgress([0,1]);setStats(s=>({...s,meshes:0}));camera("front");
        }}><option value="male">Male</option><option value="female">Female</option></select>
        <button className="learn" aria-label="Learning mode" title="Learning mode" disabled={!catalog?.counts.verifiedMetadata} onClick={() => setLearn(true)}>
          <BookOpen size={16} />
          <span>Learning mode</span>
        </button>
        <button
          className="mobilebtn"
          aria-label="Body systems"
          aria-expanded={mobile}
          onClick={() => setMobile(!mobile)}
        >
          <Layers />
        </button>
      </header>
      <main className={`workspace ${sidebar && !focusMode ? "with-systems" : ""} ${part && details && !focusMode ? "with-info" : ""} ${focusMode ? "focus-mode" : ""}`} inert={learn || credits}>
        {catalog && (
          <Suspense fallback={<div className="loading">Starting viewer…</div>}>
            <Viewer
              catalog={catalog}
              natural={natural}
              hidden={state.hidden}
              selected={state.selected}
              active={state.active}
              explode={explode}
              mode={mode}
              view={view}
              clip={clip}
              retry={retry}
              onSelect={choose}
              onHover={setHover}
              onStatus={setStatus}
              onProgress={onProgress}
              onStats={setStats}
            />
          </Suspense>
        )}
        <aside
          className={"systems panel " + (mobile ? "open" : "")}
          aria-label="Anatomy hierarchy"
        >
          <div className="heading">
            <span>
              <Layers size={15} />
              Body systems
            </span>
            <small>System → group → structure</small>
          </div>
          <button
            className="all"
            title={body === "female" ? "Show all available internal systems with outer skin hidden" : "Toggle all internal systems. Skin has its own toggle below."}
            disabled={body !== "male" && !catalog}
            onClick={() => {
              if (!catalog) return;
              const skin = members(catalog, "Integumentary System").map(part => part.id);
              const skinIds = new Set(skin);
              const internal = catalog.structures.filter(part => !skinIds.has(part.id)).map(part => part.id);
              if (catalog.sex === "female") {
                setExplode(0);
                setClip({plane:"none",offset:0,flip:false});
                dispatch({ type: "reveal", ids: catalog.structures.map(part => part.id) });
                const outerSkin = catalog.structures.find(part => part.synonyms.includes("VH_F_skin"));
                if (outerSkin) dispatch({ type: "hide", ids: [outerSkin.id] });
                camera("fit");
                return;
              }
              if (internal.some(id => hiddenIds.has(id))) {
                dispatch({ type: "hide", ids: skin });
              }
              dispatch({ type: "toggle", ids: internal });
            }}
          >
            <Layers size={16} />
            <b>All systems</b>
            <small>Skin separate</small>
            <Eye size={15} />
          </button>
          {catalog?.sex === "female" && (() => {
            const skin = catalog.structures.find(part => part.synonyms.includes("VH_F_skin"));
            if (!skin) return null;
            const visible = !hiddenIds.has(skin.id);
            return <button className="all" aria-pressed={visible}
              onClick={() => dispatch({ type: "toggle", ids: [skin.id] })}>
              {visible ? <Eye size={15} /> : <EyeOff size={15} />}
              Body surface
            </button>;
          })()}
          <div className="scroll">
            {availableSystems.map((s) => {
              const items = systemMembers.get(s)!;
              return (
                <section key={s} className={expanded === s ? "expanded" : ""}>
                  <div className="row">
                    <button
                      className="systemname"
                      aria-expanded={expanded === s}
                      onClick={() => setExpanded(expanded === s ? "" : s)}
                    >
                      <i style={{ background: colors[s] }} />
                      {s}
                      <small>{items.length}</small>
                      {expanded === s ? (
                        <ChevronDown size={12} />
                      ) : (
                        <ChevronRight size={12} />
                      )}
                    </button>
                    <button
                      aria-label={`Toggle ${s}`}
                      aria-pressed={items.some(
                        (p) => !hiddenIds.has(p.id),
                      )}
                      disabled={!items.length}
                      onClick={() =>
                        dispatch({
                          type: "toggle",
                          ids: items.map((p) => p.id),
                        })
                      }
                    >
                      {items.some((p) => !hiddenIds.has(p.id)) ? (
                        <Eye size={14} />
                      ) : (
                        <EyeOff size={14} />
                      )}
                    </button>
                  </div>
                  {expanded === s && (
                    <div className="partlist advanced-list">
                      {[...new Set(items.map((p) => p.subsystem))].map(
                        (sub) => (
                          <details key={sub} open>
                            <summary>{sub}</summary>
                            {[
                              ...new Set(
                                items
                                  .filter((p) => p.subsystem === sub)
                                  .map((p) => p.group),
                              ),
                            ].map((group) => (
                              <details key={group}>
                                <summary>
                                  {group} (
                                  {
                                    items.filter(
                                      (p) =>
                                        p.subsystem === sub &&
                                        p.group === group,
                                    ).length
                                  }
                                  )
                                </summary>
                                {items
                                  .filter(
                                    (p) =>
                                      p.subsystem === sub && p.group === group,
                                  )
                                  .map((p) => (
                                    <div className="structure-row" key={p.id}>
                                      <button
                                        aria-pressed={state.selected.includes(
                                          p.id,
                                        )}
                                        className={
                                          state.selected.includes(p.id)
                                            ? "active"
                                            : ""
                                        }
                                        onClick={(e) =>
                                          choose(
                                            p.id,
                                            e.shiftKey ||
                                              e.ctrlKey ||
                                              e.metaKey,
                                          )
                                        }
                                      >
                                        {p.name}
                                        <small>{p.meshIds.length}p</small>
                                      </button>
                                      <button
                                        aria-label={`Toggle visibility: ${p.name}`}
                                        onClick={() =>
                                          dispatch({
                                            type: "toggle",
                                            ids: [p.id],
                                          })
                                        }
                                      >
                                        {hiddenIds.has(p.id) ? (
                                          <EyeOff size={12} />
                                        ) : (
                                          <Eye size={12} />
                                        )}
                                      </button>
                                    </div>
                                  ))}
                              </details>
                            ))}
                          </details>
                        ),
                      )}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
          <div className="system-footer">
            {catalog ? catalog.structures.length - state.hidden.length : 0}{" "}
            entries visible
            <button
              aria-label="Reset scene"
              title="Reset scene"
              onClick={reset}
            >
              <RotateCcw size={14} />
            </button>
          </div>
        </aside>
        <div className="workspacebar">
          <button className="systems-toggle" aria-expanded={sidebar} onClick={()=>setSidebar(!sidebar)}>Systems</button>
          <button aria-pressed={focusMode} onClick={()=>{setFocusMode(!focusMode);setOptions(false);setMobile(false);}}>{focusMode ? "Exit focus" : "Focus mode"}</button>
          {part && <button aria-expanded={details} onClick={()=>{setDetails(!details);setFocusMode(false);}}>Details</button>}
        <div className="selectionbar panel">
          <button
            aria-pressed={multi}
            className={multi ? "active" : ""}
            onClick={() => setMulti(!multi)}
          >
            Multi-select
          </button>
          <span aria-live="polite">
            {state.selected.length} entries · {pieces.length} pieces selected
          </span>
          <button
            disabled={!pieces.length}
            onClick={() => dispatch({ type: "isolate", ids: state.selected })}
          >
            Isolate
          </button>
          <button
            disabled={!pieces.length}
            onClick={() => dispatch({ type: "reveal", ids: state.selected })}
          >
            Reveal
          </button>
          <button
            disabled={!state.restoreHidden}
            onClick={() => dispatch({ type: "restore" })}
          >
            Restore
          </button>
          <button
            aria-label="Clear all selections"
            onClick={() => dispatch({ type: "clear" })}
          >
            <X size={14} />
          </button>
        </div>
        <div className="topright">
          <button onClick={() => setOptions(!options)} aria-expanded={options}>
            View settings
          </button>
          <button
            aria-label="Fullscreen"
            onClick={() =>
              document.fullscreenElement
                ? document.exitFullscreen()
                : document.documentElement
                    .requestFullscreen()
                    .catch(() =>
                      setStatus("Fullscreen unavailable in this browser."),
                    )
            }
          >
            <Maximize size={17} />
          </button>
        </div>
        </div>
        {options && (
          <div className="view-options panel">
            <label><input type="checkbox" checked={natural} onChange={e=>setNatural(e.target.checked)}/> Natural materials</label>
            <p>{body === "female" ? "All systems opens internal anatomy at 0%. Use Body surface to show the skin, or move the slider to separate the pieces. Placement across studies is approximate. Some bones are represented in multiple studies." : "BodyParts3D adult male reference. Materials are illustrative."}</p>
            <h3>Sectional exploration</h3>
            <select
              aria-label="Clipping plane"
              value={clip.plane}
              onChange={(e) =>
                setClip({ ...clip, plane: e.target.value as SectionPlane })
              }
            >
              {["none", "sagittal", "coronal", "transverse"].map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
            <label>
              Section position
              <input
                aria-label="Section position"
                type="range"
                min="-100"
                max="100"
                value={clip.offset}
                onChange={(e) => setClip({ ...clip, offset: +e.target.value })}
              />
            </label>
            <label>
              <input
                type="checkbox"
                checked={clip.flip}
                onChange={(e) => setClip({ ...clip, flip: e.target.checked })}
              />{" "}
              Reverse clipping
            </label>
            <p>
              Actual mesh clipping. Cut surfaces are not capped; this is not a
              histological section.
            </p>
            <button onClick={() => setDiagnostics(!diagnostics)}>
              Performance diagnostics
            </button>
          </div>
        )}
        {part && catalog && details && !focusMode ? (
          <InfoPanel
            part={part}
            catalog={catalog}
            onSelect={(id) => choose(id)}
            onClose={() => setDetails(false)}
            onIsolate={() => dispatch({ type: "isolate", ids: state.selected })}
            onHide={() => dispatch({ type: "hide", ids: [part.id] })}
            onShowRelated={() =>
              dispatch({ type: "isolate", ids: [part.id, ...part.relatedIds] })
            }
          />
        ) : null}
        <nav className="toolbar" aria-label="Camera controls">
          <select aria-label="Camera view" value={view.name in {front:1,back:1,left:1,right:1,top:1,bottom:1,orbit:1} ? view.name : "orbit"} onChange={e=>camera(e.target.value)}>
            {[["front","Anterior"],["back","Posterior"],["left","Left lateral"],["right","Right lateral"],["top","Superior"],["bottom","Inferior"],["orbit","Free orbit"]].map(([n,label])=><option key={n} value={n}>{label}</option>)}
          </select>
          <button aria-label="Focus selected" title="Focus selected" onClick={()=>camera("focus")}><Focus size={16}/></button>
          <button aria-label="Fit anatomy" title="Fit anatomy" onClick={()=>camera("fit")}><Maximize size={16}/></button>
          <button aria-label="Zoom in" onClick={() => camera("in")}>
            <Plus size={17} />
          </button>
          <button aria-label="Zoom out" onClick={() => camera("out")}>
            <Minus size={17} />
          </button>
          <button
            aria-label="Reset orientation"
            onClick={() => camera("front")}
          >
            <RotateCcw size={16} />
          </button>
        </nav>
        {hover && <div className="hoverlabel">{hover}</div>}
        <div className="bottom">
          <div className="explode panel">
            <div>
              <span>
                <Layers size={16} />
                Exploded view
              </span>
              <strong>
                {explode}
                <small>%</small>
              </strong>
            </div>
            <select
              aria-label="Exploded mode"
              value={mode}
              onChange={(e) => setMode(e.target.value as ExplodeMode)}
            >
              <option value="structure">Individual structures</option>
              <option value="piece">Every Piece</option>
              <option value="system">Body systems</option>
              <option value="hierarchy">Hierarchical</option>
            </select>
            <input
              aria-label="Explode anatomy"
              type="range"
              min="0"
              max="100"
              value={explode}
              onChange={(e) => setExplode(+e.target.value)}
            />
            <div className="range-labels">
              <span>Assembled</span>
              <button onClick={() => setExplode(0)}>↺ Reset</button>
              <span>{mode === "piece" ? "Every piece · horizontal rows" : "Separated"}</span>
            </div>
          </div>
          <div className="gestures">
            Drag to rotate · Scroll to zoom · Arrow keys on canvas to orbit
          </div>
        </div>
        {!catalog && !error && (
          <div className="loading">Validating atlas catalog…</div>
        )}
        {(status || error) && (
          <div className={body !== "male" && status.startsWith("Failed systems:") ? "female-load-warning" : "loading"} role="alert">
            <p>{error || status}</p>
            <button
              className="primary"
              onClick={() => {
                setRetry((r) => r + 1);
                setStats({ ...stats, meshes: 0 });
                setStatus("");
              }}
            >
              Retry loading
            </button>
          </div>
        )}
        {catalog && (!status || (body !== "male" && status.startsWith("Failed systems:"))) && progress[0] < progress[1] && (
          <div className="asset-progress" role="status">
            {body !== "male" ? "Female anatomy chunks ready " : "Loading visible anatomy "}{progress[0]}/{progress[1]}
            <progress value={progress[0]} max={progress[1]} />
          </div>
        )}
        {diagnostics && (
          <div className="diagnostics panel">
            {stats.meshes} loaded meshes · {stats.triangles.toLocaleString()}{" "}
            triangles
            <br />
            {stats.drawCalls} draw calls · {stats.geometries} geometries
            <br />
            {stats.fps} rendered frames/s (idle rendering pauses)
            <br />
            JS heap: {stats.heapMB ?? "unavailable"} MB
          </div>
        )}
      </main>
      <footer inert={learn || credits}>
        <span>
          {catalog?.counts.identifiedConcepts || 0} {body !== "male" ? "ontology-linked entries" : "concepts"} ·{" "}
          {catalog?.counts.unclassifiedEntries || 0} without ontology ID ·{" "}
          {stats.meshes}/{catalog?.counts.meshComponents || 0} meshes loaded
        </span>
        <span>
          <button onClick={() => setCredits(true)}>Data & credits</button>
          <span className="desktop">{body !== "male" ? "Female reference · partial coverage" : "Educational use · Not diagnostic"}</span>
        </span>
      </footer>
      {credits && (
        <div className="modal" onClick={() => setCredits(false)}>
          <div
            className="panel credits-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Data and credits"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="close"
              aria-label="Close credits"
              onClick={() => setCredits(false)}
            >
              <X />
            </button>
            <h2>Real anatomy. Honest counts.</h2>
            <p>
              Female organs and regions from HRA / HuBMAP, Kristen Browne, Heidi Schlehlein and contributors. Female skeletal study from Alavi and Asseln, with source data by Andreassen et al. Hip and leg anatomy from the University of Denver and Andreassen et al. All female references use CC BY 4.0. Male anatomy from DBCLS BodyParts3D. See asset attribution for the licenses of the 4.0 and 4.3 meshes.
            </p>
            <p>
              {catalog?.counts.identifiedConcepts} {body !== "male" ? "ontology-linked source entries," : "source FMA concepts,"}{" "}
              {catalog?.counts.unclassifiedEntries} entries without ontology IDs,{" "}
              {catalog?.counts.meshComponents} original mesh components.
              Concepts are not a verified census of unique physical entities.{" "}
              {catalog?.counts.verifiedMetadata} entries include source-checked
              educational summaries.
            </p>
            {catalog?.sex === "female" && <p role="note">
              Female coverage: {coverageAudit(catalog).muscles} muscle entries from the hip and leg study.
              Upper-body muscle meshes are unavailable. {coverageAudit(catalog).distinctOntologyIds} distinct ontology IDs;
              {" "}{coverageAudit(catalog).crossStudyLabelGroups} matching label groups across studies may overlap.
              Unique physical structure count is unverified. Right forearm source geometry is incomplete;
              registration between studies is approximate. All source pieces remain available.
            </p>}
            <p>
              Spatial separation vectors and hierarchy are illustrative
              application data, not clinical dissection guidance. No further
              polygon reduction was applied during system splitting.
            </p>
            <a href="./ATTRIBUTION.md" target="_blank">
              Asset attribution ↗
            </a>
            <p>
              Metadata summaries paraphrase OpenStax Anatomy and Physiology
              §§8.2 and 8.4. Other descriptions, Latin terms and muscle
              attachments remain absent where unverified.
            </p>
          </div>
        </div>
      )}
      {learn && catalog && (
        <Suspense fallback={<div className="modal">Opening learning…</div>}>
          <Learning catalog={catalog} onClose={() => setLearn(false)} />
        </Suspense>
      )}
    </div>
  );
}
const root = document.getElementById("root");
if (root) createRoot(root).render(<App />);
