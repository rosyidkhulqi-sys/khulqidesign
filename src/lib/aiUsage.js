// What an AI result used, shown in real tokens (not dollars): the model, the
// tokens in and out, the time. Later our own credits will even out the
// models' prices; the dollar cost stays in the ai_generations log.
const modelName = (m = "") =>
  m.split(" > ").map((x) => x.replace(/claude-|-\d+-\d+$/g, "").replace(/\b\w/g, (c) => c.toUpperCase())).join(" > ");

export function usageLine(u) {
  if (!u) return "";
  const input = (u.input ?? 0) + (u.cached ?? 0);
  const total = input + (u.output ?? 0);
  return `${modelName(u.model)} · ${total.toLocaleString("en-US")} tokens (${input.toLocaleString("en-US")} in, ${(u.output ?? 0).toLocaleString("en-US")} out) · ${u.seconds} s${u.passes > 1 ? " · 2 passes" : ""}`;
}
