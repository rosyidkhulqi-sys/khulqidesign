// Make a vector (admin trial): describe it, and Claude draws an editable
// vector (SVG) through ai-create's element mode, with the model picked
// beside Generate. The result opens in Create, every shape editable, or
// downloads as SVG; AI and EPS downloads come later. The Image tab stays for
// pixel pictures (Gemini, OpenAI), as Gemini and Leonardo do them.
import { useState } from "react";
import { Sparkle } from "../../components/AiSearchButton";
import { createElement } from "../../lib/aiCreate";
import { aiModel, setAiModel } from "../../lib/aiModel";
import { usageLine } from "../../lib/aiUsage";
import { supabase } from "../../lib/supabaseClient";
import ModelPicker from "./ModelPicker";

const EXAMPLES = ["A flat city park in spring", "A coffee cup with steam, line art", "A rocket in Bauhaus shapes"];

// the vector as a new square design in Create, centred in its own shape on white
function artScene({ svg, title }) {
  const vb = (new DOMParser().parseFromString(svg, "image/svg+xml").querySelector("svg")?.getAttribute("viewBox") || "0 0 512 512")
    .split(/[\s,]+/).map(Number);
  const side = 1080;
  const fit = 880 / Math.max(vb[2] || 1, vb[3] || 1);
  const w = Math.round((vb[2] || 1) * fit);
  const h = Math.round((vb[3] || 1) * fit);
  return {
    title,
    scene: { w: side, h: side, bg: "#ffffff", elements: [{ type: "svg", svg, x: (side - w) / 2, y: (side - h) / 2, w, h }] },
  };
}

function VectorMaker({ onOpenInCreate }) {
  const [prompt, setPrompt] = useState("");
  const [model, setModel] = useState(aiModel);
  // { busy } while drawing, then { art, usage, id } or { error }
  const [made, setMade] = useState(null);

  const pickModel = (m) => {
    setAiModel(m);
    setModel(m);
  };

  const generate = async (e) => {
    e?.preventDefault();
    if (!prompt.trim() || made?.busy) return;
    setMade({ busy: true });
    try {
      const { svg, title, usage, id } = await createElement(prompt.trim());
      setMade({ art: { svg, title }, usage, id });
    } catch (err) {
      setMade({ error: err.message });
    }
  };

  const download = () => {
    const url = URL.createObjectURL(new Blob([made.art.svg], { type: "image/svg+xml" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${made.art.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "vector"}.svg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  return (
    <>
      <form className="ai-prompt" onSubmit={generate}>
        <div className="ai-prompt-row">
          <Sparkle size={20} />
          <input
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Describe the vector"
            aria-label="Describe the vector"
          />
          <ModelPicker value={model} onChange={pickModel} task="vector" />
          <button type="submit" className="ai-generate" disabled={!prompt.trim() || made?.busy}>
            {made?.busy ? "Drawing…" : "Generate"}
          </button>
        </div>
        <div className="ai-examples">
          <span>Try</span>
          {EXAMPLES.map((x) => (
            <button key={x} type="button" onClick={() => setPrompt(x)}>{x}</button>
          ))}
        </div>
        {!made && (
          <p className="ai-note">
            <span className="ai-soon ai-trial">Admin trial</span>
            Claude draws an editable vector (SVG). AI and EPS downloads come next.
          </p>
        )}
      </form>

      {made && (
        <div className="ai-result" aria-live="polite">
          {made.busy && (
            <div className="ai-result-wait">
              <span className="ai-spinner" aria-hidden="true" />
              Drawing your vector…
            </div>
          )}
          {made.error && <p className="ai-result-error" role="alert">{made.error}</p>}
          {made.art && (
            <>
              <div className="ai-result-preview ai-result-art">
                <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(made.art.svg)}`} alt={made.art.title} />
              </div>
              <div className="ai-result-side">
                <strong>{made.art.title}</strong>
                <span className="ai-result-meta">Vector (SVG), every shape editable</span>
                <button
                  className="ai-generate"
                  onClick={() => {
                    if (made.id) supabase.rpc("mark_generation_opened", { generation: made.id }).then(() => {});
                    onOpenInCreate?.(artScene(made.art));
                  }}
                >
                  Open in Create
                </button>
                <button className="ai-again" onClick={download}>Download SVG</button>
                <button className="ai-again" onClick={generate}>Generate again</button>
                {made.usage && <span className="ai-result-meta">{usageLine(made.usage)}</span>}
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
}

export default VectorMaker;
