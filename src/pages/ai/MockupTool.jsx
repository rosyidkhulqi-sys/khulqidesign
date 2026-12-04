// Mockup from image: drop a design (a logo, a poster, a label), pick one of
// our mockups, and it opens in Create's Mockup Studio with the design already
// on every design area, as Freepik's and Placeit's mockup tools do. The
// Studio does the rest (placing, the look, the download), so this page only
// gathers the picture and the mockup. Nothing is uploaded.
import { useEffect, useRef, useState } from "react";
import "./ImageTool.css";
import useMockups from "../create/mockup/useMockups";

const ACCEPT = "image/png,image/jpeg,image/webp,image/svg+xml";

// onUsePhoto(file): the picture is a photo to make a mockup from (Photo to
// mockup) rather than a design to put on one
function MockupTool({ onOpen, onUsePhoto }) {
  const mockups = useMockups();
  const [design, setDesign] = useState(null); // { url, name, file }
  const [error, setError] = useState(null);
  const [dragging, setDragging] = useState(false);
  const input = useRef(null);

  // the design's picture, read as a data URL so it survives the move to Create
  const pick = (list) => {
    const f = [...list].find((x) => /^image\/(png|jpeg|webp|svg\+xml)$/.test(x.type));
    if (!f) {
      setError("Choose a PNG, JPG, WebP or SVG.");
      return;
    }
    setError(null);
    const reader = new FileReader();
    reader.onload = () => setDesign({ url: reader.result, name: f.name, file: f });
    reader.onerror = () => setError("This picture couldn't be read. Try another file.");
    reader.readAsDataURL(f);
  };

  // a paste (⌘V) of a copied picture works as a drop
  useEffect(() => {
    const onPaste = (e) => e.clipboardData?.files?.length && pick(e.clipboardData.files);
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);

  const open = (m) => onOpen?.({ mockup: { code: m.code, title: m.title, premium: m.license !== "free", fill: design?.url ?? null } });

  return (
    <div className="it is-wide">
      <div
        className={`it-drop mk-drop ${dragging ? "is-over" : ""} ${design ? "has-design" : ""}`}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); pick(e.dataTransfer.files); }}
      >
        {design ? (
          <>
            <img className="mk-design" src={design.url} alt="Your design" />
            <div className="mk-design-text">
              <strong>{design.name}</strong>
              <span>Now pick a mockup below: it opens with your design on it, ready to adjust and download.</span>
            </div>
            {/* a product photo dropped here is often meant as the mockup itself */}
            <div className="mk-design-actions">
              <button onClick={() => input.current?.click()}>Choose another</button>
              {onUsePhoto && <button onClick={() => onUsePhoto(design.file)}>Use it as the mockup instead</button>}
            </div>
          </>
        ) : (
          <>
            <strong>Drop your design here</strong>
            <span>A logo, label or poster: PNG, JPG, WebP or SVG (a transparent PNG prints just the artwork). Or paste it.</span>
            <button onClick={() => input.current?.click()}>Choose a design</button>
          </>
        )}
      </div>
      <input ref={input} type="file" accept={ACCEPT} hidden
             onChange={(e) => { pick(e.target.files); e.target.value = ""; }} />
      {error && <p className="it-error">{error}</p>}

      <p className="rc-label mk-label">Mockups</p>
      {mockups === null ? (
        <p className="it-wait">Loading mockups…</p>
      ) : mockups.length === 0 ? (
        <p className="it-wait">No mockups ready for this yet.</p>
      ) : (
        <div className="mk-grid">
          {/* the person's own photo as the mockup (Photo to mockup) */}
          {onUsePhoto && (
            <button className="mk-card mk-own" onClick={() => onUsePhoto(null)} title="Make a mockup from your own photo">
              <span className="mk-own-plus" aria-hidden="true">+</span>
              <span>Your own photo</span>
              <small>Turn a photo of a shirt, box or wall into a mockup</small>
            </button>
          )}
          {mockups.map((m) => (
            <button key={m.code} className="mk-card" onClick={() => open(m)} title={`Open ${m.title} with your design`}>
              <img src={m.image} alt="" loading="lazy" />
              <span>{m.title}</span>
              {m.license !== "free" && <em>Premium</em>}
            </button>
          ))}
        </div>
      )}

      <p className="it-note">
        Your design goes on every printable area of the mockup in Create, where you can move it, change the look and
        download. Free mockups download free; Premium ones are free to try.
      </p>
    </div>
  );
}

export default MockupTool;
