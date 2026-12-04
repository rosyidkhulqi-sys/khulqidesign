// Vectorize: a picture (a sketch, a logo, flat artwork) becomes an SVG of
// flat color shapes, as Vectorizer.ai and Illustrator's Image Trace do. Pick
// how many colors and how much detail; the result shows beside the picture,
// opens in Create as editable shapes, or downloads as SVG (an account needed,
// as with the other tools; the picture and result are kept while the visitor
// logs in). Line art keeps only black lines on a transparent background, for
// sketches, signatures and hand-drawn logos. Runs on this device: free,
// nothing uploaded.
import { useEffect, useRef, useState } from "react";
import "./ImageTool.css";
import Art from "./Art";
import { askLogin } from "../../lib/authGate";
import { forgetResult, keepResult, restoreResult } from "../../lib/aiKeep";
import ToolSlider from "./ToolSlider";
import { SIMPLIFY_DEFAULT, SMOOTH_DEFAULT, pictureData, pointsOf, vectorize } from "../../lib/vectorize";

const ACCEPT = "image/png,image/jpeg,image/webp";
const COLORS = [[2, "2"], [4, "4"], [8, "8"], [16, "16"], ["line", "Line art"]];
const WEIGHTS = [["light", "Light"], ["regular", "Regular"], ["bold", "Bold"]];
const DETAILS = [["simple", "Simple"], ["balanced", "Balanced"], ["fine", "Fine"]];

function VectorizeTool({ user, onOpenInCreate }) {
  const [file, setFile] = useState(null);
  const [before, setBefore] = useState(null);
  const [pixels, setPixels] = useState(null);
  const [colors, setColors] = useState(8);
  const [detail, setDetail] = useState("balanced");
  const [weight, setWeight] = useState("regular");
  const [simplify, setSimplify] = useState(SIMPLIFY_DEFAULT);
  const [smooth, setSmooth] = useState(SMOOTH_DEFAULT);
  const [svg, setSvg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [dragging, setDragging] = useState(false);
  const input = useRef(null);

  useEffect(() => () => before && URL.revokeObjectURL(before), [before]);

  const open = async (f, kept = null) => {
    setError(null);
    setSvg(null);
    setFile(f);
    setBefore(URL.createObjectURL(f));
    if (kept) {
      setColors(kept.colors);
      setDetail(kept.detail);
      if (kept.weight) setWeight(kept.weight);
      if (kept.simplify != null) setSimplify(kept.simplify);
      if (kept.smooth != null) setSmooth(kept.smooth);
    }
    try {
      setPixels(await pictureData(f));
    } catch {
      setError("This picture couldn't be read. Try a PNG, JPG or WebP.");
    }
  };

  // back from logging in to download: the same picture and choices
  useEffect(() => {
    restoreResult("vectorize").then((k) => k && open(k.file, k.option));
  }, []);

  // traced again a moment after the colors or detail change
  useEffect(() => {
    if (!pixels) return;
    let alive = true;
    const timer = setTimeout(() => {
      setBusy(true);
      vectorize(pixels, { colors, detail, weight, simplify, smooth })
        .then((out) => alive && setSvg(out))
        .catch((e) => alive && setError(e.message))
        .finally(() => alive && setBusy(false));
    }, 150);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [pixels, colors, detail, weight, simplify, smooth]);

  const pick = (list) => {
    const f = [...list].find((x) => /^image\/(png|jpeg|webp)$/.test(x.type));
    if (!f) {
      setError("Choose a PNG, JPG or WebP picture.");
      return;
    }
    open(f);
  };

  const clear = () => {
    forgetResult();
    setFile(null);
    setBefore(null);
    setPixels(null);
    setSvg(null);
    setError(null);
  };

  const base = () => file.name.replace(/\.[^.]+$/, "");

  const download = async () => {
    const blob = new Blob([svg], { type: "image/svg+xml" });
    if (!user) {
      await keepResult("vectorize", file, blob, { colors, detail, weight, simplify, smooth });
      askLogin("result");
      return;
    }
    const url = URL.createObjectURL(blob);
    forgetResult();
    const a = document.createElement("a");
    a.href = url;
    a.download = `${base()}-vector.svg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  // a new design in Create the picture's shape, the vector filling it
  const editInCreate = () => {
    const w = 1080;
    const h = Math.round((w * pixels.color.height) / pixels.color.width);
    onOpenInCreate?.({
      title: `${base()} vector`,
      scene: { w, h, bg: "#ffffff", elements: [{ type: "svg", svg, x: 0, y: 0, w, h }] },
    });
  };

  const line = colors === "line";
  // the preview carries the picture's size, so its shape is known on load
  const traced = pixels && (line ? pixels.line : pixels.color);
  const sized = svg && traced ? svg.replace("<svg ", `<svg width="${traced.width}" height="${traced.height}" `) : svg;
  const svgUrl = sized ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sized)}` : null;
  const kb = svg ? Math.max(1, Math.round(svg.length / 1024)) : 0;

  return (
    <div className="it">
      {!file ? (
        <div
          className={`it-drop ${dragging ? "is-over" : ""}`}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); pick(e.dataTransfer.files); }}
        >
          <strong>Drop a picture here</strong>
          <span>A sketch, logo or flat artwork works best: PNG, JPG or WebP. It&apos;s traced on this device and never uploaded.</span>
          <button onClick={() => input.current?.click()}>Choose a picture</button>
        </div>
      ) : (
        <>
          <div className="vz-options">
            {/* the choices on the left, the sliders on the right */}
            <div className="vz-row">
            <div className="pl-count" role="radiogroup" aria-label="Colors">
              <span className="rc-label">Colors</span>
              {COLORS.map(([n, label]) => (
                <button key={n} role="radio" aria-checked={colors === n} className={colors === n ? "active" : ""} onClick={() => setColors(n)}>
                  {label}
                </button>
              ))}
            </div>
            {line && (
              <div className="pl-count" role="radiogroup" aria-label="Lines">
                <span className="rc-label">Lines</span>
                {WEIGHTS.map(([id, label]) => (
                  <button key={id} role="radio" aria-checked={weight === id} className={weight === id ? "active" : ""} onClick={() => setWeight(id)}
                          title={id === "bold" ? "Faint pencil lines count too" : id === "light" ? "Only strong lines: leaves out a notebook's ruled lines and faint marks" : undefined}>
                    {label}
                  </button>
                ))}
              </div>
            )}
            <div className="pl-count" role="radiogroup" aria-label="Detail">
              <span className="rc-label">Detail</span>
              {DETAILS.map(([id, label]) => (
                <button key={id} role="radio" aria-checked={detail === id} className={detail === id ? "active" : ""} onClick={() => setDetail(id)}>
                  {label}
                </button>
              ))}
            </div>
            </div>
            <div className="vz-row">
            <ToolSlider
              label="Smooth"
              min={0}
              max={100}
              value={smooth}
              onChange={setSmooth}
              start={{ icon: "angular", title: "Minimum smoothing: the lines as drawn", value: 0 }}
              end={{ icon: "wave", title: "Maximum smoothing: wobbles become clean curves", value: 100 }}
              auto={{ icon: "autoSmooth", title: "Auto: a light smoothing", value: SMOOTH_DEFAULT }}
            />
            <ToolSlider
              label="Simplify"
              min={0}
              max={100}
              value={simplify}
              onChange={setSimplify}
              start={{ icon: "manyPoints", title: "Every point: the shape exactly as traced", value: 0 }}
              end={{ icon: "fewPoints", title: "Fewest points: a lighter file, easy to edit", value: 100 }}
              auto={{ icon: "autoPoints", title: "Auto: a balance of points and precision", value: SIMPLIFY_DEFAULT }}
            />
            </div>
          </div>

          <div className="it-compare">
            <figure>
              <figcaption>Picture</figcaption>
              <div className="it-frame"><Art src={before} alt="Your picture" /></div>
            </figure>
            <figure>
              <figcaption>Vector{svg && !busy ? ` · ${kb} KB SVG · ${pointsOf(svg).toLocaleString("en-US")} points` : ""}</figcaption>
              {/* line art is see-through: the checkerboard shows it */}
              <div className="it-frame">
                {svgUrl && <Art src={svgUrl} alt="Vector result" checker={line} style={busy ? { opacity: 0.4 } : undefined} />}
                {busy && <span className="it-wait">Tracing…</span>}
              </div>
            </figure>
          </div>

          <div className="it-actions">
            <button onClick={clear} title="Remove this picture and start again">Remove</button>
            <button onClick={() => input.current?.click()}>Choose another</button>
            <button onClick={editInCreate} disabled={!svg || busy}>Edit in Create</button>
            <button className="it-primary" onClick={download} disabled={!svg || busy}>Download SVG</button>
          </div>
        </>
      )}

      <input ref={input} type="file" accept={ACCEPT} hidden
             onChange={(e) => { pick(e.target.files); e.target.value = ""; }} />

      {error && <p className="it-error">{error}</p>}

      <p className="it-note">
        Fewer colors and Simple make clean, simple shapes (logos, icons); more colors and Fine keep detail
        (illustrations). Line art keeps just the black lines, on a transparent background: for sketches,
        signatures and hand-drawn logos; on lined paper, choose Light to leave the ruled lines out. Photos turn into a poster-like look. Runs on your device, free and unlimited.
      </p>
    </div>
  );
}

export default VectorizeTool;
