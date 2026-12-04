// The Claude model an admin tries the AI tools with (Auto, Haiku, Sonnet,
// Opus), picked on the AI page and kept in this browser. Auto leaves each
// tool its own model. Every Claude request carries it (see the functions'
// _shared/ai.ts: only an admin's pick counts).
const KEY = "kd-ai-model";
export const AI_MODELS = [["auto", "Auto"], ["haiku", "Haiku"], ["sonnet", "Sonnet"], ["opus", "Opus"]];

export function aiModel() {
  try {
    const m = localStorage.getItem(KEY);
    return AI_MODELS.some(([id]) => id === m) ? m : "auto";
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

// a request body with the pick, when there is one
export const withModel = (body) => {
  const m = aiModel();
  return m === "auto" ? body : { ...body, model: m };
};
