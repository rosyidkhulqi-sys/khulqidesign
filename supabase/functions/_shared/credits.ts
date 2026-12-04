// Khulqidesign credits: the one place that says what things cost.
// Everything that spends or sells credits reads from here, on the server only;
// the browser may show these numbers but never decides them.
//
// 1 credit = $0.01. One wallet for AI and asset downloads.
// Rule for AI: credits ≈ real cost × 2, rounded up, so payment fees
// (OpenRouter top-up ~16%, Dodo ~5%) and failed tries never make a loss.
// Local AI tools run on the user's device and cost nothing: not listed here.
// Draft agreed 2026-12-04; change the numbers here, nowhere else.
import { db } from "./dodo.ts";

export const CREDIT_USD = 0.01;

// what a generative AI action costs, by the model that runs it
export const AI_COST: Record<string, { credits: number; realUsd: number }> = {
  "google/gemini-2.5-flash-image": { credits: 8, realUsd: 0.04 },
};

// what one asset download costs for a buyer without Premium
export const ASSET_COST = {
  icon: 20, // one icon; a whole set is ICON_SET
  icon_set: 100,
  vector: 100,
  photo: 100,
  footage_hd: 300,
  footage_4k: 500,
} as const;

// an extended license costs this many times the standard one
export const EXTENDED_FACTOR = 5;

// the packs sold through Dodo: price in USD cents -> credits granted
export const PACKS = {
  starter: { cents: 500, credits: 500 },
  plus: { cents: 1000, credits: 1100 },
  pro: { cents: 2500, credits: 3000 },
} as const;

// bought credits last a year; they don't expire monthly
export const CREDIT_LIFE_DAYS = 365;

export type AssetKind = keyof typeof ASSET_COST;

export function aiCredits(model: string) {
  const row = AI_COST[model];
  // an unpriced model must never run for free by mistake
  if (!row) throw Object.assign(new Error(`No credit price set for ${model}`), { code: "unpriced" });
  return row.credits;
}

export function assetCredits(kind: AssetKind, extended = false) {
  const base = ASSET_COST[kind];
  if (!base) throw Object.assign(new Error(`No credit price set for ${kind}`), { code: "unpriced" });
  return extended ? base * EXTENDED_FACTOR : base;
}

// a check run by scripts/check-credits: every AI price keeps at least the 2x margin
export function marginProblems() {
  return Object.entries(AI_COST)
    .filter(([, r]) => r.credits * CREDIT_USD < r.realUsd * 2)
    .map(([m, r]) => `${m}: charges $${(r.credits * CREDIT_USD).toFixed(2)}, costs $${r.realUsd}`);
}

// --- moving credits: through the database functions, as the service role ---

async function rpc(name: string, args: Record<string, unknown>) {
  const res = await db(`rpc/${name}`, { method: "POST", body: JSON.stringify(args) });
  const text = await res.text();
  if (!res.ok) {
    if (text.includes("insufficient_credits")) throw Object.assign(new Error("Not enough credits."), { code: "no_credits" });
    throw new Error(`${name}: ${res.status} ${text.slice(0, 300)}`);
  }
  return JSON.parse(text);
}

export const creditBalance = (user: string): Promise<number> => rpc("credit_balance", { p_user: user });

// takes the credits or throws code "no_credits"; ref makes a retry count once
export const creditSpend = (user: string, amount: number, reason: "ai" | "download", ref: string, detail?: unknown): Promise<number> =>
  rpc("credit_spend", { p_user: user, p_amount: amount, p_reason: reason, p_ref: ref, p_detail: detail ?? null });

// gives a failed spend back; never throws (a refund must not hide the error)
export const creditRefund = (ref: string) => rpc("credit_refund", { p_ref: ref }).catch(() => false);
