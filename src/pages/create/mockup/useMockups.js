// The published mockups that have a kit (assets.has_kit), read once for
// Elements → Mockups; null while loading.
import { useEffect, useState } from "react";
import { searchCatalog, toStock } from "../../../lib/catalog";

export default function useMockups() {
  const [list, setList] = useState(null);
  useEffect(() => {
    let alive = true;
    searchCatalog("mockup", { perPage: 60, sort: "newest", narrow: (q) => q.eq("has_kit", true) })
      .then(({ rows }) => alive && setList(rows.map(toStock)))
      .catch(() => alive && setList([]));
    return () => { alive = false; };
  }, []);
  return list;
}
