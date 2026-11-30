// Elements → Mockups: the published mockups that have a kit, as tiles, and
// (Pro) a PSD of the person's own. Clicking one opens the Mockup Studio.
import { useRef, useState } from "react";
import { PremiumMark } from "../library/CreateElements";
import { openCustomPsd } from "./customPsd";

export default function MockupTiles({ mockups, onOpen }) {
  const input = useRef(null);
  const [over, setOver] = useState(false);
  const [error, setError] = useState(null);
  const openFile = (file) => {
    if (!file) return;
    try {
      setError(null);
      onOpen(openCustomPsd(file));
    } catch (e) {
      setError(e.message);
    }
  };
  return (
    <>
      {/* Pro: any mockup PSD, its smart objects become the design areas */}
      <button className={`cp-upload ${over ? "is-over" : ""}`} onClick={() => input.current?.click()}
              title="Pro: open your own mockup PSD; its smart objects become design areas"
              onDragOver={(e) => { e.preventDefault(); setOver(true); }}
              onDragLeave={() => setOver(false)}
              onDrop={(e) => { e.preventDefault(); setOver(false); openFile(e.dataTransfer.files?.[0]); }}>
        ⇪ Upload your PSD <PremiumMark />
      </button>
      <input ref={input} type="file" accept=".psd,.psb" hidden
             onChange={(e) => { openFile(e.target.files?.[0]); e.target.value = ""; }} />
      {error && <p className="cp-hint" role="alert">{error}</p>}
      {!mockups ? <p className="cp-hint">Loading mockups…</p> : !mockups.length ? <p className="cp-hint">No mockups yet.</p> : (
      <div className="cp-grid two">
        {mockups.map((m) => (
          <button key={m.code} className="cp-tile wide" title={m.title}
                  onClick={() => onOpen({ code: m.code, title: m.title, premium: m.license !== "free", image: m.image })}>
            <img src={m.image} alt={m.title} draggable={false} loading="lazy" />
            {m.license !== "free" && <PremiumMark />}
          </button>
        ))}
      </div>
      )}
      <p className="cp-hint">Select a logo or element first and it goes straight onto the mockup; or pick one and put a page on it in the Studio.</p>
    </>
  );
}
