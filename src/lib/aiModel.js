// The AI models, by provider, as Magnific lists them: our own local AI (free,
// on the device), Claude, and later Gemini and OpenAI. While the paid ones
// are an admin trial, the admin picks the model on the AI page and it's kept
// in this browser; Auto leaves each tool its own. Every Claude request
// carries the pick (see the functions' _shared/ai.ts: only an admin's counts).
const KEY = "kd-ai-model";

// does: what a model can make. "design": templates, layouts, text, SVG edits
// (Claude writes them); "image": new pictures from words (Claude can't make
// pixels); "tools": the picture tools (cutout, upscale), as our Local AI.
// cost and speed: relative, until credits per model are set from real cost
export const PROVIDERS = [
  {
    id: "local",
    name: "Khulqidesign",
    models: [
      {
        id: "local",
        name: "Local AI",
        desc: "Runs on your device: free, unlimited, nothing uploaded. Remove background, Upscale, Vectorize, mockups.",
        cost: "Free",
        speed: "Seconds",
        does: ["tools"],
      },
    ],
  },
  {
    id: "claude",
    name: "Claude",
    models: [
      { id: "haiku", name: "Claude Haiku", desc: "The fastest and cheapest: headlines, captions, quick layouts.", cost: "$", speed: "Fast", does: ["design"] },
      { id: "sonnet", name: "Claude Sonnet", desc: "Balanced: full templates and SVG edits at a fair cost.", cost: "$$", speed: "~30 s a template", does: ["design"] },
      { id: "opus", name: "Claude Opus", desc: "The most capable: the richest layouts, for when quality matters most.", cost: "$$$", speed: "Slower", does: ["design"] },
    ],
  },
  {
    id: "gemini",
    name: "Gemini",
    soon: true,
    models: [{ id: "gemini", name: "Gemini", desc: "Google's models for images and text.", cost: "—", speed: "—", does: ["image", "design"] }],
  },
  {
    id: "openai",
    name: "OpenAI",
    soon: true,
    models: [{ id: "openai", name: "OpenAI", desc: "OpenAI's models for images and text.", cost: "—", speed: "—", does: ["image", "design"] }],
  },
];

export const AUTO = {
  id: "auto",
  name: "Auto",
  desc: "Picks the best model for each tool: Haiku for quick text, Sonnet for designs, Local AI for pictures.",
  cost: "From free",
  speed: "Best for each tool",
};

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

export const modelById = (id) => (id === "auto" ? AUTO : PROVIDERS.flatMap((p) => p.models).find((m) => m.id === id) ?? AUTO);

// a request body with the pick, when there is one
export const withModel = (body) => {
  const m = aiModel();
  return m === "auto" ? body : { ...body, model: m };
};
