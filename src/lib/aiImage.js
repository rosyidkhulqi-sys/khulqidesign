// The Image tab's choices (pages/ai/ImageBrief.jsx): styles shown by our own
// AI pictures, which will go to the image model as style references, and the
// artboard sizes. For the image models to come (Gemini, OpenAI).

// code: the library picture that shows the style (and will be its reference;
// all are JPG or PNG, as the image models make: a vector look, not an SVG);
// hint: words the style adds to the prompt
export const IMAGE_STYLES = [
  { id: "auto", label: "Auto", hint: "" },
  { id: "photo", label: "Photo", code: "KD-PH-1631213", hint: "photorealistic photograph, natural light" },
  { id: "people", label: "People", code: "KD-PH-5598524", hint: "realistic photo of people, natural skin and light, candid" },
  { id: "cartoon", label: "Cartoon", code: "KD-PH-1090815", hint: "cute cartoon illustration in vector style, bold outlines, flat colors" },
  { id: "flat", label: "Flat", code: "KD-PH-1683437", hint: "flat vector illustration, clean shapes" },
  { id: "retro", label: "Retro", code: "KD-PH-7145921", hint: "vintage retro print, grain, muted colors" },
  { id: "3d", label: "3D", code: "KD-PH-3537319", hint: "3D render, soft studio light" },
  { id: "watercolor", label: "Watercolor", code: "KD-PH-1270906", hint: "watercolor painting on paper" },
  { id: "line", label: "Line art", code: "KD-PH-4538148", hint: "botanical line drawing, ink on cream paper" },
  { id: "abstract", label: "Abstract", code: "KD-PH-4423834", hint: "abstract flowing gradient shapes" },
  { id: "neon", label: "Neon", code: "KD-PH-1870084", hint: "futuristic neon glow, dark background" },
];

// the artboard: a shape and its size in pixels (long side 1536, as image
// models make them)
export const IMAGE_SIZES = [
  { id: "1:1", w: 1024, h: 1024 },
  { id: "4:5", w: 1024, h: 1280 },
  { id: "3:4", w: 1152, h: 1536 },
  { id: "9:16", w: 864, h: 1536 },
  { id: "16:9", w: 1536, h: 864 },
  { id: "3:2", w: 1536, h: 1024 },
  { id: "4:3", w: 1536, h: 1152 },
];

export const emptyImageBrief = { style: "auto", size: "1:1" };

// ---------------------------------------------------------- generating

const MESSAGES = {
  sign_in_required: "Log in to generate a picture.",
  not_open: "Image generation is only open to admins while it's tried out.",
  empty_prompt: "Describe the picture first.",
  refused: "This picture can't be made. Try describing it differently.",
  rate_limited: "Too many pictures at once on this plan. Wait a minute and try again.",
};

// Gemini makes the picture (ai-image function): the prompt, the style's
// words and reference photo, the artboard's shape.
// -> { id, image (data URL), model, usage }
export async function generateImage(prompt, brief) {
  const { supabase } = await import("./supabaseClient");
  const style = IMAGE_STYLES.find((s) => s.id === brief.style) ?? IMAGE_STYLES[0];
  const { data, error } = await supabase.functions.invoke("ai-image", {
    body: { prompt, size: brief.size, style: { hint: style.hint, code: style.code ?? "" } },
  });
  if (error) {
    let code, detail;
    try {
      ({ error: code, detail } = await error.context.json());
    } catch {
      /* not a JSON body */
    }
    // detail only ever reaches admins
    throw new Error(detail ?? MESSAGES[code] ?? "The picture couldn't be made. Please try again.");
  }
  return data;
}
