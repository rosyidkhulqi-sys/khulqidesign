// Palette from image: pick a picture, get its main colors as a palette, as
// Adobe Color and Coolors do. Click a color to copy its HEX, or copy them
// all; the palette downloads as a PNG card (an account needed, as with the
// other tools; the picture is kept while the visitor logs in). Runs on this
// device with the same color reading as Recolor: free, nothing uploaded.
import { useEffect, useMemo, useRef, useState } from "react";
import "./ImageTool.css";
import Art from "./Art";
import { askLogin } from "../../lib/authGate";
import { forgetResult, keepResult, restoreResult } from "../../lib/aiKeep";
import { hexOf, paletteOf, scaledCanvas } from "../../lib/recolor";

const ACCEPT = "image/png,image/jpeg,image/webp";
const COUNTS = [4, 5, 6, 8];

// light colors get dark text on their swatch, dark ones white
const textOn = ([r, g, b]) => (0.299 * r + 0.587 * g + 0.114 * b > 150 ? "#0b0b0c" : "#ffffff");

// the palette as a PNG card: one band per color with its HEX under it
async function paletteCard(colors) {
  const w = 1600;
  const h = 900;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  const band = w / colors.length;
  colors.forEach((col, i) => {
    ctx.fillStyle = hexOf(col.rgb);
    ctx.fillRect(i * band, 0, band + 1, 720);
    ctx.fillStyle = "#141414";
    ctx.font = "600 34px DM Sans, sans-serif";
    ctx.fillText(hexOf(col.rgb).toUpperCase(), i * band + 32, 790);
    ctx.fillStyle = "#77736b";
    ctx.font = "400 24px DM Sans, sans-serif";
    ctx.fillText(`RGB ${col.rgb.map(Math.round).join(", ")}`, i * band + 32, 836);
  });
  return new Promise((resolve) => c.toBlob(resolve, "image/png"));
}

function PaletteTool({ user }) {
  const [file, setFile] = useState(null);
  const [before, setBefore] = useState(null);
  const [canvas, setCanvas] = useState(null);
  const [count, setCount] = useState(5);
  const [copied, setCopied] = useState(null);
  const [error, setError] = useState(null);
  const [dragging, setDragging] = useState(false);
  const input = useRef(null);

  useEffect(() => () => before && URL.revokeObjectURL(before), [before]);

  const open = async (f, kept = null) => {
    setError(null);
    setFile(f);
    setBefore(URL.createObjectURL(f));
    if (kept) setCount(kept);
    try {
      setCanvas(await scaledCanvas(f, 1200));
    } catch {
      setError("This picture couldn't be read. Try a PNG, JPG or WebP.");
    }
  };

  // back from logging in to download: the same picture and count
  useEffect(() => {
    restoreResult("palette").then((k) => k && open(k.file, k.option));
  }, []);

  // most used first, as many as asked for
  const colors = useMemo(() => (canvas ? paletteOf(canvas, count).slice(0, count) : []), [canvas, count]);

  const pick = (list) => {
    const f = [...list].find((x) => /^image\/(png|jpeg|webp)$/.test(x.type));
    if (!f) {
      setError("Choose a PNG, JPG or WebP picture.");
      return;
    }
    open(f);
  };

  const copy = async (text, what) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setTimeout(() => setCopied((c) => (c === what ? null : c)), 1400);
    } catch {
      setError("Couldn't copy. Select the code and copy it by hand.");
    }
  };

  const clear = () => {
    forgetResult();
    setFile(null);
    setBefore(null);
    setCanvas(null);
    setError(null);
  };

  const download = async () => {
    if (!user) {
      await keepResult("palette", file, file, count);
      askLogin("result");
      return;
    }
    const blob = await paletteCard(colors);
    const url = URL.createObjectURL(blob);
    forgetResult();
    const a = document.createElement("a");
    a.href = url;
    a.download = `${file.name.replace(/\.[^.]+$/, "")}-palette.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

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
          <span>PNG, JPG or WebP. Its colors are read on this device and never uploaded.</span>
          <button onClick={() => input.current?.click()}>Choose a picture</button>
        </div>
      ) : (
        <>
          <div className="pl-layout">
            <div className="it-frame"><Art src={before} alt="Your picture" /></div>
            <div className="pl-side">
              <div className="pl-count" role="radiogroup" aria-label="How many colors">
                <span className="rc-label">Colors</span>
                {COUNTS.map((n) => (
                  <button key={n} role="radio" aria-checked={count === n} className={count === n ? "active" : ""} onClick={() => setCount(n)}>
                    {n}
                  </button>
                ))}
              </div>
              <div className="pl-swatches">
                {colors.map((c) => {
                  const hex = hexOf(c.rgb).toUpperCase();
                  return (
                    <button key={hex} className="pl-swatch" style={{ background: hex, color: textOn(c.rgb) }}
                            onClick={() => copy(hex, hex)} title={`Copy ${hex} · ${Math.round(c.share * 100)}% of the picture`}>
                      <span>{copied === hex ? "Copied" : hex}</span>
                    </button>
                  );
                })}
                {canvas && !colors.length && <p className="it-wait">No colors found in this picture.</p>}
              </div>
            </div>
          </div>

          <div className="it-actions">
            <button onClick={clear} title="Remove this picture and start again">Remove</button>
            <button onClick={() => input.current?.click()}>Choose another</button>
            <button onClick={() => copy(colors.map((c) => hexOf(c.rgb).toUpperCase()).join(", "), "all")} disabled={!colors.length}>
              {copied === "all" ? "Copied" : "Copy all HEX"}
            </button>
            <button className="it-primary" onClick={download} disabled={!colors.length}>Download PNG</button>
          </div>
        </>
      )}

      <input ref={input} type="file" accept={ACCEPT} hidden
             onChange={(e) => { pick(e.target.files); e.target.value = ""; }} />

      {error && <p className="it-error">{error}</p>}

      <p className="it-note">
        The picture&apos;s main colors, most used first. Click one to copy its HEX. Runs on your device, free
        and unlimited.
      </p>
    </div>
  );
}

export default PaletteTool;
