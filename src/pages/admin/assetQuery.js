// The assets of a type matching Manage assets' filters, sorted: the list's
// query and Review mode's.
import { supabase } from "../../lib/supabaseClient";
import { vectorCategoryStorageValues } from "../../data/vectorCategories";
import { elementCategoryStorageValues } from "../../data/elementCategories";
import { ELEMENT_CATEGORIES } from "./elementPublish";

export const FIELDS = "id, code, ref_code, source_name, title, description, keywords, category, industry, style, license, ai_generated, editorial, price_cents, sold_at, status, thumb_key, preview_key, preview_video_key, files, created_at, batch_id, batch:upload_batches(name)";

// the assets of a type matching the filters, sorted (the list's and Review's)
export function assetQuery(type, filters, fields = FIELDS) {
  let query = supabase.from("assets").select(fields, { count: "exact" }).eq("type", type);

  // every word has to match somewhere; only letters and digits reach the
  // filter, as commas and brackets mean something to it
  filters.search
    .split(/\s+/)
    .map((word) => word.replace(/[^\p{L}\p{N}-]/gu, ""))
    .filter(Boolean)
    .forEach((word) => {
      query = query.or(
        `title.ilike.%${word}%,code.ilike.%${word}%,ref_code.ilike.%${word}%,source_name.ilike.%${word}%,keywords.cs.{${word.toLowerCase()}}`
      );
    });

  if (filters.category) {
    if (type === "logo") query = query.eq("industry", filters.category);
    else if (type === "vector") query = query.in("category", vectorCategoryStorageValues(filters.category));
    else if (type === "element" && filters.category === "graphics" && filters.kind !== "background") {
      query = query.in("category", elementCategoryStorageValues(filters.category));
    }
    else query = query.eq("category", filters.category);
  }
  // an element-only category means elements, even with "All types"
  if (type === "element" && !filters.kind && ELEMENT_CATEGORIES.includes(filters.category)) {
    query = query.neq("style", "background");
  }
  if (filters.kind === "background") query = query.eq("style", "background");
  if (filters.kind === "element") query = query.neq("style", "background");
  if (filters.batch) query = query.eq("batch_id", filters.batch);
  if (filters.license) query = query.eq("license", filters.license);
  if (filters.status) query = query.eq("status", filters.status);
  if (filters.month) {
    const [year, month] = filters.month.split("-").map(Number);
    query = query
      .gte("created_at", new Date(year, month - 1, 1).toISOString())
      .lt("created_at", new Date(year, month, 1).toISOString());
  }

  // Review mode's decisions: not reviewed yet, kept, or to become an element
  if (filters.review === "none") query = query.is("review", null);
  else if (filters.review) query = query.eq("review", filters.review);

  return filters.sort === "title"
    ? query.order("title", { ascending: true })
    : query.order("created_at", { ascending: filters.sort === "oldest" });
}

