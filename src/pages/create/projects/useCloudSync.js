// Create's designs, kept in the account as well as the browser once someone
// is signed in (src/lib/cloudProjects.js). Signed out, nothing changes:
// designs stay in this browser, as trying Create needs no account.
//
// On sign-in the account's cards are read, and the designs made in this
// browser before are copied up once. Every save goes up a moment later (the
// newest wins), a rename or delete follows, and a design that isn't in this
// browser (made on another device) is fetched when it's opened.
import { useEffect, useRef, useState } from "react";
import { deleteCloudProject, listCloudProjects, loadCloudProject, renameCloudProject, saveCloudProject } from "../../../lib/cloudProjects";
import { listProjects, loadProject } from "./projectsStore";

const SYNC_DELAY = 2000;
const copiedKey = (userId) => `kd-projects-copied:${userId}`;

export default function useCloudSync(user) {
  const userId = user?.id ?? null;
  // the account's cards ({ id: card }), for the account they were read for
  const [held, setHeld] = useState({ userId: null, cards: {} });
  const cloud = held.userId === userId && userId ? held.cards : {};
  const setCloud = (next) => setHeld((h) => ({ userId, cards: typeof next === "function" ? next(h.userId === userId ? h.cards : {}) : next }));
  const timers = useRef(new Map());
  const latest = useRef(new Map());

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    const keep = (cards) => setHeld({ userId, cards });
    listCloudProjects()
      .then(async (cards) => {
        if (!alive) return;
        const byId = Object.fromEntries(cards.map((c) => [c.id, c]));
        keep(byId);
        // the designs made here before signing in go up once
        let copied = false;
        try {
          copied = localStorage.getItem(copiedKey(userId)) === "yes";
        } catch {
          /* storage unavailable */
        }
        if (copied) return;
        for (const card of listProjects()) {
          if (byId[card.id]) continue;
          const snap = loadProject(card.id);
          if (snap) await saveCloudProject(card.id, snap, card).catch(() => {});
        }
        try {
          localStorage.setItem(copiedKey(userId), "yes");
        } catch {
          /* storage unavailable */
        }
        if (alive) keep(Object.fromEntries((await listCloudProjects().catch(() => cards)).map((c) => [c.id, c])));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [userId]);

  // this browser's designs and the account's, one card each, newest first
  const merge = (local) => {
    const byId = new Map(local.map((c) => [c.id, c]));
    for (const c of Object.values(cloud)) {
      const here = byId.get(c.id);
      if (!here) byId.set(c.id, c);
      else if (!here.thumb && c.thumb) byId.set(c.id, { ...here, thumb: c.thumb });
    }
    return [...byId.values()].sort((a, b) => b.updated - a.updated);
  };

  // a save goes up a moment after the last change
  const save = (id, snap, meta) => {
    if (!userId || !id) return;
    latest.current.set(id, { snap, meta: { ...meta, updated: Date.now() } });
    clearTimeout(timers.current.get(id));
    timers.current.set(id, setTimeout(() => {
      const next = latest.current.get(id);
      latest.current.delete(id);
      saveCloudProject(id, next.snap, next.meta)
        .then(() => setCloud((c) => ({ ...c, [id]: { ...c[id], id, ...next.meta, cloud: true } })))
        .catch(() => {});
    }, SYNC_DELAY));
  };

  // a design from this browser, else from the account
  const load = async (id) => loadProject(id) ?? (userId && cloud[id] ? await loadCloudProject(id).catch(() => null) : null);

  const rename = (id, name) => {
    if (userId && cloud[id]) renameCloudProject(id, name).catch(() => {});
  };

  const remove = (id) => {
    if (!userId) return;
    clearTimeout(timers.current.get(id));
    latest.current.delete(id);
    setCloud((c) => Object.fromEntries(Object.entries(c).filter(([key]) => key !== id)));
    deleteCloudProject(id).catch(() => {});
  };

  return { signedIn: Boolean(userId), cloud, merge, save, load, rename, remove };
}
