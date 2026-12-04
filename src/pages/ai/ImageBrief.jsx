// The Image tab's choices before generating, as Leonardo and Magnific set
// them: a style, each shown by one of our own AI pictures (the picture will
// go to the image model as its style reference), and the artboard's shape
// and size. The image models (Gemini, OpenAI) come later; the choices are
// ready for them.
import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import { publicUrl } from "../../lib/r2";
import { IMAGE_SIZES, IMAGE_STYLES } from "../../lib/aiImage";

function Ratio({ w, h }) {
  const s = 14 / Math.max(w, h);
  return <span className="tb-ratio" style={{ width: Math.round(w * s), height: Math.round(h * s) }} />;
}

function ImageBrief({ brief, onChange }) {
  const set = (patch) => onChange({ ...brief, ...patch });
  const [thumbs, setThumbs] = useState({});

  // the style pictures, from the library
  useEffect(() => {
    let alive = true;
    const codes = IMAGE_STYLES.map((s) => s.code).filter(Boolean);
    supabase.from("assets").select("code, thumb_key").in("code", codes).eq("status", "published")
      .then(({ data }) => alive && setThumbs(Object.fromEntries((data ?? []).map((r) => [r.code, publicUrl(r.thumb_key)]))));
    return () => {
      alive = false;
    };
  }, []);

  return (
    <div className="tb">
      <div className="tb-row">
        <span className="tb-label">Style</span>
        <div className="ib-styles" role="radiogroup" aria-label="Style">
          {IMAGE_STYLES.map((s) => (
            <button
              type="button"
              key={s.id}
              role="radio"
              aria-checked={brief.style === s.id}
              className={`ib-style ${brief.style === s.id ? "active" : ""}`}
              onClick={() => set({ style: s.id })}
              title={s.hint || "The model picks a style from your words"}
            >
              <span className="ib-thumb">
                {s.code && thumbs[s.code] ? <img src={thumbs[s.code]} alt="" loading="lazy" /> : <span className="ib-auto">✦</span>}
              </span>
              {s.label}
            </button>
          ))}
        </div>
      </div>

      <div className="tb-row">
        <span className="tb-label">Size</span>
        <div className="tb-chips" role="radiogroup" aria-label="Size">
          {IMAGE_SIZES.map((z) => (
            <button
              type="button"
              key={z.id}
              role="radio"
              aria-checked={brief.size === z.id}
              className={brief.size === z.id ? "active" : ""}
              onClick={() => set({ size: z.id })}
              title={`${z.w} × ${z.h} px`}
            >
              <Ratio w={z.w} h={z.h} /> {z.id}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export default ImageBrief;
