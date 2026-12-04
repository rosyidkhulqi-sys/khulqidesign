// The Image tab (admin trial): a picture from words through Google's Gemini,
// in a style shown by one of our own AI photos (sent as the style reference)
// and in the artboard's shape. Logged with its tokens like the other AI tools.
//
// POST { prompt, style: { hint, code }, size: "16:9" }
//   -> { id, image: "data:image/png;base64,…", model, usage }
//
// The model: the best Gemini image model this key may use, found from the
// API's model list (a free key sees fewer); GEMINI_IMAGE_MODEL picks one.
import { logGeneration, newTally, reply, whoIs } from "../_shared/ai.ts";
import { aiCredits, creditRefund, creditSpend } from "../_shared/credits.ts";

const API = "https://generativelanguage.googleapis.com/v1beta";
const CDN = "https://cdn.khulqidesign.com";
const MAX_PROMPT = 600;
const SIZES = new Set(["1:1", "4:5", "3:4", "9:16", "16:9", "3:2", "4:3"]);

let chosen: string | null = null;

// OpenRouter (preferred when OPENROUTER_API_KEY is set): one key for many image
// models; OPENROUTER_IMAGE_MODEL picks one, Gemini's image model by default.
const OR_API = "https://openrouter.ai/api/v1/chat/completions";
const orModel = () => Deno.env.get("OPENROUTER_IMAGE_MODEL")?.trim() || "google/gemini-2.5-flash-image";
// deno-lint-ignore no-explicit-any
async function viaOpenRouter(key: string, parts: any[], size: string, tally: any) {
  const model = orModel();
  tally.model = model;
  const content = parts.map((p) =>
    p.inlineData ? { type: "image_url", image_url: { url: `data:${p.inlineData.mimeType};base64,${p.inlineData.data}` } } : { type: "text", text: p.text }
  );
  const res = await fetch(OR_API, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "HTTP-Referer": "https://khulqidesign.com", "X-Title": "Khulqidesign" },
    body: JSON.stringify({ model, messages: [{ role: "user", content }], modalities: ["image", "text"], image_config: { aspect_ratio: size } }),
  });
  const out = await res.json();
  if (!res.ok || out?.error) {
    const raw = JSON.stringify(out?.error ?? out).slice(0, 600);
    const status = res.ok ? out?.error?.code : res.status;
    if (status === 402) throw Object.assign(new Error(`OpenRouter: no credits left. Add credits at openrouter.ai/settings/credits. ${raw}`), { code: "needs_billing" });
    throw Object.assign(new Error(`${model}: ${status} ${raw}`), { code: status === 429 ? "rate_limited" : undefined });
  }
  tally.input = out.usage?.prompt_tokens ?? 0;
  tally.output = out.usage?.completion_tokens ?? 0;
  const msg = out.choices?.[0]?.message ?? {};
  const url = msg.images?.[0]?.image_url?.url;
  if (!url) {
    const why = out.choices?.[0]?.finish_reason ?? "no image";
    throw Object.assign(new Error(`No picture came back (${why}). ${String(msg.content ?? "").slice(0, 300)}`), {
      code: /safety|content_filter|block/i.test(why) ? "refused" : undefined,
    });
  }
  return { model, image: url as string };
}

// the image models this key can call with generateContent, best first
async function imageModel(key: string) {
  const pinned = Deno.env.get("GEMINI_IMAGE_MODEL")?.trim();
  if (pinned) return pinned;
  if (chosen) return chosen;
  const res = await fetch(`${API}/models?pageSize=200`, { headers: { "x-goog-api-key": key } });
  if (!res.ok) throw Object.assign(new Error(`model list: ${res.status} ${await res.text()}`), { code: "no_model" });
  // deno-lint-ignore no-explicit-any
  const models = ((await res.json()).models ?? []) as any[];
  const names = models
    .filter((m) => (m.supportedGenerationMethods ?? []).includes("generateContent") && /image/i.test(m.name) && !/imagen/i.test(m.name))
    .map((m) => String(m.name).replace(/^models\//, ""));
  if (!names.length) {
    throw Object.assign(new Error(`No Gemini image model is open to this key. Models seen: ${models.map((m) => m.name).join(", ")}`), { code: "no_model" });
  }
  // stable before preview, flash (cheaper) before pro, newest version first
  const score = (n: string) => (/preview|exp/i.test(n) ? 0 : 2) + (/flash/i.test(n) ? 1 : 0);
  names.sort((a, b) => score(b) - score(a) || b.localeCompare(a, "en", { numeric: true }));
  chosen = names[0];
  return chosen;
}

// one of our photos as base64, for the style reference
async function reference(code: string) {
  if (!/^KD-PH-\d{4,10}$/.test(code)) return null;
  const res = await fetch(`${CDN}/photos/${code}/thumb.jpg`);
  if (!res.ok) return null;
  const bytes = new Uint8Array(await res.arrayBuffer());
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  if (req.method === "OPTIONS") return reply({}, 200, origin);
  const started = Date.now();
  const tally = newTally();
  let who = null;
  let prompt = "";
  let spendRef: string | null = null;
  try {
    who = await whoIs(req);
    if (!who) return reply({ error: "sign_in_required" }, 401, origin);
    // admins try it free; everyone else pays credits, once AI_IMAGE_PUBLIC=1
    if (!who.isAdmin && Deno.env.get("AI_IMAGE_PUBLIC") !== "1") return reply({ error: "not_open" }, 403, origin);

    const body = await req.json();
    prompt = String(body?.prompt ?? "").trim().slice(0, MAX_PROMPT);
    if (!prompt) return reply({ error: "empty_prompt" }, 400, origin);
    const size = SIZES.has(body?.size) ? body.size : "1:1";
    const hint = String(body?.style?.hint ?? "").slice(0, 160);
    const code = String(body?.style?.code ?? "");

    // pay first, on the server's price; a retry with the same requestId pays once
    let credits: number | null = null;
    if (!who.isAdmin) {
      if (!Deno.env.get("OPENROUTER_API_KEY")) return reply({ error: "not_configured" }, 503, origin);
      const rid = String(body?.requestId ?? "");
      spendRef = `ai-image:${who.userId}:${/^[\w-]{8,64}$/.test(rid) ? rid : crypto.randomUUID()}`;
      credits = await creditSpend(who.userId, aiCredits(orModel()), "ai", spendRef, { size, prompt: prompt.slice(0, 120) });
    }

    const ref = code ? await reference(code) : null;
    const parts: unknown[] = [];
    if (ref) {
      parts.push({ inlineData: { mimeType: "image/jpeg", data: ref } });
      parts.push({ text: "Use the picture above only as a style reference: match its medium, colors, light and finish. Do not copy its subject or layout." });
    }
    parts.push({ text: `Make one picture: ${prompt}.${hint ? ` Style: ${hint}.` : ""} No text, letters, logos or watermarks unless asked.` });

    let model: string, image: string;
    const orKey = Deno.env.get("OPENROUTER_API_KEY");
    if (orKey) {
      ({ model, image } = await viaOpenRouter(orKey, parts, size, tally));
    } else {
      const key = Deno.env.get("GEMINI_API_KEY");
      if (!key) return reply({ error: "not_configured", detail: "Set OPENROUTER_API_KEY (or GEMINI_API_KEY) in the function secrets." }, 503, origin);
      model = await imageModel(key);
      tally.model = model;

      const res = await fetch(`${API}/models/${model}:generateContent`, {
        method: "POST",
        headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts }],
          generationConfig: { responseModalities: ["TEXT", "IMAGE"], imageConfig: { aspectRatio: size } },
        }),
      });
      const out = await res.json();
      if (!res.ok) {
        const raw = JSON.stringify(out?.error ?? out);
        // a free key's image quota is 0: the model needs billing on the project
        if (res.status === 429 && /free_tier[\s\S]*limit: 0/.test(raw)) {
          throw Object.assign(new Error(`${model} isn't open on Gemini's free tier. Set up billing on the Khulqidesign project in Google AI Studio, then try again.`), { code: "needs_billing" });
        }
        throw Object.assign(new Error(`${model}: ${res.status} ${raw.slice(0, 600)}`), { code: res.status === 429 ? "rate_limited" : undefined });
    }

    const u = out.usageMetadata ?? {};
    tally.input = u.promptTokenCount ?? 0;
    tally.output = (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0);
    // deno-lint-ignore no-explicit-any
    const partsOut = (out.candidates?.[0]?.content?.parts ?? []) as any[];
    const img = partsOut.find((p) => p.inlineData?.data);
    if (!img) {
      const why = out.candidates?.[0]?.finishReason ?? out.promptFeedback?.blockReason ?? "no image";
      throw Object.assign(new Error(`No picture came back (${why}). ${partsOut.map((p) => p.text ?? "").join(" ").slice(0, 300)}`), {
        code: /SAFETY|BLOCK|PROHIBITED/i.test(why) ? "refused" : undefined,
      });
    }
    image = `data:${img.inlineData.mimeType ?? "image/png"};base64,${img.inlineData.data}`;
    }

    // the picture itself isn't kept in the log (too big): the request is
    const id = await logGeneration({ user_id: who.userId, kind: "image", prompt, brief: { size, style: hint, code }, result: { model } }, tally, started);
    const usage = { model, input: tally.input, cached: 0, output: tally.output, seconds: Math.round((Date.now() - started) / 100) / 10 };
    return reply({ id, image, model, usage, credits }, 200, origin);
  } catch (e) {
    // deno-lint-ignore no-explicit-any
    const code = (e as any)?.code;
    // no picture, no charge
    if (spendRef && code !== "no_credits") await creditRefund(spendRef);
    if (code === "no_credits") return reply({ error: "no_credits" }, 402, origin);
    if (who?.isAdmin) {
      await logGeneration({ user_id: who.userId, kind: "image", prompt: prompt || "image", status: code === "refused" ? "refused" : "failed" }, tally, started);
    }
    const detail = who?.isAdmin ? String((e as Error)?.message ?? e) : undefined;
    if (code) return reply({ error: code, detail }, code === "refused" ? 422 : code === "rate_limited" || code === "needs_billing" ? 429 : 502, origin);
    return reply({ error: "failed", detail }, 500, origin);
  }
});
