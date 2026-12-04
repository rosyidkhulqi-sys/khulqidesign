// Photo to mockup: the person's own photo (a shirt, a wall, a box, a screen)
// becomes a mockup. They drag four corners onto the surface the design goes
// on (a grid shows the perspective), choose Flat or Fabric & paper, and it
// opens in Create's Mockup Studio, where any design goes on. No AI: it runs
// on this device, nothing uploaded (see create/mockup/photoMockup.js).
import { useEffect, useRef, useState } from "react";
import "./ImageTool.css";
import { homography } from "../../lib/mockupRender";
import { openPhotoMockup } from "../create/mockup/photoMockup";

const ACCEPT = "image/png,image/jpeg,image/webp";
const LOOKS = [["flat", "Flat"], ["fabric", "Fabric & paper"]];

// a point of the unit square in the area (for the perspective grid)
const along = (H, u, v) => {
  const w = H[6] * u + H[7] * v + H[8];
  return [(H[0] * u + H[1] * v + H[2]) / w, (H[3] * u + H[4] * v + H[5]) / w];
};

// initialFile: a photo handed over from Mockup from image
function PhotoMockupTool({ onOpen, initialFile = null }) {
  const [photo, setPhoto] = useState(null); // { url, img, name }
  const [quad, setQuad] = useState(null);
  const [look, setLook] = useState("flat");
  const [drag, setDrag] = useState(null);
  const [error, setError] = useState(null);
  const [dragging, setDragging] = useState(false);
  const input = useRef(null);
  const svg = useRef(null);

  useEffect(() => () => photo && URL.revokeObjectURL(photo.url), [photo]);

  const pick = (list) => {
    const f = [...list].find((x) => /^image\/(png|jpeg|webp)$/.test(x.type));
    if (!f) {
      setError("Choose a JPG, PNG or WebP photo.");
      return;
    }
    setError(null);
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.onload = () => {
      const { naturalWidth: w, naturalHeight: h } = img;
      // a start in the middle, to drag onto the surface
      setQuad([[w * 0.3, h * 0.3], [w * 0.7, h * 0.3], [w * 0.7, h * 0.7], [w * 0.3, h * 0.7]]);
      setPhoto({ url, img, name: f.name });
    };
    img.onerror = () => setError("This photo couldn't be read. Try a JPG or PNG.");
    img.src = url;
  };

  // a pointer position in the photo's pixels
  const at = (e) => {
    const r = svg.current.getBoundingClientRect();
    const { naturalWidth: w, naturalHeight: h } = photo.img;
    return [
      Math.min(w, Math.max(0, ((e.clientX - r.left) / r.width) * w)),
      Math.min(h, Math.max(0, ((e.clientY - r.top) / r.height) * h)),
    ];
  };
  const move = (e) => {
    if (drag === null) return;
    const p = at(e);
    setQuad((q) => q.map((c, i) => (i === drag ? p : c)));
  };

  // a photo handed over opens straight away
  useEffect(() => {
    if (!initialFile) return;
    const timer = setTimeout(() => pick([initialFile]), 0);
    return () => clearTimeout(timer);
  }, [initialFile]);

  const open = () => {
    const title = photo.name.replace(/\.[^.]+$/, "");
    onOpen?.({ mockup: openPhotoMockup(photo.img, quad, { look, title }) });
  };

  const w = photo?.img.naturalWidth ?? 1;
  const h = photo?.img.naturalHeight ?? 1;
  const r = Math.max(w, h) / 90; // handle size, the same on any photo
  const H = quad ? homography([[0, 0], [1, 0], [1, 1], [0, 1]], quad) : null;
  const lines = H
    ? [1, 2, 3].flatMap((n) => [[along(H, n / 4, 0), along(H, n / 4, 1)], [along(H, 0, n / 4), along(H, 1, n / 4)]])
    : [];

  return (
    <div className="it is-wide">
      {!photo ? (
        <div
          className={`it-drop ${dragging ? "is-over" : ""}`}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); pick(e.dataTransfer.files); }}
        >
          <strong>Drop a photo here</strong>
          <span>A shirt, a wall, a box, a screen: any photo with a surface for your design. JPG, PNG or WebP, kept on this device.</span>
          <button onClick={() => input.current?.click()}>Choose a photo</button>
        </div>
      ) : (
        <>
          <div className="vz-options">
            <div className="pl-count" role="radiogroup" aria-label="Look">
              <span className="rc-label">Look</span>
              {LOOKS.map(([id, label]) => (
                <button key={id} role="radio" aria-checked={look === id} className={look === id ? "active" : ""} onClick={() => setLook(id)}>
                  {label}
                </button>
              ))}
            </div>
            <span className="pm-hint">Drag the four corners onto the surface where the design goes.</span>
          </div>

          <div className="pm-stage" style={{ width: `min(100%, calc(68vh * ${w / h}))`, aspectRatio: `${w} / ${h}` }}>
            <img src={photo.url} alt="Your photo" draggable={false} />
            <svg
              ref={svg}
              viewBox={`0 0 ${w} ${h}`}
              preserveAspectRatio="none"
              onPointerMove={move}
              onPointerUp={() => setDrag(null)}
              onPointerLeave={() => setDrag(null)}
            >
              <polygon points={quad.map((p) => p.join(",")).join(" ")} className="pm-area" />
              {lines.map(([a, b], i) => (
                <line key={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} className="pm-grid" />
              ))}
              {quad.map(([x, y], i) => (
                <circle
                  key={i}
                  cx={x}
                  cy={y}
                  r={r}
                  className={`pm-handle ${drag === i ? "is-on" : ""}`}
                  onPointerDown={(e) => {
                    e.currentTarget.ownerSVGElement.setPointerCapture?.(e.pointerId);
                    setDrag(i);
                  }}
                />
              ))}
            </svg>
          </div>

          <div className="it-actions">
            <button onClick={() => { setPhoto(null); setQuad(null); }}>Remove</button>
            <button onClick={() => input.current?.click()}>Choose another</button>
            <button className="it-primary" onClick={open}>Open in Mockup Studio</button>
          </div>
        </>
      )}

      <input ref={input} type="file" accept={ACCEPT} hidden
             onChange={(e) => { pick(e.target.files); e.target.value = ""; }} />

      {error && <p className="it-error">{error}</p>}

      <p className="it-note">
        Flat suits screens, boards and signs; Fabric &amp; paper lets the photo&apos;s folds and grain show through
        the design. Runs on your device, no AI. Free to try; a clean download is Premium, as with your own PSD.
      </p>
    </div>
  );
}

export default PhotoMockupTool;
