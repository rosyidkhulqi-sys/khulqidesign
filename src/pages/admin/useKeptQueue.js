// An upload tab's queue (files dropped, not published yet) kept in this
// browser (IndexedDB), so a refresh or a tab switch doesn't lose it, as the
// Icons tab already did. Each file is copied into storage once, as bytes
// (Safari can fail to read back a file kept as a file); titles, keywords,
// license and the like are saved as they change. Published or removed rows
// leave storage. Everything fails quietly: without storage the tab works as
// before.
import { useEffect, useRef, useState } from "react";
import { clearDraft, draftKeys, loadDraft, saveDraft } from "../../lib/drafts";

// made fresh on every load, so never saved
const SKIP = new Set(["thumb", "preview", "progress", "status", "message"]);
// a row that went wrong keeps saying so after a refresh
const KEEP_STATUS = new Set(["incomplete", "failed", "error"]);

const isFile = (v) => v instanceof Blob;
const hasBlob = (v) => v instanceof Blob || (v !== null && typeof v === "object" && Object.values(v).some(hasBlob));

// name: the tab ("vector", "photo"…); revive(item): a restored row made
// whole again (its preview URL); afterRestore(rows): work to redo on them
export default function useKeptQueue(name, items, setItems, { id = (it) => it.base, skip = [], revive = (it) => it, afterRestore } = {}) {
  const [restored, setRestored] = useState(false);
  // storage key → the File object written there
  const written = useRef(new Map());
  // files storage refused (full): not tried again on every change
  const failed = useRef(new Set());
  const wanted = useRef(new Set());
  const chain = useRef(Promise.resolve());
  const metaKey = `${name}:queue`;
  const prefix = `${name}:file:`;
  const options = useRef({ id, revive, afterRestore });

  // what comes back after a refresh
  useEffect(() => {
    let alive = true;
    (async () => {
      const { id: idOf, revive: make, afterRestore: after } = options.current;
      const saved = (await loadDraft(metaKey)) ?? [];
      const back = [];
      for (const entry of saved) {
        const files = {};
        let lost = false;
        const read = async (key) => {
          const rec = await loadDraft(key);
          if (!rec?.bytes) {
            lost = true;
            return null;
          }
          const file = new File([rec.bytes], rec.name, { type: rec.type, lastModified: rec.lastModified });
          written.current.set(key, file);
          return file;
        };
        for (const [field, count] of Object.entries(entry.files)) {
          files[field] = count === null
            ? await read(`${prefix}${entry.id}:${field}`)
            : await Promise.all(Array.from({ length: count }, (_, i) => read(`${prefix}${entry.id}:${field}.${i}`)));
        }
        // a file that never finished copying: the row is dropped, not half back
        if (lost) continue;
        const status = KEEP_STATUS.has(entry.status) ? entry.status : "ready";
        back.push(make({ ...entry.fields, ...files, status, message: KEEP_STATUS.has(entry.status) ? entry.message : "Kept from before the refresh", progress: 0 }));
      }
      // files left behind by rows that are gone
      for (const key of await draftKeys()) {
        if (typeof key === "string" && key.startsWith(prefix) && !written.current.has(key)) clearDraft(key);
      }
      if (!alive) return;
      if (back.length) {
        setItems((list) => [...back.filter((b) => !list.some((it) => idOf(it) === idOf(b))), ...list]);
        after?.(back);
      }
      setRestored(true);
    })();
    return () => {
      alive = false;
    };
  }, [metaKey, prefix, setItems]);

  // saved as the queue changes: new files once, the details every time
  useEffect(() => {
    if (!restored) return;
    const timer = setTimeout(() => {
      const rows = items.filter((it) => it.status !== "done");
      const entries = [];
      const keep = new Set();
      for (const it of rows) {
        const rowId = id(it);
        const fields = {};
        const files = {};
        for (const [field, value] of Object.entries(it)) {
          if (SKIP.has(field) || skip.includes(field) || typeof value === "function") continue;
          if (isFile(value)) {
            files[field] = null;
            keep.add(`${prefix}${rowId}:${field}`);
          } else if (Array.isArray(value) && value.length && value.every(isFile)) {
            files[field] = value.length;
            value.forEach((_, i) => keep.add(`${prefix}${rowId}:${field}.${i}`));
          } else if (!hasBlob(value)) {
            fields[field] = value;
          }
        }
        entries.push({ id: rowId, fields, files, status: it.status, message: it.message });
        for (const [field, count] of Object.entries(files)) {
          const list = count === null ? [[field, it[field]]] : it[field].map((f, i) => [`${field}.${i}`, f]);
          for (const [slot, file] of list) {
            const key = `${prefix}${rowId}:${slot}`;
            if (written.current.get(key) === file || failed.current.has(key)) continue;
            written.current.set(key, file);
            // one file at a time: hundreds read at once made Safari refuse
            chain.current = chain.current.then(async () => {
              if (!wanted.current.has(key) || written.current.get(key) !== file) return;
              try {
                const bytes = await file.arrayBuffer();
                await saveDraft(key, { bytes, name: file.name, type: file.type, lastModified: file.lastModified });
                if (!wanted.current.has(key)) clearDraft(key);
              } catch {
                failed.current.add(key);
              }
            });
          }
        }
      }
      wanted.current = keep;
      for (const key of [...written.current.keys()]) {
        if (!keep.has(key)) {
          written.current.delete(key);
          chain.current = chain.current.then(() => clearDraft(key));
        }
      }
      if (entries.length) saveDraft(metaKey, entries);
      else clearDraft(metaKey);
    }, 500);
    return () => clearTimeout(timer);
    // id and skip are fixed per tab
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restored, items, metaKey, prefix]);

  return restored;
}
