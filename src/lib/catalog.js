// Published assets from Supabase, shaped for use by the library pages.
import { supabase } from "./supabaseClient";
import { publicUrl } from "./r2";
import { normalizeVectorCategory } from "../data/vectorCategories";
import { normalizeElementCategory } from "../data/elementCategories";

const orientationOf = (w, h) => (w === h ? "square" : w > h ? "landscape" : "portrait");
const mb = (bytes) => (bytes ? `${(bytes / 1_000_000).toFixed(1)} MB` : "");

export async function fetchPublished(type) {
  const { data, error } = await supabase
    .from("assets")
    .select("*")
    .eq("type", type)
    .eq("status", "published")
    .order("published_at", { ascending: false })
    .limit(500);
  if (error) throw error;
  return data ?? [];
}

// a database row as a part for the Create editor: an element or a background
export function toCreatePart(row) {
  const file = row.files[0];
  return {
    id: row.code,
    url: publicUrl(file.key),
    thumb: publicUrl(row.thumb_key),
    type: file.format.toLowerCase(),
    kind: row.style === "background" ? "background" : "element",
    category: row.style === "background" ? row.category || "other" : normalizeElementCategory(row.category),
    name: row.title,
    keywords: row.keywords ?? [],
    premium: row.license !== "free",
  };
}

// ---- Create's elements, read from the database page by page, so the library
// can hold tens of thousands without the editor loading them all (as on
// Canva and MiriCanvas). Backgrounds are elements with style "background".
const notBackground = (q) => q.or("style.is.null,style.neq.background");

// the newest elements for the overview, and every background (a short list)
export async function fetchCreateParts(newest = 200) {
  const base = () => supabase.from("assets").select("*").eq("type", "element").eq("status", "published")
    .order("published_at", { ascending: false });
  const [elements, backgrounds] = await Promise.all([
    notBackground(base()).limit(newest),
    base().eq("style", "background").limit(500),
  ]);
  if (elements.error) throw elements.error;
  if (backgrounds.error) throw backgrounds.error;
  return [...(elements.data ?? []), ...(backgrounds.data ?? [])].map(toCreatePart);
}

// how many elements each stored category holds, counted by the database
export async function countCreateCategories(categories) {
  const counts = await Promise.all(categories.map(async ([id, stored]) => {
    const { count } = await notBackground(
      supabase.from("assets").select("id", { count: "exact", head: true }).eq("type", "element").eq("status", "published")
    ).in("category", stored);
    return [id, count ?? 0];
  }));
  return Object.fromEntries(counts);
}

// one page of elements: a category's (stored values), a search's, or both
export async function fetchCreatePage({ text = "", kindWords = [], stored = null, backgrounds = false, page = 1, perPage = 60 }) {
  const { rows, total } = await searchCatalog("element", {
    text,
    kindWords,
    sort: "newest",
    page,
    perPage,
    narrow: (q) => {
      const kind = backgrounds ? q.eq("style", "background") : notBackground(q);
      return stored ? kind.in("category", stored) : kind;
    },
  });
  return { parts: rows.map(toCreatePart), total };
}

// particular elements by code (a "Recently used" item older than the overview)
export async function fetchCreatePartsByCode(codes) {
  if (!codes.length) return [];
  const { data, error } = await supabase.from("assets").select("*").eq("type", "element").eq("status", "published").in("code", codes);
  if (error) throw error;
  return (data ?? []).map(toCreatePart);
}

// ---- the Photos library inside Create: one upload, used in two places (as
// Canva and Adobe Express use their own stock). The preview (2800 px) goes on
// the page; a free one has no watermark. A Premium one goes on with its
// watermarked preview, as a Premium item: tried freely, downloaded with Premium.
export function toCreatePhoto(row) {
  return {
    id: row.code,
    url: publicUrl(row.preview_key),
    thumb: publicUrl(row.thumb_key),
    type: "image",
    kind: "photo",
    category: row.category || "other",
    name: row.title,
    keywords: row.keywords ?? [],
    premium: row.license !== "free",
    // which file a Premium account's export swaps the preview for (a
    // vector's JPG, not its EPS)
    stock: { asset: row.id, format: row.type === "vector" ? "JPG" : row.files?.[0]?.format ?? "JPG" },
  };
}

// one page of photos, free ones first; a search's, a category's, or all
export async function fetchCreatePhotos({ text = "", kindWords = [], category = null, page = 1, perPage = 60 } = {}) {
  const { rows, total } = await searchCatalog("photo", {
    text,
    kindWords,
    page,
    perPage,
    narrow: (q) => (category ? q.eq("category", category) : q).order("license", { ascending: true }),
  });
  return { parts: rows.map(toCreatePhoto), total };
}

// Create's Background tab: the Photos library's Backgrounds & Textures and the
// vector backgrounds ticked "Use in Create", free ones first
export async function fetchCreateBackgrounds({ page = 1, perPage = 60 } = {}) {
  const from = (page - 1) * perPage;
  const { data, count, error } = await supabase
    .from("assets")
    .select("*", { count: "exact" })
    .eq("status", "published")
    .or("and(type.eq.photo,category.eq.backgrounds),and(type.eq.vector,use_in_create.is.true)")
    .order("license", { ascending: true })
    .order("downloads", { ascending: false })
    .order("published_at", { ascending: false })
    .range(from, from + perPage - 1);
  if (error) throw error;
  return { parts: (data ?? []).map(toCreatePhoto), total: count ?? 0 };
}

// One page of a library, searched and filtered by the database, so a library
// of any size stays fast. Every word must match the start of a word in the
// title, keywords or the file's own title and description, in any order;
// words that only name the kind of asset ("vector") are left out.
//   narrow(query): adds the page's own filters
export async function searchCatalog(type, { text = "", kindWords = [], narrow, sort = "popular", page = 1, perPage = 24 } = {}) {
  let query = supabase.from("assets").select("*", { count: "exact" }).eq("type", type).eq("status", "published");
  const words = text
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/[^\p{L}\p{N}]/gu, ""))
    .filter((w) => w && !kindWords.includes(w));
  if (words.length) query = query.textSearch("search", words.map((w) => `${w}:*`).join(" & "), { config: "simple" });
  if (narrow) query = narrow(query);
  query = sort === "popular"
    ? query.order("downloads", { ascending: false }).order("published_at", { ascending: false })
    : query.order("published_at", { ascending: false });
  const from = (page - 1) * perPage;
  const { data, count, error } = await query.range(from, from + perPage - 1);
  if (error) throw error;
  return { rows: data ?? [], total: count ?? 0 };
}

// a database row as a Vectors page item
export function toVector(row) {
  const file = (format) => row.files.find((f) => f.format === format);
  const eps = file("EPS");
  const jpg = file("JPG");
  const artboard = [row.width || jpg?.width || 1, row.height || jpg?.height || 1];
  return {
    // numeric and growing, so "Newest" sorts by publish time
    id: Date.parse(row.published_at || row.created_at),
    dbId: row.id,
    code: row.code,
    title: row.title,
    searchText: `${row.long_title ?? ""} ${row.description ?? ""}`.toLowerCase(),
    category: normalizeVectorCategory(row.category),
    license: row.license,
    image: publicUrl(row.thumb_key),
    preview: [jpg?.width || artboard[0], jpg?.height || artboard[1]],
    previewImage: publicUrl(row.preview_key),
    // originals live in the private bucket; signed download links come next
    sources: {
      EPS: { url: null, size: mb(eps?.bytes) },
      JPG: { url: null, size: mb(jpg?.bytes) },
    },
    files: row.files.map((f) => f.format),
    format: "EPS",
    artboard,
    orientation: row.orientation || orientationOf(artboard[0], artboard[1]),
    downloads: row.downloads,
    keywords: row.keywords ?? [],
    ai: Boolean(row.ai_generated),
  };
}

// a photo or mockup row as a library item: the first file is the one sold
// (a full-size JPG, a layered PSD); the picture is its own shape
export function toStock(row) {
  const main = row.files[0] ?? {};
  const size = [row.width || main.width || 1, row.height || main.height || 1];
  return {
    id: Date.parse(row.published_at || row.created_at),
    dbId: row.id,
    code: row.code,
    title: row.title,
    searchText: `${row.long_title ?? ""} ${row.description ?? ""}`.toLowerCase(),
    category: row.category || "other",
    license: row.license,
    image: publicUrl(row.thumb_key),
    previewImage: publicUrl(row.preview_key),
    files: row.files,
    format: main.format ?? "JPG",
    // a PNG with see-through parts: shown on a checkerboard. One that covers
    // its whole frame (an AI picture) gets a JPEG preview, and no checkerboard
    transparent: main.format === "PNG" && !/\.jpe?g$/i.test(row.preview_key ?? ""),
    artboard: size,
    orientation: row.orientation || orientationOf(size[0], size[1]),
    downloads: row.downloads,
    keywords: row.keywords ?? [],
    bytes: mb(main.bytes),
    // made with generative AI: labeled on the site
    ai: Boolean(row.ai_generated),
    // editorial use only: articles and education, not advertising
    editorial: Boolean(row.editorial),
    // a mockup that opens in Create's Mockup Studio (it has a kit)
    hasKit: Boolean(row.has_kit),
    // fonts: a price per license tier, sold per item
    prices: row.prices ?? null,
    // several preview pictures, the cover first (fonts)
    gallery: (row.gallery ?? []).map((g) => publicUrl(g.key)),
    description: row.description ?? "",
  };
}

// One published asset by its code, for an asset's own address; null when
// there's none (or it's hidden)
export async function fetchAssetByCode(type, code) {
  const { data, error } = await supabase
    .from("assets")
    .select("*")
    .eq("type", type)
    .eq("code", code)
    .eq("status", "published")
    .maybeSingle();
  if (error) throw error;
  return data;
}

// a database row as an Icons page item
export function toIcon(row) {
  return {
    id: Date.parse(row.published_at || row.created_at),
    dbId: row.id,
    code: row.code,
    name: row.title,
    image: publicUrl(row.thumb_key),
    keywords: row.keywords ?? [],
    category: row.category || "other",
    style: row.style || "glyph",
    setId: row.set_id,
    license: row.license,
    downloads: row.downloads,
  };
}

// every published icon: the database hands out at most 1000 rows at a time,
// so it is asked page after page until a page comes back short
const ICON_PAGE = 1000;
async function fetchAllIcons() {
  const all = [];
  for (let from = 0; ; from += ICON_PAGE) {
    const { data, error } = await supabase
      .from("assets")
      .select("id, code, title, keywords, category, style, set_id, license, thumb_key, downloads, published_at, created_at")
      .eq("type", "icon")
      .eq("status", "published")
      .order("published_at", { ascending: false })
      .order("id")
      .range(from, from + ICON_PAGE - 1);
    if (error) return { data: null, error };
    all.push(...(data ?? []));
    if (!data || data.length < ICON_PAGE) return { data: all, error: null };
  }
}

// Published icons and the sets they belong to, ready for the library pages.
export async function fetchIconCatalog() {
  const [iconRes, setRes] = await Promise.all([
    fetchAllIcons(),
    supabase
      .from("asset_sets")
      .select("id, code, name, style, license, description, family, created_at")
      .eq("type", "icon")
      .eq("status", "published")
      .order("created_at", { ascending: false }),
  ]);
  if (iconRes.error) throw iconRes.error;
  if (setRes.error) throw setRes.error;

  const icons = (iconRes.data ?? []).map(toIcon);
  // a set shows only once it has a published icon
  const used = new Set(icons.map((i) => i.setId));
  const sets = (setRes.data ?? [])
    .filter((set) => used.has(set.id))
    .map((set) => ({
      id: set.id,
      code: set.code,
      name: set.name,
      style: set.style,
      license: set.license,
      description: set.description || "",
      family: set.family || null,
    }));
  return { icons, sets };
}

// a database row as a Footage page clip
export function toClip(row) {
  const w = row.width || 1920;
  const h = row.height || 1080;
  const mp4 = row.files.find((f) => f.format === "MP4") ?? row.files[0];
  return {
    id: Date.parse(row.published_at || row.created_at),
    dbId: row.id,
    code: row.code,
    title: row.title,
    searchText: `${row.long_title ?? ""} ${row.description ?? ""}`.toLowerCase(),
    category: row.category || "other",
    license: row.license,
    image: publicUrl(row.thumb_key),
    // the hover and detail video is the light, watermarked preview
    file: publicUrl(row.preview_video_key),
    previewImage: publicUrl(row.preview_key),
    size: [w, h],
    sizeLabel: mb(mp4?.bytes),
    resolution: Math.max(w, h) >= 3840 ? "4K" : "HD",
    fps: row.fps ? Math.round(Number(row.fps)) : null,
    duration: Math.round(Number(row.duration_s) || 0),
    orientation: w === h ? "square" : w > h ? "horizontal" : "vertical",
    loop: false,
    downloads: row.downloads,
    keywords: row.keywords ?? [],
    // originals sit in the private bucket; signed download links come next
    originals: row.files,
    ai: Boolean(row.ai_generated),
  };
}

// a database row as a Logos page item
export function toLogo(row) {
  return {
    id: Date.parse(row.published_at || row.created_at),
    dbId: row.id,
    code: row.code,
    title: row.title,
    searchText: `${row.long_title ?? ""} ${row.description ?? ""}`.toLowerCase(),
    industry: row.industry || "business",
    style: row.style || "abstract",
    license: row.license,
    price: row.price_cents ? row.price_cents / 100 : null,
    sold: Boolean(row.sold_at),
    // the buyer gets the files; everyone else sees it as sold
    soldTo: row.sold_to ?? null,
    // the watermark is in these pixels for Premium and Exclusive logos
    image: publicUrl(row.thumb_key),
    previewImage: publicUrl(row.preview_key),
    downloads: row.downloads,
    keywords: row.keywords ?? [],
    originals: row.files,
  };
}
