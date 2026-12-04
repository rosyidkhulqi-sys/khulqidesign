// The AI models, by provider, as Magnific lists them: our own local AI (free,
// on the device), Claude, and later Gemini and OpenAI. While the paid ones
// are an admin trial, the admin picks the model on the AI page and it's kept
// in this browser; Auto leaves each tool its own. Every Claude request
// carries the pick (see the functions' _shared/ai.ts: only an admin's counts).
const KEY = "kd-ai-model";

// does: what a model can make. "design": templates, layouts, text, SVG edits
// (Claude writes them); "vector": vector artwork drawn as SVG (Claude draws
// it); "image": new pixel pictures from words (Claude can't make pixels);
// "tools": the picture tools (cutout, upscale), as our Local AI.
// cost: real tokens a typical job uses (measured in ai_generations: a
// template ~3k, a headline set ~100). Tokens are about the same on every
// Claude model; their price per token differs, and our credits will even
// that out later. speed: as measured
export const PROVIDERS = [
  {
    id: "local",
    name: "Khulqidesign",
    models: [
      {
        id: "local",
        name: "Local AI",
        desc: "Runs on your device: free, unlimited, nothing uploaded. Remove background, Upscale, Vectorize, mockups.",
        cost: "Free · no tokens",
        speed: "Seconds",
        does: ["tools"],
      },
    ],
  },
  {
    id: "claude",
    name: "Claude",
    models: [
      { id: "haiku", name: "Claude Haiku", desc: "The fastest and cheapest: headlines, captions, quick layouts.", cost: "~3k tokens", speed: "Fast", does: ["design", "vector"] },
      { id: "sonnet", name: "Claude Sonnet", desc: "Balanced: full templates and SVG edits at a fair cost.", cost: "~3k tokens", speed: "~30 s a template", does: ["design", "vector"] },
      { id: "opus", name: "Claude Opus", desc: "The most capable: the richest layouts, for when quality matters most.", cost: "~3k tokens", speed: "Slower", does: ["design", "vector"] },
    ],
  },
  {
    id: "gemini",
    name: "Gemini",
    models: [
      {
        id: "gemini",
        name: "Gemini image",
        desc: "Google's image model: photos, illustrations and more, in the style you pick (admin trial).",
        cost: "~1.3k tokens a picture",
        speed: "~10–20 s",
        does: ["image"],
      },
    ],
  },
  {
    id: "openai",
    name: "OpenAI",
    soon: true,
    models: [{ id: "openai", name: "OpenAI", desc: "OpenAI's models for images and text.", cost: "—", speed: "—", does: ["image", "design", "vector"] }],
  },
];

// Auto, said plainly per task: which model it runs and what that costs, so
// nobody is told "from free" where a paid model does the work.
// uses: the short name shown on the button and the row
const AUTOS = {
  design: {
    uses: "Sonnet",
    desc: "Runs Claude Sonnet for designs and Claude Haiku for quick text (headlines, captions). Every result shows the model that ran and the tokens it used.",
    cost: "~3k tokens",
    speed: "~30 s a template",
  },
  vector: {
    uses: "Sonnet",
    desc: "Runs Claude Sonnet, which draws vector artwork (SVG) you can edit: flat illustrations, not photos.",
    cost: "~2k tokens",
    speed: "~20 s",
  },
  tools: {
    uses: "Local AI",
    desc: "Runs Local AI: free, on your device, nothing uploaded.",
    cost: "Free · no tokens",
    speed: "Seconds",
  },
  image: {
    uses: "Gemini",
    desc: "Runs Gemini's image model, with the style's picture from our library as its reference. Claude can't make images.",
    cost: "~1.3k tokens a picture",
    speed: "~10–20 s",
  },
};
export const autoFor = (task) => ({ id: "auto", name: "Auto", ...(AUTOS[task] ?? AUTOS.design) });

// the models a request can name
const CHOOSABLE = ["auto", "haiku", "sonnet", "opus"];

export function aiModel() {
  try {
    const m = localStorage.getItem(KEY);
    return CHOOSABLE.includes(m) ? m : "auto";
  } catch {
    return "auto";
  }
}

export function setAiModel(m) {
  try {
    localStorage.setItem(KEY, m);
  } catch {
    /* private mode: Auto */
  }
}

export const modelById = (id, task) =>
  (id === "auto" ? null : PROVIDERS.flatMap((p) => p.models).find((m) => m.id === id)) ?? autoFor(task);

// a request body with the pick, when there is one
export const withModel = (body) => {
  const m = aiModel();
  return m === "auto" ? body : { ...body, model: m };
};
