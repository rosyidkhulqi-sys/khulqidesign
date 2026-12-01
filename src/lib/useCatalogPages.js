// Library pages that keep going as they're scrolled, as Adobe Stock,
// Shutterstock and Iconscout: a page holds about 100 assets, but they arrive
// a chunk at a time as the end of the grid nears the screen, so the first
// screen is quick, the database is only ever asked for a little at once, and
// pictures load only as they near the screen (loading="lazy"). Page numbers
// show once a page has all arrived, so the back button and links still work.
import { useEffect, useEffectEvent, useRef, useState } from "react";

export const CHUNK = 24;
export const CHUNKS_PER_PAGE = 4;
export const PER_PAGE = CHUNK * CHUNKS_PER_PAGE;

// how far below the screen the next chunk is asked for: well before it's seen
const AHEAD = "1200px 0px";

/**
 * A ref for an element at the end of the grid: while active, onNear runs
 * once when it comes within reach of the screen, and again each time grown
 * changes (more arrived) while it's still there, so a short grid keeps filling.
 */
export function useNearEnd(active, onNear, grown) {
  const ref = useRef(null);
  const near = useEffectEvent(onNear);
  useEffect(() => {
    const el = ref.current;
    if (!el || !active) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      near();
    }, { rootMargin: AHEAD });
    observer.observe(el);
    return () => observer.disconnect();
  }, [active, grown]);
  return ref;
}

/**
 * A page of assets from the database, a chunk at a time.
 * load(page, perPage) resolves { items, total } (page counted in chunks);
 * key: anything that changes when the search or a filter does.
 * delay: ms to wait before asking (while someone types).
 */
export function useCatalogPages(load, key, currentPage, delay = 0) {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [chunks, setChunks] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);
  // the search a chunk was asked for, so a late one for an old search is dropped
  const asked = useRef(0);
  // the latest load (it closes over the current filters), for the chunks
  // asked for after the first
  const latest = useRef(load);
  useEffect(() => {
    latest.current = load;
  });
  const fetchChunk = (n) => latest.current((currentPage - 1) * CHUNKS_PER_PAGE + n, CHUNK);

  useEffect(() => {
    let alive = true;
    const ask = ++asked.current;
    const timer = setTimeout(() => {
      fetchChunk(1)
        .then(({ items: rows, total: count }) => {
          if (!alive) return;
          setItems(rows);
          setTotal(count);
          setChunks(1);
          setError(null);
        })
        .catch((e) => alive && setError(e.message || "This couldn't be loaded."))
        .finally(() => alive && ask === asked.current && setLoading(false));
    }, delay);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  // key stands for the search and filters that load closes over
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, currentPage, delay]);

  const hasMore = !loading && !error && chunks < CHUNKS_PER_PAGE
    && (currentPage - 1) * PER_PAGE + items.length < total;

  const sentinel = useNearEnd(hasMore && !loadingMore, () => {
    const ask = asked.current;
    const next = chunks + 1;
    setLoadingMore(true);
    fetchChunk(next)
      .then(({ items: rows }) => {
        if (ask !== asked.current) return;
        setItems((list) => [...list, ...rows]);
        // a short chunk means the end: no more to ask for on this page
        setChunks(rows.length < CHUNK ? CHUNKS_PER_PAGE : next);
      })
      .catch(() => ask === asked.current && setChunks(CHUNKS_PER_PAGE))
      .finally(() => setLoadingMore(false));
  }, items.length);

  return {
    items,
    total,
    loading,
    error,
    hasMore,
    loadingMore,
    sentinel,
    totalPages: Math.max(1, Math.ceil(total / PER_PAGE)),
  };
}

/**
 * The same for a list already in the browser (Icons, Templates): a page of
 * perPage, shown step at a time as it's scrolled. key resets it.
 */
export function useRevealPages(list, key, currentPage, perPage, step) {
  const [state, setState] = useState({ key: null, shown: step });
  const at = `${key}|${currentPage}`;
  const shown = state.key === at ? state.shown : step;
  const page = list.slice((currentPage - 1) * perPage, currentPage * perPage);
  const hasMore = shown < page.length;
  const sentinel = useNearEnd(hasMore, () => setState({ key: at, shown: shown + step }), shown);
  return {
    items: page.slice(0, shown),
    hasMore,
    sentinel,
    totalPages: Math.max(1, Math.ceil(list.length / perPage)),
  };
}
