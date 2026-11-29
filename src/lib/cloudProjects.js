// Create's designs in the account (supabase/migrations/…_projects.sql): the
// card in the projects table, the design itself as JSON in the private R2
// bucket, signed by r2-sign for its owner only. The browser keeps its own
// copy too (projectsStore.js), so a design opens at once and survives a
// moment offline; the account is what makes it reach other devices.
import { supabase } from "./supabaseClient";
import { signProject } from "./r2";

// the account's design cards, newest first, in projectsStore's shape
export async function listCloudProjects() {
  const { data, error } = await supabase
    .from("projects")
    .select("id, name, w, h, pages, thumb, updated_at")
    .order("updated_at", { ascending: false })
    .limit(500);
  if (error) throw error;
  return (data ?? []).map((r) => ({ id: r.id, name: r.name, w: r.w, h: r.h, pages: r.pages, thumb: r.thumb, updated: Date.parse(r.updated_at), cloud: true }));
}

// a design and its card into the account
export async function saveCloudProject(id, snap, meta) {
  const { url } = await signProject("put", id);
  const res = await fetch(url, { method: "PUT", headers: { "Content-Type": "application/json" }, body: typeof snap === "string" ? snap : JSON.stringify(snap) });
  if (!res.ok) throw new Error(`The design couldn't be saved to your account (${res.status}).`);
  const row = { id, name: meta.name || "Untitled design", w: meta.w, h: meta.h, pages: meta.pages || 1, updated_at: new Date(meta.updated || Date.now()).toISOString() };
  if (meta.thumb) row.thumb = meta.thumb;
  const { error } = await supabase.from("projects").upsert(row, { onConflict: "user_id,id" });
  if (error) throw error;
}

// a design from the account, or null when it isn't there
export async function loadCloudProject(id) {
  const { url } = await signProject("get", id);
  const res = await fetch(url);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`The design couldn't be opened (${res.status}).`);
  return res.json();
}

export async function renameCloudProject(id, name) {
  const { error } = await supabase.from("projects").update({ name }).eq("id", id);
  if (error) throw error;
}

export async function deleteCloudProject(id) {
  await signProject("delete", id);
  const { error } = await supabase.from("projects").delete().eq("id", id);
  if (error) throw error;
}
