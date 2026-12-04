// The model picker, as Magnific's: a button with the chosen model; its panel
// has a search, Auto on top, the models grouped by provider (our free Local
// AI, Claude, then Gemini and OpenAI, coming), and the hovered model's cost
// and speed beside the list. A model that can't do this tool is shown but
// can't be picked. Models live in lib/aiModel.js.
import { useEffect, useRef, useState } from "react";
import "./ModelPicker.css";
import { PROVIDERS, autoFor, modelById } from "../../lib/aiModel";

// a simple mark per provider: a letter in a tile (no brand logos)
const MARKS = { auto: "✦", local: "K", claude: "C", gemini: "G", openai: "O" };

function Mark({ id }) {
  return <span className={`mp-mark is-${id}`} aria-hidden="true">{MARKS[id]}</span>;
}

// value: a model id; task: "design", "image" (what the tab makes) or "tools"
// (a picture tool, as Remove background); up: the panel opens upward
function ModelPicker({ value, onChange, task = "design", up = false }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [focus, setFocus] = useState(value);
  const box = useRef(null);
  const AUTO = autoFor(task);
  const chosen = modelById(value, task);

  useEffect(() => {
    if (!open) return;
    const away = (e) => !box.current?.contains(e.target) && setOpen(false);
    const esc = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const q = query.trim().toLowerCase();
  // a model that can't do this tab's work is left out (Claude on Image), save
  // our Local AI, shown as the free picture tools
  const fits = (m) => (m.does.includes(task) || m.does.includes("tools")) && (!q || `${m.name} ${m.desc}`.toLowerCase().includes(q));
  const groups = PROVIDERS.map((p) => ({ ...p, models: p.models.filter((m) => fits(m) || ((m.does.includes(task) || m.does.includes("tools")) && p.name.toLowerCase().includes(q))) }))
    .filter((p) => p.models.length);
  const shown = modelById(focus, task);
  const providerOf = (id) => (id === "auto" ? "auto" : PROVIDERS.find((p) => p.models.some((m) => m.id === id))?.id);

  const pick = (id) => {
    onChange(id);
    setOpen(false);
  };

  const row = (m, provider, soon) => {
    const can = !soon && (m.id === "auto" || m.does?.includes(task));
    return (
      <button
        key={m.id}
        type="button"
        role="option"
        aria-selected={value === m.id}
        // still hoverable, so its details show
        aria-disabled={!can}
        className={`mp-row ${value === m.id ? "is-on" : ""} ${can ? "" : "is-off"}`}
        onMouseEnter={() => setFocus(m.id)}
        onFocus={() => setFocus(m.id)}
        onClick={() => can && pick(m.id)}
      >
        <Mark id={provider} />
        <span className="mp-name">{m.name}</span>
        <span className="mp-side">
          {soon ? "Coming soon" : m.id === "auto" ? `${m.uses} · ${m.cost}` : !can ? (m.does.includes("tools") ? "Picture tools" : task === "tools" ? "Not for pictures" : "Can't make images") : m.cost}
        </span>
        {value === m.id && <span className="mp-check" aria-hidden="true">✓</span>}
      </button>
    );
  };

  return (
    <div className="mp" ref={box}>
      <button type="button" className="mp-button" aria-haspopup="listbox" aria-expanded={open} onClick={() => { setOpen((o) => !o); setFocus(value); }}>
        <Mark id={providerOf(value)} />
        {/* Auto says what it runs */}
        <span>{chosen.id === "auto" ? `Auto · ${chosen.uses}` : chosen.name}</span>
        <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
      </button>
      {open && (
        <div className={`mp-panel ${up ? "is-up" : ""}`}>
          <div className="mp-list">
            <input className="mp-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search models" aria-label="Search models" autoFocus />
            <div className="mp-scroll" role="listbox" aria-label="AI model">
              {fits(AUTO) && (
                <>
                  <p className="mp-group">Featured</p>
                  {row(AUTO, "auto")}
                </>
              )}
              {groups.map((p) => (
                <div key={p.id}>
                  <p className="mp-group">{p.name}{p.id === "local" ? " · free" : ""}</p>
                  {p.models.map((m) => row(m, p.id, p.soon))}
                </div>
              ))}
              {!groups.length && !fits(AUTO) && <p className="mp-none">No model matches.</p>}
            </div>
          </div>
          {/* the hovered model: what it's for, its cost and speed */}
          <div className="mp-detail">
            <div className="mp-detail-head">
              <Mark id={providerOf(shown.id)} />
              <strong>{shown.name}</strong>
            </div>
            <p>{shown.desc}</p>
            <div className="mp-stats">
              <span><small>Tokens</small>{shown.cost}</span>
              <span><small>Speed</small>{shown.speed}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default ModelPicker;
