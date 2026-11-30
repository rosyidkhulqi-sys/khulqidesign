// Review mode: curating uploads one at a time, big, with the keyboard, as
// Lightroom culls photos. Each asset still to review (on the site, no
// decision yet, matching the list's filters) shows large with its details;
// K keeps it, E marks it to become a Create element (simple single objects),
// H hides it (never deletes), ← goes back to change a decision, → skips.
// Decisions save as they're made; Esc closes.
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import { publicUrl } from "../../lib/r2";
import { assetQuery } from "./assetQuery";

const FIELDS = "id, code, source_name, title, keywords, category, license, ai_generated, status, review, thumb_key, preview_key, created_at";
const CHUNK = 60;

// what a decision writes, and how it reads back
const WRITE = {
  keep: { review: "keep", status: "published" },
  element: { review: "element", status: "published" },
  hide: { review: null, status: "hidden" },
};
const LABEL = { keep: "Kept", element: "To Elements", hide: "Hidden" };

// type, filters: the list's; onClose(changed)
export default function ReviewMode({ type, filters, noun, onClose }) {
  const [list, setList] = useState([]);
  const [left, setLeft] = useState(null);
  const [at, setAt] = useState(0);
  // decisions made here: { id: "keep" | "element" | "hide" }
  const [made, setMade] = useState({});
  const [done, setDone] = useState(false);
  const [error, setError] = useState(null);
  const canElement = type === "vector";

  // the next assets to review, oldest first, after the last one loaded
  const more = useCallback(async (after) => {
    let query = assetQuery(type, { ...filters, status: "published", review: "none", sort: "oldest" }, FIELDS);
    if (after) query = query.gt("created_at", after);
    const { data, count, error: e } = await query.range(0, CHUNK - 1);
    if (e) {
      setError(e.message.includes("review") ? "Review needs its database column first (migration …_asset_review.sql)." : e.message);
      return;
    }
    if (!after) setLeft(count ?? 0);
    if (!data.length) setDone(true);
    setList((l) => [...l, ...data]);
  }, [type, filters]);

  useEffect(() => {
    // the first chunk, once
    // eslint-disable-next-line react-hooks/set-state-in-effect
    more(null);
  }, [more]);

  const row = list[at];
  // moving to the next: near the end of what's loaded, the next chunk comes
  const loading = useRef(false);
  const goTo = (next) => {
    setAt(next);
    if (!done && !loading.current && list.length && next >= list.length - 5) {
      loading.current = true;
      more(list[list.length - 1].created_at).finally(() => { loading.current = false; });
    }
  };

  const decide = useCallback(async (choice) => {
    if (!row) return;
    if (choice === "element" && !canElement) return;
    const before = made[row.id];
    setMade((m) => ({ ...m, [row.id]: choice }));
    if (!before) setLeft((n) => Math.max(0, (n ?? 1) - 1));
    goTo(at + 1);
    const { error: e } = await supabase.from("assets").update(WRITE[choice]).eq("id", row.id);
    if (e) {
      setError(`${row.code}: ${e.message}`);
      setMade((m) => ({ ...m, [row.id]: before }));
      if (!before) setLeft((n) => (n ?? 0) + 1);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [row, made, canElement, at]);

  useEffect(() => {
    const key = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === "escape") onClose(Object.keys(made).length > 0);
      else if (k === "k") decide("keep");
      else if (k === "e") decide("element");
      else if (k === "h") decide("hide");
      else if (k === "arrowleft") setAt((i) => Math.max(0, i - 1));
      else if (k === "arrowright" || k === " ") goTo(Math.min(list.length, at + 1));
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [decide, list.length, made, onClose, at]);

  const counts = Object.values(made).reduce((c, v) => ({ ...c, [v]: (c[v] ?? 0) + 1 }), {});
  const finished = !row && (done || list.length === 0) && left !== null;

  return (
    <div className="ad-review" role="dialog" aria-label={`Review ${noun}`}>
      <div className="ad-review-top">
        <strong>Review {noun}</strong>
        <span>{left === null ? "Loading…" : `${left} left`}</span>
        <span className="ad-review-counts">
          {["keep", "element", "hide"].filter((k) => counts[k]).map((k) => `${LABEL[k]} ${counts[k]}`).join(" · ")}
        </span>
        <button type="button" onClick={() => onClose(Object.keys(made).length > 0)}>Close <kbd>Esc</kbd></button>
      </div>
      {error && <p className="ad-error">{error}</p>}

      {row ? (
        <div className="ad-review-body">
          <div className="ad-review-picture">
            <img src={publicUrl(row.preview_key || row.thumb_key)} alt={row.title} />
            {made[row.id] && <span className={`ad-review-was is-${made[row.id]}`}>{LABEL[made[row.id]]}</span>}
          </div>
          <aside className="ad-review-side">
            <h3>{row.title}</h3>
            <p className="ad-review-meta">{row.code}{row.source_name ? ` · ${row.source_name}` : ""}</p>
            <p className="ad-review-meta">{row.category || "No category"} · {row.license}{row.ai_generated ? " · AI" : ""}</p>
            {row.keywords?.length > 0 && <p className="ad-keywords">{row.keywords.slice(0, 20).join(", ")}{row.keywords.length > 20 ? " …" : ""}</p>}
            <div className="ad-review-actions">
              <button type="button" className="is-keep" onClick={() => decide("keep")}>Keep <kbd>K</kbd></button>
              {canElement && <button type="button" className="is-element" onClick={() => decide("element")}>→ Element <kbd>E</kbd></button>}
              <button type="button" className="is-hide" onClick={() => decide("hide")}>Hide <kbd>H</kbd></button>
            </div>
            <div className="ad-review-nav">
              <button type="button" onClick={() => setAt((i) => Math.max(0, i - 1))} disabled={at === 0}>← Back</button>
              <button type="button" onClick={() => goTo(at + 1)}>Skip →</button>
            </div>
            <p className="ad-review-hint">
              {canElement
                ? "Keep what earns its place in the grid; a simple single object (an apple, a globe) goes to Elements; Hide takes it off the site, nothing is deleted."
                : "Keep what earns its place; Hide takes it off the site, nothing is deleted."}
            </p>
          </aside>
        </div>
      ) : (
        <div className="ad-review-empty">
          {finished ? (
            <>
              <p>{left === 0 && !Object.keys(made).length ? `No ${noun} left to review with these filters.` : "That's all for now."}</p>
              {at > 0 && <button type="button" onClick={() => setAt((i) => Math.max(0, i - 1))}>← Back to the last one</button>}
            </>
          ) : <p>Loading…</p>}
        </div>
      )}
    </div>
  );
}
