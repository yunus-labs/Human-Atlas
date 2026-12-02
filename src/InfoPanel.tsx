import { X, Focus, EyeOff } from "lucide-react";
import type { Catalog, Structure } from "./types";
export default function InfoPanel({
  part,
  catalog,
  onSelect,
  onHide,
  onIsolate,
  onClose,
  onShowRelated,
}: {
  part: Structure;
  catalog: Catalog;
  onSelect: (id: string) => void;
  onHide: () => void;
  onIsolate: () => void;
  onClose: () => void;
  onShowRelated: () => void;
}) {
  const m = part.metadata;
  return (
    <aside className="info panel" aria-label="Selected structure information">
      <div className="heading">
        <span>STRUCTURE DETAILS</span>
        <button aria-label="Close information" onClick={onClose}>
          <X size={16} />
        </button>
      </div>
      <div className="info-content">
        <span className="category">
          {part.system} · {part.meshIds.length} mesh pieces
        </span>
        <h2>{part.name}</h2>
        <small>
          {part.latin || "Latin name not supplied"} · {part.id}
        </small>
        <p>
          {m.description ||
            "Source identity is available; detailed educational metadata has not been verified for this entry."}
        </p>
        <dl className="metadata-grid">
          {[
            ...(part.study ? [["Source study", part.study]] : []),
            ["Classification", part.category],
            ["Laterality", part.laterality],
            ["Region", part.region || "Not verified"],
            ["Group", part.group],
            ...(part.secondarySystems?.length ? [["Also part of", part.secondarySystems.join(", ")]] : []),
            ["Atlas identity", part.ontologyId || part.fmaId || "No ontology ID"],
            [
              "Metadata",
              part.metadataVerified ? "Source-checked summary" : "Not curated",
            ],
          ].map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        {[
          ["Location", m.location],
          ["Primary function", m.function],
          ["Origin", m.origin],
          ["Insertion", m.insertion],
        ]
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <section key={k}>
              <h4>{k}</h4>
              <p>{v}</p>
            </section>
          ))}
        {m.notes.map((n, i) => (
          <p key={i}>{n}</p>
        ))}
        <button className="primary" onClick={onIsolate}>
          <Focus size={15} />
          Isolate selection
        </button>
        <button className="related" onClick={onHide}>
          <EyeOff size={14} /> Hide this structure
        </button>
        <h4>RELATED STRUCTURES</h4>
        {part.relatedIds.length ? (
          part.relatedIds.map((id) => (
            <button className="related" key={id} onClick={() => onSelect(id)}>
              {catalog.structures.find((p) => p.id === id)?.name} ↗
            </button>
          ))
        ) : (
          <p>No verified relationship supplied.</p>
        )}
        {part.relatedIds.length > 0 && (
          <>
            <button className="related" onClick={onShowRelated}>
              Show related together
            </button>
            <p className="fineprint">
              Opposite-side name matches; not a complete anatomical relationship
              map.
            </p>
          </>
        )}
        <h4>SOURCES & MODEL</h4>
        {part.sources.map((s) => (
          <a
            className="source"
            key={s.url}
            href={s.url}
            target="_blank"
            rel="noreferrer"
          >
            {s.title} ↗
          </a>
        ))}
        <p className="fineprint">
          {catalog.reference || "BodyParts3D adult male reference."} Navigation groups are application
          classifications, not validated anatomical containment.
        </p>
        <details>
          <summary>Registered mesh pieces ({part.meshIds.length})</summary>
          <p>{part.meshIds.join(", ")}</p>
        </details>
      </div>
    </aside>
  );
}
