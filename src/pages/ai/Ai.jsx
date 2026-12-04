// The AI page: Khulqidesign as a stock library with AI tools on top, a
// simpler take on Magnific and Envato. Every tool starts from our own
// assets. The tools call lib/ai.js; until the AI backend is ready they are
// shown as "Coming soon" and the prompt can't be sent.
import { useEffect, useState } from "react";
import "../vectors/Vectors.css";
import "./Ai.css";
import Breadcrumb from "../../components/Breadcrumb";
import { Sparkle } from "../../components/AiSearchButton";
import { aiReady } from "../../lib/ai";
import { briefPayload, emptyBrief, generateTemplate } from "../../lib/aiTemplate";
import { supabase } from "../../lib/supabaseClient";
import { aiModel, setAiModel } from "../../lib/aiModel";
import ModelPicker from "./ModelPicker";
import { usageLine } from "../../lib/aiUsage";
import { loadFont } from "../create/shared/createFonts";
import TemplateThumb from "../../components/TemplateThumb";
import TemplateBrief from "./TemplateBrief";
import ImageBrief from "./ImageBrief";
import { IMAGE_SIZES, emptyImageBrief, generateImage } from "../../lib/aiImage";
import AnimateIcon from "./AnimateIcon";
import ImageTool from "./ImageTool";
import RecolorTool from "./RecolorTool";
import SvgAiEdit from "./SvgAiEdit";
import { keptAnimate, keptTool } from "../../lib/aiKeep";
import { MODELS, UPSCALE_MAX_SIDE, removeBackground, upscale } from "../../lib/aiLocal";
import LogoMaker from "./LogoMaker";
import PaletteTool from "./PaletteTool";
import MockupTool from "./MockupTool";
import PhotoMockupTool from "./PhotoMockupTool";
import VectorizeTool from "./VectorizeTool";
import VectorMaker from "./VectorMaker";

// tools that already work in the browser, without the AI backend
const ready = new Set(["animate", "cutout", "upscale", "edit", "palette", "mockup", "vectorize", "photo-mockup"]);
// tools reached from the prompt box's tabs, so they get no card below
const promptKinds = new Set(["logo", "image", "video", "template"]);

// in-browser image tools: free to run, no account needed
const imageTools = {
  cutout: {
    title: "Remove background",
    sub: "Cut out the subject, on your device",
    // extra: { clearEnclosed } from the "Clear enclosed areas too" button
    run: (file, onStep, option, extra) => removeBackground(file, onStep, extra),
    suffix: "no-background",
    modelMb: MODELS.cutout.mb,
    hint: "Works best on a clear subject: a product, a person, an illustration.",
  },
  upscale: {
    title: "Upscale",
    sub: "2× or 4× bigger, with AI detail",
    run: upscale,
    suffix: "upscaled",
    options: [[2, "2×"], [4, "4×"]],
    modelMb: MODELS.upscale.mb,
    hint: `Pictures larger than ${UPSCALE_MAX_SIDE} px are scaled down first; a large picture takes about a minute.`,
  },
};

const kinds = [
  ["logo", "Logo"],
  ["image", "Image"],
  ["video", "Video"],
  ["template", "Template"],
];

// a short guide per tab: what to write, and examples that fill the box
const guides = {
  logo: {
    placeholder: "Your brand name and what it does",
    examples: ["Senja, a coffee roaster", "Northline, a travel agency", "Bloom, a flower shop"],
  },
  image: {
    placeholder: "Describe the artwork",
    examples: ["A flat city park in spring", "Hand-drawn autumn leaves pattern", "Bauhaus shapes in red and blue"],
  },
  video: {
    placeholder: "Describe the motion",
    examples: ["Clouds drift slowly to the right", "Leaves fall and sway", "Gentle zoom into the scene"],
  },
  template: {
    placeholder: "Describe the design",
    examples: ["A Ramadan sale poster in green and gold", "An Instagram post for a coffee shop opening", "A school event flyer for parents"],
  },
};

// a line icon per tool, in the site's 24px / 1.8 stroke style
const glyphs = {
  animate: <><path d="M5 19c3-1 4-4 4-7s1-6 4-7" /><circle cx="17" cy="7" r="3" /><path d="M14 17h6M17 14v6" /></>,
  template: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8M8 12h5M8 16h3" /></>,
  logo: <><circle cx="12" cy="9" r="5" /><path d="M5 20h14M8 16.5h8" /></>,
  video: <><rect x="3" y="6" width="13" height="12" rx="2" /><path d="M16 10l5-3v10l-5-3z" /></>,
  image: <><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="2" /><path d="M21 16l-5-5-9 9" /></>,
  edit: <><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M13.5 6.5l4 4" /></>,
  cutout: <><circle cx="12" cy="9" r="4" /><path d="M5 21c1-4 4-6 7-6s6 2 7 6" /><path d="M3 3l3 3M21 3l-3 3" /></>,
  upscale: <><path d="M4 14v6h6M20 10V4h-6" /><path d="M4 20l7-7M20 4l-7 7" /></>,
  // the same pen as Create's Pen tool (shared/CreateIcons toolPen): the nib pointing up over a curve with its anchors
  vector: <><path d="M5.5 15.5C8 19.5 16 19.5 18.5 15.5" /><rect x="2.5" y="13.5" width="3" height="3" rx="0.6" /><rect x="18.5" y="13.5" width="3" height="3" rx="0.6" /><path d="M9.6 13h4.8l1.8-5.2L12 2.5 7.8 7.8z" /><path d="M12 2.5v4.3" /><circle cx="12" cy="8.2" r="1.2" /></>,
  vectorize: <><path d="M4 20c4-1 6-6 8-10s4-6 8-6" /><rect x="2.5" y="18.5" width="3" height="3" rx="0.5" /><rect x="18.5" y="2.5" width="3" height="3" rx="0.5" /><circle cx="12" cy="11" r="1.6" /></>,
  "photo-mockup": <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M8 9l7-1 1 7-7 1z" /><circle cx="8" cy="9" r="0.9" /><circle cx="15" cy="8" r="0.9" /><circle cx="16" cy="15" r="0.9" /><circle cx="9" cy="16" r="0.9" /></>,
  mockup: <><rect x="4" y="3" width="16" height="18" rx="2" /><rect x="8" y="7" width="8" height="8" rx="1" /><path d="M8 18h8" /></>,
  palette: <><path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.6-.9 1.2-1.8l-.4-.9c-.5-1 .2-2.3 1.4-2.3H17a4 4 0 0 0 4-4c0-5-4-9-9-9z" /><circle cx="7.5" cy="11" r="1.2" /><circle cx="10.5" cy="7" r="1.2" /><circle cx="15" cy="7.5" r="1.2" /></>,
};

const tools = [
  ["logo", "Make a logo", "A name, what the brand does and a style: logos from our own symbols and fonts, ready to edit in Create.", ["Icons", "Logos"]],
  ["animate", "Animate an icon", "Turn an icon into a Lottie, GIF, MP4 or animated SVG, right in your browser.", ["Icons"]],
  ["template", "Template from text", "Describe a post or poster; AI fills one of our templates with your words and colors.", ["Templates"]],
  ["video", "Image to video", "Bring a vector or still frame to life as a short clip.", ["Vectors", "Footage"]],
  ["image", "Generate an image", "New pictures in the styles of our AI photo library: photo, flat, retro, 3D and more.", ["Photos"]],
  ["edit", "Edit an image", "Recolor a picture: click a color, choose a new one. Free, on your device. Swapping parts and extending come next.", ["Vectors", "Your pictures"]],
  ["cutout", "Remove background", "Cut the subject out of a photo or illustration. Free, on your device.", ["Your pictures"]],
  ["upscale", "Upscale", "Enlarge a picture 2× or 4× without losing sharpness. Free, on your device.", ["Your pictures"]],
  ["vector", "Make a vector", "Describe it and AI draws an editable vector (SVG), ready for Create. AI and EPS downloads come next.", ["Vectors"]],
  ["vectorize", "Vectorize", "Turn a sketch, logo or flat picture into an SVG you can edit, in 2 to 16 colors. Free, on your device.", ["Your pictures"]],
  ["mockup", "Mockup from image", "Drop your design, pick a mockup: it opens in Create with your design already on it.", ["Mockups", "Your pictures"]],
  ["photo-mockup", "Photo to mockup", "Your own photo becomes a mockup: mark the surface's four corners, then put any design on it. No AI, on your device.", ["Your pictures"]],
  ["palette", "Palette from image", "The main colors of any picture, ready to copy as HEX or save as a palette card. Free, on your device.", ["Your pictures"]],
];

function Glyph({ name }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
         strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {glyphs[name]}
    </svg>
  );
}

// animateIcon: set when "Animate" was clicked on an icon's detail view; the
// studio then opens straight away with that icon
// openInCreate(template): opens a design in Create as a new project
function Ai({ setPage, user = null, animateIcon = null, openInCreate }) {
  // the Logos page can open the logo maker straight away
  const [kind, setKind] = useState(() => {
    try {
      const asked = sessionStorage.getItem("kd-ai-kind");
      sessionStorage.removeItem("kd-ai-kind");
      return asked || "image";
    } catch {
      return "image";
    }
  });
  const [prompt, setPrompt] = useState("");
  // Template from text is on for admins while it's being tried out
  const [isAdmin, setIsAdmin] = useState(false);
  // admins only: the Claude model every Claude tool uses while they try it
  const [model, setModel] = useState(aiModel);
  // the picture tools run on Local AI (Auto picks it too)
  const [toolModel, setToolModel] = useState("local");
  const pickModel = (m) => {
    setAiModel(m);
    setModel(m);
  };
  // { busy } while Claude designs, then { template, usage } or { error }
  const [made, setMade] = useState(null);
  const [brief, setBrief] = useState(emptyBrief);
  // the Image tab: style and artboard size, ready for the image models
  const [imageBrief, setImageBrief] = useState(emptyImageBrief);
  // the Image tab's model (Gemini only for now; Auto picks it)
  const [imageModel, setImageModel] = useState("auto");
  // Edit an image: Recolor for everyone; AI edit (SVG) for admins
  const [editMode, setEditMode] = useState("recolor");

  useEffect(() => {
    if (!user) return;
    let alive = true;
    supabase.rpc("is_admin").then(({ data }) => alive && setIsAdmin(data === true));
    return () => {
      alive = false;
    };
  }, [user]);

  const templateOpen = isAdmin && kind === "template";
  // the logo maker: an admin prototype for now
  const logoOpen = isAdmin && kind === "logo";
  // Image: Gemini makes the picture, an admin trial
  const imageOpen = isAdmin && kind === "image";
  const canGenerate = (aiReady || templateOpen || imageOpen) && prompt.trim() && !made?.busy;

  const generate = async (e) => {
    e.preventDefault();
    if (!(templateOpen || imageOpen) || !prompt.trim() || made?.busy) return;
    setMade({ busy: true, kind });
    try {
      if (imageOpen) {
        const { image, usage, id } = await generateImage(prompt.trim(), imageBrief);
        const size = IMAGE_SIZES.find((z) => z.id === imageBrief.size) ?? IMAGE_SIZES[0];
        setMade({ picture: { src: image, w: size.w, h: size.h, title: prompt.trim().slice(0, 60) }, usage, id });
        return;
      }
      const result = await generateTemplate(prompt.trim(), briefPayload(brief));
      // the preview needs the design's fonts, as Create does
      await Promise.all(
        [...new Set(result.template.scene.elements.map((el) => el.font).filter(Boolean))].map(loadFont)
      );
      setMade(result);
    } catch (err) {
      setMade({ error: err.message });
    }
  };
  // the tool open in full, or null for the overview
  // a result kept while the visitor logged in reopens its tool
  const [tool, setTool] = useState(animateIcon ? "animate" : keptTool() ?? (keptAnimate() ? "animate" : null));
  // a photo handed from Mockup from image to Photo to mockup
  const [photoFile, setPhotoFile] = useState(null);

  if (imageTools[tool]) {
    const t = imageTools[tool];
    return (
      <section className="vectors-page ai-page">
        <div className="library-head">
          <Breadcrumb setPage={setPage} parent={{ label: "AI", onClick: () => setTool(null) }} current={t.title} />
          <h1>
            {t.title} <span className="library-count">{t.sub}</span>
          </h1>
        </div>
        <ImageTool key={tool} tool={tool} run={t.run} suffix={t.suffix} options={t.options} modelMb={t.modelMb} hint={t.hint}
                   user={user}
                   picker={isAdmin ? <ModelPicker value={toolModel} onChange={setToolModel} task="tools" up /> : null} />
      </section>
    );
  }

  if (tool === "edit") {
    return (
      <section className="vectors-page ai-page">
        <div className="library-head">
          <Breadcrumb setPage={setPage} parent={{ label: "AI", onClick: () => setTool(null) }} current="Edit an image" />
          <h1>
            Edit an image <span className="library-count">Recolor, on your device</span>
          </h1>
        </div>
        {/* admins also try step two: Claude edits an SVG */}
        {isAdmin && (
          <div className="ed-modes" role="tablist">
            <button role="tab" aria-selected={editMode === "recolor"} className={editMode === "recolor" ? "active" : ""} onClick={() => setEditMode("recolor")}>Recolor</button>
            <button role="tab" aria-selected={editMode === "ai"} className={editMode === "ai" ? "active" : ""} onClick={() => setEditMode("ai")}>AI edit (SVG)<small>ADMIN</small></button>
          </div>
        )}
        {isAdmin && editMode === "ai" ? <SvgAiEdit /> : <RecolorTool user={user} />}
      </section>
    );
  }

  if (tool === "vector" && isAdmin) {
    return (
      <section className="vectors-page ai-page">
        <div className="library-head">
          <Breadcrumb setPage={setPage} parent={{ label: "AI", onClick: () => setTool(null) }} current="Make a vector" />
          <h1>
            Make a vector <span className="library-count">From words to editable SVG</span>
          </h1>
        </div>
        <VectorMaker onOpenInCreate={openInCreate} />
      </section>
    );
  }

  if (tool === "vectorize") {
    return (
      <section className="vectors-page ai-page">
        <div className="library-head">
          <Breadcrumb setPage={setPage} parent={{ label: "AI", onClick: () => setTool(null) }} current="Vectorize" />
          <h1>
            Vectorize <span className="library-count">Picture to SVG, on your device</span>
          </h1>
        </div>
        <VectorizeTool user={user} onOpenInCreate={openInCreate} />
      </section>
    );
  }

  if (tool === "photo-mockup") {
    return (
      <section className="vectors-page ai-page">
        <div className="library-head">
          <Breadcrumb setPage={setPage} parent={{ label: "AI", onClick: () => setTool(null) }} current="Photo to mockup" />
          <h1>
            Photo to mockup <span className="library-count">Your photo, four corners, any design</span>
          </h1>
        </div>
        <PhotoMockupTool onOpen={openInCreate} initialFile={photoFile} />
      </section>
    );
  }

  if (tool === "mockup") {
    return (
      <section className="vectors-page ai-page">
        <div className="library-head">
          <Breadcrumb setPage={setPage} parent={{ label: "AI", onClick: () => setTool(null) }} current="Mockup from image" />
          <h1>
            Mockup from image <span className="library-count">Your design on our mockups</span>
          </h1>
        </div>
        <MockupTool onOpen={openInCreate} onUsePhoto={(file) => { setPhotoFile(file); setTool("photo-mockup"); window.scrollTo(0, 0); }} />
      </section>
    );
  }

  if (tool === "palette") {
    return (
      <section className="vectors-page ai-page">
        <div className="library-head">
          <Breadcrumb setPage={setPage} parent={{ label: "AI", onClick: () => setTool(null) }} current="Palette from image" />
          <h1>
            Palette from image <span className="library-count">Colors you can copy, on your device</span>
          </h1>
        </div>
        <PaletteTool user={user} />
      </section>
    );
  }

  if (tool === "animate") {
    return (
      <section className="vectors-page ai-page">
        <div className="library-head">
          <Breadcrumb setPage={setPage} parent={{ label: "AI", onClick: () => setTool(null) }} current="Animate an icon" />
          <h1>
            Animate an icon <span className="library-count">Motion presets, live preview</span>
          </h1>
        </div>
        <AnimateIcon initialIcon={animateIcon} user={user} setPage={setPage} />
      </section>
    );
  }

  return (
    <section className="vectors-page ai-page">
      <div className="library-head">
        <Breadcrumb setPage={setPage} current="AI" />
        <h1>
          Khulqidesign AI <span className="library-count">Create from our library</span>
        </h1>
      </div>

      {/* one prompt for every tool, as on Magnific */}
      <form className="ai-prompt" onSubmit={generate}>
        <div className="ai-kinds" role="radiogroup" aria-label="What to create">
          {kinds.map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={kind === id}
              className={kind === id ? "active" : ""}
              onClick={() => setKind(id)}
            >
              {label}
            </button>
          ))}
        </div>
        {/* what the chosen tab makes, in one line */}
        <p className="ai-kind-text">{tools.find(([id]) => id === kind)?.[2]}</p>
        {logoOpen && <LogoMaker onOpen={openInCreate} />}
        {!logoOpen && <div className="ai-prompt-row">
          <Sparkle size={20} />
          {/* grows with the words, so a long prompt stays readable; Enter
              generates, Shift+Enter starts a new line */}
          <textarea
            rows={1}
            value={prompt}
            ref={(el) => { if (el) { el.style.height = "auto"; el.style.height = `${el.scrollHeight}px`; } }}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
            placeholder={guides[kind]?.placeholder ?? guides.template.placeholder}
            aria-label="Describe what you want to create"
          />
          {/* admins: the AI model, as Magnific's picker (paid models are their trial) */}
          {isAdmin && (kind === "image"
            ? <ModelPicker value={imageModel} onChange={setImageModel} task="image" />
            : <ModelPicker value={model} onChange={pickModel} task={kind === "video" ? "image" : "design"} />)}
          <button type="submit" className="ai-generate" disabled={!canGenerate}>
            {made?.busy ? "Designing…" : "Generate"}
          </button>
        </div>}
        {/* a guide for a first try: an example fills the box, ready to edit */}
        {!logoOpen && guides[kind] && (
          <div className="ai-examples">
            <span>Try</span>
            {guides[kind].examples.map((x) => (
              <button key={x} type="button" onClick={() => setPrompt(x)}>{x}</button>
            ))}
          </div>
        )}
        {templateOpen && <TemplateBrief brief={brief} onChange={setBrief} />}
        {isAdmin && kind === "image" && <ImageBrief brief={imageBrief} onChange={setImageBrief} />}
        {templateOpen && !made && (
          <p className="ai-note">
            <span className="ai-soon ai-trial">Admin trial</span>
            Claude designs an editable template from your words. It takes about half a minute.
          </p>
        )}
        {!aiReady && !templateOpen && !logoOpen && !imageOpen && (
          <p className="ai-note">
            <span className="ai-soon">Coming soon</span>
            AI tools open once your account and credits are live.
          </p>
        )}
      </form>

      {/* the design Claude made: look first, then open it in Create */}
      {made && (
        <div className="ai-result" aria-live="polite">
          {made.busy && (
            <div className="ai-result-wait">
              <span className="ai-spinner" aria-hidden="true" />
              {made.kind === "image" ? "Making your picture…" : "Designing your template…"}
            </div>
          )}
          {made.error && <p className="ai-result-error" role="alert">{made.error}</p>}
          {made.picture && (
            <>
              <div className="ai-result-preview" style={{ aspectRatio: `${made.picture.w} / ${made.picture.h}` }}>
                <img className="ai-result-img" src={made.picture.src} alt={made.picture.title} />
              </div>
              <div className="ai-result-side">
                <strong>{made.picture.title}</strong>
                <span className="ai-result-meta">{made.picture.w} × {made.picture.h} px · made by Gemini · AI-generated</span>
                <button
                  className="ai-generate"
                  onClick={() => {
                    if (made.id) supabase.rpc("mark_generation_opened", { generation: made.id }).then(() => {});
                    const { src, w, h, title } = made.picture;
                    openInCreate?.({ title, scene: { w, h, bg: "#ffffff", elements: [{ type: "image", src, x: 0, y: 0, w, h }] } });
                  }}
                >
                  Open in Create
                </button>
                <a className="ai-again" href={made.picture.src} download={`${made.picture.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "picture"}.png`}>
                  Download
                </a>
                <button className="ai-again" onClick={generate}>Generate again</button>
                {made.usage && <span className="ai-result-meta">{usageLine(made.usage)}</span>}
              </div>
            </>
          )}
          {made.template && (
            <>
              <div
                className="ai-result-preview"
                style={{ aspectRatio: `${made.template.scene.w} / ${made.template.scene.h}` }}
              >
                <TemplateThumb scene={made.template.scene} />
              </div>
              <div className="ai-result-side">
                <strong>{made.template.title}</strong>
                <span className="ai-result-meta">
                  {made.template.scene.w} × {made.template.scene.h} px · {made.template.scene.elements.length} parts, all editable
                </span>
                <button
                  className="ai-generate"
                  onClick={() => {
                    // logged as used: the designs people keep are the ones to learn from
                    if (made.id) supabase.rpc("mark_generation_opened", { generation: made.id }).then(() => {});
                    openInCreate?.(made.template);
                  }}
                >
                  Open in Create
                </button>
                <button className="ai-again" onClick={generate}>Generate again</button>
                {made.usage && (
                  <span className="ai-result-meta">
                    {usageLine(made.usage)}
                  </span>
                )}
                {made.checks?.found?.length > 0 && (
                  <span className="ai-result-meta">
                    Layout check: {made.checks.found.length} issue{made.checks.found.length > 1 ? "s" : ""} found
                    {made.checks.fixed ? `, ${made.checks.left.length} left after the fix` : ", not fixed"}
                  </span>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* every tool lives in one place: the prompt box above makes things
          from words (Logo, Image, Video, Template); these cards are the
          tools that work on an icon or a picture, so nothing shows twice */}
      <p className="ai-section">More AI tools</p>
      <div className="ai-tools">
        {tools.filter(([id]) => !promptKinds.has(id)).map(([id, name, text, from]) => {
          // Make a vector runs on Claude: open to admins while it's tried
          const open = ready.has(id) || (id === "vector" && isAdmin);
          const body = (
            <>
              <span className="ai-tool-icon"><Glyph name={id} /></span>
              <strong>{name}</strong>
              {open ? (
                <span className="ai-soon ai-try">Try it</span>
              ) : (
                !aiReady && <span className="ai-soon">Coming soon</span>
              )}
              <p>{text}</p>
              <span className="ai-from">Uses {from.join(" · ")}</span>
            </>
          );
          // tools that work now open; the rest are a description for now
          return open ? (
            <button key={id} className="ai-tool is-open" onClick={() => { setTool(id); window.scrollTo(0, 0); }}>
              {body}
            </button>
          ) : (
            <div key={id} className="ai-tool">{body}</div>
          );
        })}
      </div>

      <p className="ai-foot">
        Every tool starts from the Khulqidesign library, so results match our styles and come
        with a clear license.
      </p>
      {/* open-source models: their licenses ask for this notice */}
      <p className="ai-foot ai-credits">
        Remove background uses Silueta, based on U²-Net (Apache License 2.0). Upscale uses
        Real-ESRGAN general x4v3, © 2021 Xintao Wang (BSD 3-Clause License).
      </p>
    </section>
  );
}

export default Ai;
