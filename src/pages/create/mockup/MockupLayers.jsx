// A mockup's layers as in Photoshop's Layers panel: under each design area
// its Shading and Gloss (and its reflection), then the objects in front;
// each with an eye and an opacity. Shared by the Studio and the dock.
// kit: kit.json; look: what's been changed (tunedKit in mockupRender.js);
// onChange(look).
import { clipLabel } from "../../../lib/mockupRender";
import Icon from "../shared/CreateIcons";

function Row({ label, on, op, onToggle, onOpacity, reset }) {
  const pct = Math.round(op * 100);
  return (
    <div className={`ms-layer ${on ? "" : "is-off"}`}>
      <button type="button" className="ms-eye" aria-pressed={on} onClick={onToggle}
              title={on ? `Hide ${label}` : `Show ${label}`} aria-label={on ? `Hide ${label}` : `Show ${label}`}>
        <Icon name={on ? "eye" : "eyeOff"} size={14} />
      </button>
      <span className="ms-layer-name">{label}</span>
      {onOpacity && (
        <>
          <input type="range" min="0" max="100" step="1" value={pct} disabled={!on} aria-label={`${label} opacity`}
                 onChange={(e) => onOpacity(Number(e.target.value) / 100)} onDoubleClick={reset} />
          <output>{pct}%</output>
        </>
      )}
    </div>
  );
}

export default function MockupLayers({ kit, look, onChange }) {
  const lk = look ?? {};
  const set = (group, key, entry) => onChange({ ...lk, [group]: { ...(lk[group] ?? {}), [key]: entry } });
  const row = (group, key, label, base) => {
    const t = lk[group]?.[key] ?? {};
    const on = t.on !== false;
    const op = t.op ?? base;
    return (
      <Row key={`${group}${key}`} label={label} on={on} op={op}
           onToggle={() => set(group, key, { ...t, on: !on })}
           onOpacity={(v) => set(group, key, { ...t, op: v })}
           reset={() => set(group, key, { ...t, op: base })} />
    );
  };
  const hasLayers = kit.slots.some((s) => s.clips.length || s.reflection) || kit.occluders;
  if (!hasLayers) return null;
  return (
    <div className="ms-layers">
      <p className="cp-label">Layers</p>
      {kit.designs.map((d, n) => {
        const rows = [];
        kit.slots.forEach((s, i) => {
          if (s.design !== n) return;
          if (s.reflection) rows.push(row("slots", i, "Reflection", s.opacity));
          else s.clips.forEach((c, j) => rows.push(row("clips", `${i}-${j}`, clipLabel(c).replace(/\s*\((Multiply|Screen)\)$/i, ""), c.opacity)));
        });
        return rows.length ? (
          <div key={d.name} className="ms-layer-group">
            <span className="ms-layer-area">{d.name}</span>
            {rows}
          </div>
        ) : null;
      })}
      {kit.occluders && (
        <Row label="Objects in front" on={lk.front !== false}
             onToggle={() => onChange({ ...lk, front: lk.front === false })} />
      )}
      {look && (
        <button type="button" className="ms-link" onClick={() => onChange(null)}>Reset layers</button>
      )}
    </div>
  );
}
