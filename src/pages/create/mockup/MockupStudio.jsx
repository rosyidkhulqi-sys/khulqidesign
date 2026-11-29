// The Mockup Studio: a mockup with each design area (a bottle's label, a
// cup's sleeve, a card) filled from an upload or a page of the design, drawn
// live as Photoshop would (src/lib/mockupRender.js). Add to page puts the
// result on the canvas as a picture that remembers its designs, so a
// double-click opens it here again; Download saves it at full size.
//
// mockup: { code, title, premium }; designs: saved pictures per design area
// (data URLs, or null for the sample); pages and board: the design, for "Use
// page"; onAdd(picture, designs, areas, { newPage }); onKeep(designs) on
// close and add, so the mockup opens with them next time; onClose; user:
// who's signed in (downloads ask to sign in first, as everywhere);
// canPremium: a Premium account, whose download has the clean scene.
import { useEffect, useMemo, useRef, useState } from "react";
import { loadKit, renderMockup } from "../../../lib/mockupRender";
import { mockupKitUrl } from "../../../data/mockupKits";
import { askLogin } from "../../../lib/authGate";
import { signMockupBase } from "../../../lib/r2";
import { pageImage } from "./pageImage";
import Icon from "../shared/CreateIcons";
import { loadImage, makeCanvas } from "./imageTools";


// where a picture sits in its design area: size in % of fitting whole
// (100), and an offset in % of the area from the center
const PLACED = { s: 100, x: 0, y: 0 };

// a picture placed in a design area of the given shape: fitted whole and
// centered at 100%, then sized and moved, so a logo on a clear background
// sits on the surface itself
function fitted(img, [w, h], { s: size = 100, x = 0, y = 0 } = PLACED) {
  const c = makeCanvas(w, h);
  const s = Math.min(w / img.width, h / img.height) * (size / 100);
  const dw = img.width * s;
  const dh = img.height * s;
  c.getContext("2d").drawImage(img, (w - dw) / 2 + (x / 100) * w, (h - dh) / 2 + (y / 100) * h, dw, dh);
  return c;
}

// a saved design: { src, s, x, y }, or an older plain data URL
const savedOf = (d) => (typeof d === "string" ? { src: d, ...PLACED } : d);

// a canvas as a smaller data URL, for keeping in the design
function shrink(canvas, maxSide, type = "image/webp", quality = 0.9) {
  const s = Math.min(1, maxSide / Math.max(canvas.width, canvas.height));
  const c = makeCanvas(canvas.width * s, canvas.height * s);
  c.getContext("2d").drawImage(canvas, 0, 0, c.width, c.height);
  return c.toDataURL(type, quality);
}

// fill: a picture (data URL) put on every design area when the Studio opens
// ("Put on a mockup" from the dock: the selected logo or the open page)
export default function MockupStudio({ mockup, designs: savedDesigns = [], fill = null, pages = [], board, onAdd, onClose, onKeep, user, canPremium = false, editing = false }) {
  const [kit, setKit] = useState(null);
  const [error, setError] = useState(null);
  // per design area: the picture put on it (null for the mockup's sample),
  // and where it sits (size and offset)
  const [sources, setSources] = useState([]);
  const [placed, setPlaced] = useState([]);
  const designs = useMemo(
    () => (kit ? sources.map((src, n) => (src ? fitted(src, kit.kit.designs[n].content, placed[n]) : null)) : []),
    [kit, sources, placed],
  );
  const [busy, setBusy] = useState(null);
  const preview = useRef(null);
  const fileFor = useRef(null);
  const input = useRef(null);

  // the kit, then any designs this mockup already had
  useEffect(() => {
    let alive = true;
    loadKit(mockupKitUrl(mockup.code), loadImage, makeCanvas)
      .then(async (loaded) => {
        const filler = fill ? await loadImage(fill).catch(() => null) : null;
        const saved = loaded.kit.designs.map((_, n) => (filler ? null : savedDesigns[n] ? savedOf(savedDesigns[n]) : null));
        const restored = await Promise.all(saved.map((d) => (filler || (d ? loadImage(d.src).catch(() => null) : null))));
        if (!alive) return;
        setKit(loaded);
        setSources(restored);
        setPlaced(saved.map((d) => (d ? { s: d.s ?? 100, x: d.x ?? 0, y: d.y ?? 0 } : { ...PLACED })));
      })
      .catch((e) => alive && setError(e.message || "This mockup couldn't be opened."));
    return () => { alive = false; };
    // opened once per mockup
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mockup.code]);

  // drawn again whenever a design changes
  useEffect(() => {
    if (!kit || !preview.current) return;
    const out = renderMockup({ kit: kit.kit, images: kit.images, designs, makeCanvas });
    const c = preview.current;
    c.width = out.width;
    c.height = out.height;
    c.getContext("2d").drawImage(out, 0, 0);
  }, [kit, designs]);

  // a new picture on area n starts fitted whole and centered
  const setDesign = (n, picture) => {
    setSources((list) => Object.assign([...list], { [n]: picture }));
    setPlaced((list) => Object.assign([...list], { [n]: { ...PLACED } }));
  };
  const place = (n, change) => setPlaced((list) => Object.assign([...list], { [n]: { ...(list[n] ?? PLACED), ...change } }));

  const upload = (n) => {
    fileFor.current = n;
    input.current?.click();
  };
  const onFile = (file) => {
    const n = fileFor.current;
    if (!file || n == null) return;
    const url = URL.createObjectURL(file);
    loadImage(url)
      .then((img) => setDesign(n, img))
      .catch((e) => setError(e.message))
      .finally(() => URL.revokeObjectURL(url));
  };
  // withBackground false: only what's on the page (a logo, a text), so it sits
  // on the surface as if printed; true: the whole page, as a full label
  const fillFromPage = async (n, index, withBackground) => {
    setBusy("Drawing the page");
    try {
      const img = await loadImage(await pageImage(pages[index], board, 2500, { background: withBackground }));
      setDesign(n, img);
    } catch (e) {
      setError(e.message || "That page couldn't be drawn.");
    }
    setBusy(null);
  };

  const finished = () => renderMockup({ kit: kit.kit, images: kit.images, designs, makeCanvas });
  // the designs as saved pictures with their placing (null for a sample),
  // kept small
  const snapshot = () => sources.map((src, n) => (src ? { src: shrink(src, 1200), ...(placed[n] ?? PLACED) } : null));
  // closing keeps the designs for the next time this mockup is opened
  const close = () => {
    if (sources.some(Boolean)) onKeep?.(snapshot());
    onClose();
  };

  // newPage: on a page of its own; otherwise this page (or, when editing a
  // mockup already on the page, in its place)
  const add = (newPage = false) => {
    const out = finished();
    // kept small: designs live in this browser until projects move to accounts
    const saved = snapshot();
    onKeep?.(saved);
    onAdd(shrink(out, 1600, "image/jpeg", 0.88), saved, kit.kit.designs.map((d) => d.name), { newPage });
  };

  // a Premium mockup's kit shows a watermarked scene; a Premium account's
  // download is drawn on the clean one instead (a free account's keeps the
  // watermark, as a draft)
  const download = async () => {
    if (!user) {
      askLogin("download");
      return;
    }
    let images = kit.images;
    if (mockup.premium && canPremium) {
      setBusy("Preparing the clean picture");
      try {
        const { url } = await signMockupBase(mockup.code);
        images = { ...kit.images, base: await loadImage(url) };
      } catch (e) {
        setError(e.message === "daily_limit" ? "You've reached today's download limit." : e.message || "The clean picture couldn't be fetched. Try again.");
        setBusy(null);
        return;
      }
      setBusy(null);
    }
    const a = document.createElement("a");
    a.href = renderMockup({ kit: kit.kit, images, designs, makeCanvas }).toDataURL("image/jpeg", 0.92);
    a.download = `${mockup.code}-${mockup.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}.jpg`;
    a.click();
  };

  return (
    <div className="create-modal-overlay" onClick={(e) => e.target === e.currentTarget && close()}>
      <div className="create-modal ms-studio" role="dialog" aria-label={`Mockup: ${mockup.title}`}>
        <div className="ms-head">
          <h2>{mockup.title}</h2>
          <button className="ms-close" onClick={close} aria-label="Close"><Icon name="close" size={18} /></button>
        </div>
        {error && <p className="ms-error" role="alert">{error}</p>}
        <div className="ms-body">
          <div className="ms-preview">
            {kit ? <canvas ref={preview} aria-label="Mockup preview" /> : <span className="ms-wait">Opening the mockup…</span>}
          </div>
          {kit && (
            <aside className="ms-side">
              <p className="cp-label">Design areas</p>
              {kit.kit.designs.map((d, n) => (
                <div key={d.name} className="ms-slot">
                  <div className="ms-slot-head">
                    <strong>{d.name}</strong>
                    <span>{Math.round(d.content[0])} × {Math.round(d.content[1])}</span>
                  </div>
                  <div className="ms-slot-actions">
                    <button type="button" onClick={() => upload(n)}>Upload</button>
                    {pages.length > 0 && (
                      <select value="" aria-label={`Use a page for ${d.name}`}
                              onChange={(e) => {
                                if (e.target.value === "") return;
                                const [i, bg] = e.target.value.split(":");
                                fillFromPage(n, Number(i), bg === "bg");
                              }}>
                        <option value="">Use page…</option>
                        {pages.map((_, i) => (
                          <optgroup key={i} label={`Page ${i + 1}`}>
                            <option value={`${i}:clear`}>Page {i + 1}, no background</option>
                            <option value={`${i}:bg`}>Page {i + 1}, with background</option>
                          </optgroup>
                        ))}
                      </select>
                    )}
                    {sources[n] && <button type="button" onClick={() => setDesign(n, null)} title="Back to the sample">Reset</button>}
                  </div>
                  {/* size and place on the surface, as Placeit and Mockey offer */}
                  {sources[n] && (
                    <div className="ms-place">
                      {[["s", "Size", 25, 200, "%"], ["x", "Left · right", -50, 50, ""], ["y", "Up · down", -50, 50, ""]].map(([key, label, min, max, unit]) => (
                        <label key={key} className="cs-range-control">
                          <span>{label}</span>
                          <input type="range" min={min} max={max} step="1" value={placed[n]?.[key] ?? PLACED[key]}
                                 onChange={(e) => place(n, { [key]: Number(e.target.value) })}
                                 onDoubleClick={() => place(n, { [key]: PLACED[key] })} />
                          <output>{placed[n]?.[key] ?? PLACED[key]}{unit}</output>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              {busy && <p className="cp-hint">{busy}…</p>}
              <p className="cp-hint">Tip: "no background" prints just the logo or text on the surface; "with background" fills the area with the whole page. A page the size shown fits its area exactly.</p>
              <div className="ms-actions">
                {editing ? (
                  <button type="button" className="ms-primary" onClick={() => add()}>Update</button>
                ) : (
                  <button type="button" className="ms-primary" onClick={() => add(true)}>Add as new page</button>
                )}
                <button type="button" onClick={download}>Download</button>
              </div>
              {!editing && (
                <button type="button" className="ms-link" onClick={() => add(false)}>Add to this page instead</button>
              )}
            </aside>
          )}
        </div>
        <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden
               onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />
      </div>
    </div>
  );
}
