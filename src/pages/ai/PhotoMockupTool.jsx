// Photo to mockup: the person's own photo (a shirt, a wall, a box, a screen)
// becomes a mockup. They drag four corners onto the surface the design goes
// on (a grid shows the perspective), choose Flat or Fabric & paper, and it
// opens in Create's Mockup Studio, where any design goes on. Warp, as in
// Photoshop, bends the area with 16 points, and Bend curves it for a mug or a
// bottle. No AI: it runs on this device, nothing uploaded (see
// create/mockup/photoMockup.js).
import { useEffect, useRef, useState } from "react";
import "./ImageTool.css";
import ToolSlider from "./ToolSlider";
import { homography } from "../../lib/mockupRender";
import { meshOutline, openPhotoMockup } from "../create/mockup/photoMockup";

const ACCEPT = "image/png,image/jpeg,image/webp";
const LOOKS = [["fabric", "Fabric & paper"], ["flat", "Flat"]];
const MODES = [["corners", "Corners"], ["warp", "Warp"]];
const CORNERS = [0, 3, 15, 12]; // the mesh's corners, in the quad's order
const NO_OFFSETS = Array.from({ length: 16 }, () => [0, 0]);

// a point of the unit square in the area (for the perspective grid)
const along = (H, u, v) => {
  const w = H[6] * u + H[7] * v + H[8];
  return [(H[0] * u + H[1] * v + H[2]) / w, (H[3] * u + H[4] * v + H[5]) / w];
};

// the cubic Bernstein weights at t
const bern = (t) => {
  const s = 1 - t;
  return [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t];
};

// a point of the warped area (a 4x4 Bezier surface) at u, v
const onMesh = (m, u, v) => {
  const a = bern(u);
  const b = bern(v);
  let x = 0;
  let y = 0;
  for (let j = 0; j < 4; j++) {
    for (let i = 0; i < 4; i++) {
      x += b[j] * a[i] * m[j * 4 + i][0];
      y += b[j] * a[i] * m[j * 4 + i][1];
    }
  }
  return [x, y];
};

// initialFile: a photo handed over from Mockup from image
function PhotoMockupTool({ onOpen, initialFile = null }) {
  const [photo, setPhoto] = useState(null); // { url, img, name }
  const [quad, setQuad] = useState(null);
  const [look, setLook] = useState("fabric");
  const [drag, setDrag] = useState(null);
  const [mode, setMode] = useState("corners");
  const [offsets, setOffsets] = useState(NO_OFFSETS); // each warp point's shift
  const [bend, setBend] = useState(0); // -100 to 100, a mug's or bottle's curve
  const [error, setError] = useState(null);
  const [dragging, setDragging] = useState(false);
  const input = useRef(null);
  const stage = useRef(null);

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
      setOffsets(NO_OFFSETS);
      setBend(0);
      setPhoto({ url, img, name: f.name });
    };
    img.onerror = () => setError("This photo couldn't be read. Try a JPG or PNG.");
    img.src = url;
  };

  // a pointer position in the photo's pixels
  const at = (e) => {
    const r = stage.current.getBoundingClientRect();
    const { naturalWidth: w, naturalHeight: h } = photo.img;
    return [
      Math.min(w, Math.max(0, ((e.clientX - r.left) / r.width) * w)),
      Math.min(h, Math.max(0, ((e.clientY - r.top) / r.height) * h)),
    ];
  };
  // drag: a corner ("c0".."c3") or a warp point ("m0".."m15")
  const move = (e) => {
    if (drag === null) return;
    const p = at(e);
    const n = Number(drag.slice(1));
    const corner = drag[0] === "c" ? n : CORNERS.indexOf(n);
    if (corner >= 0) setQuad((q) => q.map((c, i) => (i === corner ? p : c)));
    else setOffsets((o) => o.map((d, i) => (i === n ? [p[0] - plain[n][0], p[1] - plain[n][1]] : d)));
  };

  // a photo handed over opens straight away
  useEffect(() => {
    if (!initialFile) return;
    const timer = setTimeout(() => pick([initialFile]), 0);
    return () => clearTimeout(timer);
  }, [initialFile]);

  const open = () => {
    const title = photo.name.replace(/\.[^.]+$/, "");
    onOpen?.({ mockup: openPhotoMockup(photo.img, quad, { look, title, mesh: warped ? mesh : null }) });
  };

  const w = photo?.img.naturalWidth ?? 1;
  const h = photo?.img.naturalHeight ?? 1;
  const H = quad ? homography([[0, 0], [1, 0], [1, 1], [0, 1]], quad) : null;
  // the warp's points before any drag: thirds of the area in perspective,
  // the middle ones lowered (or raised) by Bend so the rows curve
  const dip = quad ? (bend / 100) * 0.5 * Math.hypot(quad[3][0] - quad[0][0], quad[3][1] - quad[0][1]) : 0;
  const plain = H
    ? Array.from({ length: 16 }, (_, n) => {
      const [x, y] = along(H, (n % 4) / 3, Math.floor(n / 4) / 3);
      return n % 4 === 1 || n % 4 === 2 ? [x, y + dip] : [x, y];
    })
    : [];
  const mesh = plain.map(([x, y], n) => [x + offsets[n][0], y + offsets[n][1]]);
  const warped = bend !== 0 || offsets.some(([dx, dy]) => dx || dy);
  const steps = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((s) => s / 8);
  const lines = !H
    ? []
    : warped
      ? [1, 2, 3].flatMap((n) => [steps.map((t) => onMesh(mesh, n / 4, t)), steps.map((t) => onMesh(mesh, t, n / 4))])
      : [1, 2, 3].flatMap((n) => [[along(H, n / 4, 0), along(H, n / 4, 1)], [along(H, 0, n / 4), along(H, 1, n / 4)]]);
  const outline = warped ? meshOutline(mesh, 16) : quad;
  const handles = mode === "warp"
    ? mesh.map((p, n) => ({ id: `m${n}`, p, corner: CORNERS.includes(n) }))
    : (quad ?? []).map((p, i) => ({ id: `c${i}`, p, corner: true }));
  const unwarp = () => {
    setOffsets(NO_OFFSETS);
    setBend(0);
  };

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
          <div className="vz-row pm-options">
            <div className="pl-count" role="radiogroup" aria-label="Look">
              <span className="rc-label">Look</span>
              {LOOKS.map(([id, label]) => (
                <button key={id} role="radio" aria-checked={look === id} className={look === id ? "active" : ""} onClick={() => setLook(id)}>
                  {label}
                </button>
              ))}
            </div>
            <div className="pl-count" role="radiogroup" aria-label="Shape">
              <span className="rc-label">Shape</span>
              {MODES.map(([id, label]) => (
                <button key={id} role="radio" aria-checked={mode === id} className={mode === id ? "active" : ""} onClick={() => setMode(id)}>
                  {label}
                </button>
              ))}
            </div>
            {mode === "warp" && (
              <ToolSlider
                label="Bend"
                min={-100}
                max={100}
                value={bend}
                onChange={setBend}
                start={{ icon: "arch", title: "Curve up, as a mug seen from below", value: -100 }}
                end={{ icon: "bowl", title: "Curve down, as a mug or bottle seen from above", value: 100 }}
                auto={{ icon: "flat", title: "No bend", value: 0 }}
              />
            )}
            {mode === "warp" && warped && <button className="pm-reset" onClick={unwarp}>Reset warp</button>}
            <span className="pm-hint">
              {mode === "warp"
                ? "Drag any point to bend the area along the surface."
                : "Drag the four corners onto the surface where the design goes."}
            </span>
          </div>

          <div
            ref={stage}
            className="pm-stage"
            style={{ width: `min(100%, calc(68vh * ${w / h}))`, aspectRatio: `${w} / ${h}` }}
            onPointerMove={move}
            onPointerUp={() => setDrag(null)}
            onPointerCancel={() => setDrag(null)}
          >
            <img src={photo.url} alt="Your photo" draggable={false} />
            <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
              <polygon points={outline.map((p) => p.join(",")).join(" ")} className="pm-area" />
              {lines.map((pts, i) => (
                <polyline key={i} points={pts.map((p) => p.join(",")).join(" ")} className="pm-grid" />
              ))}
            </svg>
            {/* the same size on screen on any photo, with a finger-sized touch area */}
            {handles.map(({ id, p: [x, y], corner }) => (
              <span
                key={id}
                className={`pm-handle ${corner ? "" : "is-inner"} ${drag === id ? "is-on" : ""}`}
                style={{ left: `${(x / w) * 100}%`, top: `${(y / h) * 100}%` }}
                onPointerDown={(e) => {
                  e.preventDefault();
                  stage.current.setPointerCapture?.(e.pointerId);
                  setDrag(id);
                }}
              />
            ))}
          </div>

          <div className="it-actions">
            <button onClick={() => { setPhoto(null); setQuad(null); unwarp(); }}>Remove</button>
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
        the design. Warp bends the area: Bend curves it for a mug or bottle, and each point can be dragged. Runs on your device, no AI. Free to try; a clean download is Premium, as with your own PSD.
      </p>
    </div>
  );
}

export default PhotoMockupTool;
