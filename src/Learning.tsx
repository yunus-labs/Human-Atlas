import { useMemo, useState } from "react";
import { X, ChevronRight } from "lucide-react";
import type { Catalog } from "./types";
import { locationClue, quizOptions } from "./quiz";
import Viewer from "./Viewer";
import { useDialog } from "./useDialog";
type Progress = { attempted: number; correct: number };
const key = "human-atlas-learning-v2";
function readProgress(): Progress {
  try {
    const p = JSON.parse(localStorage.getItem(key) || "{}");
    if (
      Number.isSafeInteger(p.attempted) &&
      Number.isSafeInteger(p.correct) &&
      p.correct >= 0 &&
      p.attempted >= p.correct
    )
      return p;
  } catch {}
  return { attempted: 0, correct: 0 };
}
export default function Learning({
  catalog,
  onClose,
}: {
  catalog: Catalog;
  onClose: () => void;
}) {
  useDialog(".learning-overlay", onClose);
  const [mode, setMode] = useState("guided"),
    [topic, setTopic] = useState(""),
    [difficulty, setDifficulty] = useState("medium"),
    [index, setIndex] = useState(0),
    [answer, setAnswer] = useState<string | null>(null),
    [progress, setProgress] = useState(readProgress),
    [message, setMessage] = useState(""),
    [retry, setRetry] = useState(0);
  const topics = useMemo(() => [...new Set(catalog.structures
    .filter(p => p.metadataVerified)
    .map(p => p.region || p.system))].sort(), [catalog]);
  const pool = useMemo(
    () =>
      catalog.structures.filter(
        (p) => p.metadataVerified && (!topic || (p.region || p.system) === topic),
      ),
    [catalog, topic],
  );
  const target = pool[index % pool.length];
  const options = useMemo(() => {
    const count = difficulty === "easy" ? 2 : difficulty === "hard" ? 6 : 4;
    return quizOptions(target, pool, catalog.structures.filter(p => p.metadataVerified), count);
  }, [pool, target, difficulty, catalog]);
  const lessonCatalog = useMemo(
    () => ({
      ...catalog,
      chunks: catalog.chunks.filter((ch) => ch.system === target.system),
    }),
    [catalog, target.system],
  );
  const hidden = useMemo(
    () => catalog.structures.filter((p) => p.id !== target.id).map((p) => p.id),
    [catalog, target.id],
  );
  const submit = (id: string) => {
    if (answer) return;
    setAnswer(id);
    const next = {
      attempted: progress.attempted + 1,
      correct: progress.correct + Number(id === target.id),
    };
    setProgress(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      setMessage(
        "Progress is available for this session only; browser storage is unavailable.",
      );
    }
  };
  const next = () => {
    setIndex((i) => i + 1);
    setAnswer(null);
  };
  const restart = () => {
    setIndex(0);
    setAnswer(null);
  };
  return (
    <div
      className="learning-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Anatomy learning module"
    >
      <div className="learning-header">
        <div>
          <small>HUMAN ATLAS / LEARNING</small>
          <h2>Learn one structure at a time.</h2>
        </div>
        <button aria-label="Close learning" onClick={onClose}>
          <X />
        </button>
      </div>
      <div className="learning-config">
        <label>
          Activity
          <select
            aria-label="Learning activity"
            value={mode}
            onChange={(e) => {
              setMode(e.target.value);
              restart();
            }}
          >
            <option value="guided">Guided exploration</option>
            <option value="quiz">Location quiz</option>
            <option value="identify">Identify the structure</option>
          </select>
        </label>
        <label>
          Topic
          <select
            aria-label="Learning topic"
            value={topic}
            onChange={(e) => {
              setTopic(e.target.value);
              restart();
            }}
          >
            <option value="">All source-checked structures</option>
            {topics.map(name => <option key={name}>{name}</option>)}
          </select>
        </label>
        <label>
          Difficulty
          <select
            aria-label="Learning difficulty"
            value={difficulty}
            onChange={(e) => {
              setDifficulty(e.target.value);
              setAnswer(null);
            }}
          >
            <option value="easy">Easy · 2 choices</option>
            <option value="medium">Medium · 4 choices</option>
            <option value="hard">Hard · 6 choices</option>
          </select>
        </label>
        <span>
          {progress.correct}/{progress.attempted} correct{" "}
          <button
            onClick={() => {
              const p = { correct: 0, attempted: 0 };
              setProgress(p);
              try {
                localStorage.removeItem(key);
              } catch {}
            }}
          >
            Reset progress
          </button>
        </span>
      </div>
      <div className="learning-body">
        <div className="learning-view">
          <Viewer
            catalog={lessonCatalog}
            hidden={hidden}
            selected={[target.id]}
            active={target.id}
            explode={0}
            mode="structure"
            view={{ name: "focus", seq: index }}
            clip={{ plane: "none", offset: 0, flip: false }}
            retry={retry}
            onSelect={() => {}}
            onHover={() => {}}
            onStatus={setMessage}
            onProgress={() => {}}
            onStats={() => {}}
          />
          {message && (
            <div className="lesson-error">
              <p>{message}</p>
              <button onClick={() => setRetry((r) => r + 1)}>Retry 3D</button>
            </div>
          )}
        </div>
        <section className="lesson panel">
          <small>
            LESSON {(index % pool.length) + 1} / {pool.length}
          </small>
          <h2>
            {mode !== "guided" && !answer
              ? mode === "identify"
                ? "Which structure is highlighted?"
                : "Match the anatomical location"
              : target.name}
          </h2>
          {mode === "guided" ? (
            <>
              <p>{target.metadata.description}</p>
              <h4>Location</h4>
              <p>{target.metadata.location}</p>
              <h4>Function / articulations</h4>
              <p>{target.metadata.function}</p>
              <ul aria-label="Lesson sources">
                {target.sources.map(source => <li key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.title}</a></li>)}
              </ul>
              <button className="primary" onClick={next}>
                Next structure <ChevronRight size={16} />
              </button>
            </>
          ) : (
            <>
              <p>
                {mode === "quiz"
                  ? `Which structure matches this location? ${locationClue(target)}`
                  : "Rotate and inspect the isolated model, then select its name."}
              </p>
              <div className="answers">
                {options.map((p) => (
                  <button
                    key={p.id}
                    disabled={!!answer}
                    className={
                      answer
                        ? p.id === target.id
                          ? "correct"
                          : p.id === answer
                            ? "incorrect"
                            : ""
                        : ""
                    }
                    onClick={() => submit(p.id)}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
              {answer && (
                <div role="status" className="feedback">
                  <b>{answer === target.id ? "Correct." : "Not quite."}</b>
                  <p>
                    {target.name}: {target.metadata.description}{" "}
                    {target.metadata.location}
                  </p>
                  <button className="primary" onClick={next}>
                    Next question
                  </button>
                </div>
              )}
            </>
          )}
          <h4>Verified source</h4>
          {target.sources
            .filter((s) => s.title.startsWith("OpenStax"))
            .map((s) => (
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
            Progress stays in this browser. This module has independent camera
            and selection state; closing it restores your untouched explorer.
          </p>
        </section>
      </div>
    </div>
  );
}
