// /admin: the owner's upload desk. Step 1 handles vectors: drop EPS + JPG
// pairs, check the details read from each JPG, publish. Icons, logos and
// footage follow the same pattern next. Only admins get past the guard; the
// database and the r2-sign function check the role again on every write.
import { useEffect, useRef, useState } from "react";
import DoneNote from "./DoneNote";
import { reasonOf } from "./uploadErrors";
import FontUpload from "./FontUpload";
import BatchField from "./BatchField";
import { openBatch } from "./batches";
import "../vectors/Vectors.css";
import "./Admin.css";
import Breadcrumb from "../../components/Breadcrumb";
import { supabase } from "../../lib/supabaseClient";
import { VECTOR_CATEGORY_OPTIONS } from "../../data/vectorCategories";
import ManageAssets from "./ManageAssets";
import IconUpload from "./IconUpload.jsx";
import FootageUpload from "./FootageUpload.jsx";
import LogoUpload from "./LogoUpload.jsx";
import ElementUpload from "./ElementUpload.jsx";
import StockUpload from "./StockUpload.jsx";
import useKeptQueue from "./useKeptQueue";
import UploadProgress from "./UploadProgress";
import useUploadRun from "./useUploadRun";

// vectors published at the same time (EPS files are big)
const VECTORS_AT_ONCE = 5;

const TABS = [
  ["vector", "Vectors", "EPS + JPG pairs"],
  ["icon", "Icons", "SVG icons in sets"],
  ["photo", "Photos", "JPG originals"],
  ["logo", "Logos", "JPG preview + AI, EPS, SVG"],
  ["footage", "Footage", "MP4 and MOV clips"],
  ["template", "Templates", "made in Create"],
  ["mockup", "Mockups", "PSD + JPG preview + PNG scene"],
  ["element", "Elements", "SVG, PNG and JPG for Create"],
  ["font", "Fonts", "OTF, TTF, WOFF2 + license"],
];
import {
  cmykFiles,
  pairFiles,
  unzipFiles,
  publishVector,
  readMetadata,
  shortTitle,
} from "./vectorUpload";

function Admin({ user, setPage }) {
  // "checking" | "admin" | "denied"
  const [access, setAccess] = useState("checking");
  const [items, setItems] = useState([]);
  const [publishing, setPublishing] = useState(false);
  // the last publish: how many went up, how many failed
  const [finished, setFinished] = useState(null);
  const [batch, setBatch] = useState("");
  const [batchError, setBatchError] = useState(null);
  const [dragging, setDragging] = useState(false);
  // bumped after publishing so the uploaded list reloads
  const [published, setPublished] = useState(0);
  // which kind of asset this desk uploads
  const [tab, setTab] = useState("vector");
  const input = useRef(null);
  // preview URLs made for the table, released when items go away
  const urls = useRef([]);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    supabase.rpc("is_admin").then(({ data }) => alive && setAccess(data === true ? "admin" : "denied"));
    return () => {
      alive = false;
    };
  }, [user]);

  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);
  // the queue comes back after a refresh
  useKeptQueue("vector", items, setItems, {
    revive: (it) => {
      const thumb = it.jpg ? URL.createObjectURL(it.jpg) : null;
      if (thumb) urls.current.push(thumb);
      return { ...it, thumb };
    },
  });

  const update = (base, patch) =>
    setItems((list) => list.map((it) => (it.base === base ? { ...it, ...patch } : it)));

  const addFiles = async (dropped) => {
    let fileList;
    try {
      fileList = await unzipFiles(dropped);
    } catch {
      setBatchError("A ZIP file couldn't be opened; drop its EPS and JPG files instead");
      fileList = dropped.filter((f) => !/\.zip$/i.test(f.name));
    }
    const pairs = pairFiles(fileList).filter((p) => !items.some((it) => it.base === p.base));
    const fresh = pairs.map((p) => {
      const thumb = p.jpg ? URL.createObjectURL(p.jpg) : null;
      if (thumb) urls.current.push(thumb);
      return {
        ...p,
        thumb,
        title: "",
        longTitle: "",
        description: "",
        keywords: [],
        category: "other",
        license: "premium",
        status: p.eps && p.jpg ? "reading" : "incomplete",
        progress: 0,
        message: p.eps && p.jpg ? "Reading metadata" : `Missing ${p.eps ? "JPG" : "EPS"}`,
      };
    });
    setItems((list) => [...list, ...fresh]);

    for (const item of fresh.filter((it) => it.status === "reading")) {
      try {
        const [meta, cmyk] = await Promise.all([readMetadata(item.jpg), cmykFiles(item)]);
        update(item.base, {
          ...meta,
          cmyk,
          title: shortTitle(meta.longTitle) || shortTitle(item.base),
          status: "ready",
          message: meta.keywords.length ? `${meta.keywords.length} keywords` : "No keywords in this JPG",
        });
      } catch {
        update(item.base, { title: shortTitle(item.base), status: "ready", message: "Couldn't read metadata" });
      }
    }
  };

  const [run, pool] = useUploadRun();

  const publishAll = async () => {
    setPublishing(true);
    setFinished(null);
    let published = 0;
    let batchId;
    try {
      batchId = await openBatch("vector", batch);
    } catch (e) {
      setBatchError(e.message);
      setPublishing(false);
      return;
    }
    setBatchError(null);
    // five vectors at a time (each sends its four files at once), and the tab stays
    // alive in the background while they go up
    const queue = items.filter((it) => it.status === "ready" || it.status === "error");
    await pool(queue, VECTORS_AT_ONCE, async (item) => {
      if (!item.title.trim()) {
        update(item.base, { status: "error", message: "Add a title first" });
        return;
      }
      update(item.base, { status: "uploading", progress: 0, message: "Preparing" });
      try {
        const code = await publishVector({ ...item, batchId, title: item.title.trim() }, (message, progress) =>
          update(item.base, { message, progress })
        );
        update(item.base, { status: "done", progress: 1, message: `Published as ${code}` });
        published += 1;
      } catch (e) {
        update(item.base, { status: "error", message: reasonOf(e.message) });
      }
    });
    // the published cards go, a Done note stays (as on The Noun Project)
    setItems((list) => list.filter((it) => it.status !== "done"));
    setFinished({ published, where: batch.trim() || null });
    setPublishing(false);
    setPublished((n) => n + 1);
  };

  if (!user || access !== "admin") {
    return (
      <section className="vectors-page admin-page">
        <div className="library-head">
          <Breadcrumb setPage={setPage} current="Admin" />
          <h1>Admin</h1>
        </div>
        <p className="ad-note">
          {!user
            ? "Log in with an admin account to upload assets."
            : access === "checking"
              ? "Checking your access…"
              : "This area is for Khulqidesign admins only."}
        </p>
        {!user && (
          <button className="ad-primary" onClick={() => setPage("login")}>Log in</button>
        )}
      </section>
    );
  }

  const ready = items.filter((it) => it.status === "ready" || it.status === "error").length;

  return (
    <section className="vectors-page admin-page">
      <div className="library-head">
        <Breadcrumb setPage={setPage} current="Admin" />
        <h1>
          Upload <span className="library-count">{TABS.find(([id]) => id === tab)[2]}</span>
        </h1>
      </div>

      <div className="ad-tabs" role="tablist" aria-label="Asset type">
        {TABS.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? "active" : ""}
                  onClick={() => setTab(id)} disabled={publishing}>
            {label}
          </button>
        ))}
      </div>

      {tab === "icon" ? (
        <IconUpload onPublished={() => setPublished((n) => n + 1)} />
      ) : tab === "logo" ? (
        <LogoUpload onPublished={() => setPublished((n) => n + 1)} />
      ) : tab === "footage" ? (
        <FootageUpload onPublished={() => setPublished((n) => n + 1)} />
      ) : tab === "photo" || tab === "mockup" ? (
        <StockUpload key={`upload-${tab}`} kind={tab} onPublished={() => setPublished((n) => n + 1)} />
      ) : tab === "font" ? (
        <FontUpload onPublished={() => setPublished((n) => n + 1)} />
      ) : tab === "element" ? (
        <ElementUpload onPublished={() => setPublished((n) => n + 1)} />
      ) : tab === "template" ? (
        <div className="ad-drop">
          <strong>Templates are published from Create</strong>
          <span>
            Design or open a design in Create (or import an SVG exported from Illustrator, with text
            kept as text), then choose File → Publish as template. Every page is published exactly
            as it is, so buyers can change its text, colors and pictures.
          </span>
          <button onClick={() => setPage("create")}>Open Create</button>
        </div>
      ) : (
      <>
      <DoneNote finished={finished} noun={["vector", "vectors"]} items={items} onClose={() => setFinished(null)} />
      {/* DROP ZONE */}
      <BatchField type="vector" value={batch} onChange={setBatch} disabled={publishing} />
      {batchError && <p className="ad-error">{batchError}</p>}
      <div
        className={`ad-drop ${dragging ? "is-over" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          addFiles([...e.dataTransfer.files]);
        }}
      >
        <strong>Drop EPS and JPG files, or ZIPs of them, here</strong>
        <span>
          Files with the same name become one vector, loose or inside a ZIP. Title, description
          and keywords come from the JPG's metadata, as on Adobe Stock and Shutterstock.
        </span>
        <button onClick={() => input.current?.click()}>Choose files</button>
        <input
          ref={input}
          type="file"
          multiple
          accept=".eps,.jpg,.jpeg,.zip"
          hidden
          onChange={(e) => {
            addFiles([...e.target.files]);
            e.target.value = "";
          }}
        />
      </div>

      {items.length > 0 && (
        <>
          <div className="ad-bar">
            <UploadProgress run={run} items={items}>
              <span>
                {items.length} {items.length === 1 ? "vector" : "vectors"}
              </span>
            </UploadProgress>
            <button className="ad-primary" onClick={publishAll} disabled={publishing || ready === 0}>
              {publishing ? "Publishing…" : `Publish ${ready}`}
            </button>
          </div>

          <div className="ad-list">
            {items.map((it) => {
              const locked = publishing || it.status === "done" || it.status === "uploading";
              return (
                <div className={`ad-item is-${it.status}`} key={it.base}>
                  <div className="ad-thumb">{it.thumb && <img src={it.thumb} alt="" />}</div>
                  <div className="ad-fields">
                    <input
                      value={it.title}
                      placeholder="Short title"
                      maxLength={80}
                      disabled={locked || it.status === "incomplete"}
                      onChange={(e) => update(it.base, { title: e.target.value })}
                      aria-label="Title"
                    />
                    <div className="ad-row">
                      <select
                        value={it.category}
                        disabled={locked || it.status === "incomplete"}
                        onChange={(e) => update(it.base, { category: e.target.value })}
                        aria-label="Category"
                      >
                        {VECTOR_CATEGORY_OPTIONS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                      </select>
                      <select
                        value={it.license}
                        disabled={locked || it.status === "incomplete"}
                        onChange={(e) => update(it.base, { license: e.target.value })}
                        aria-label="License"
                      >
                        <option value="free">Free</option>
                        <option value="premium">Premium</option>
                        <option value="editorial">Editorial</option>
                      </select>
                      <label className={`ad-ai-chip ${it.aiGenerated ? "on" : ""}`} title="Made with generative AI">
                        <input type="checkbox" checked={Boolean(it.aiGenerated)} disabled={locked}
                               onChange={(e) => update(it.base, { aiGenerated: e.target.checked })} />
                        AI
                      </label>
                      {/* a clean background (no text, one picture) is also offered in Create */}
                      {it.category === "background-texture" && (
                        <label className={`ad-ai-chip is-create ${it.useInCreate ? "on" : ""}`} title="Also a background in Create: tick only when it has no text and is one background">
                          <input type="checkbox" checked={Boolean(it.useInCreate)} disabled={locked}
                                 onChange={(e) => update(it.base, { useInCreate: e.target.checked })} />
                          Create
                        </label>
                      )}
                      {/* made in a CMYK document: fine in Chrome, but Safari can't
                          read a CMYK JPG (scripts/eps-rgb makes RGB copies) */}
                      {it.cmyk?.length > 0 && (
                        <span className="ad-cmyk" title={`${it.cmyk.join(" and ")} in CMYK. Uploads fine in Chrome; Safari can't read a CMYK JPG. RGB copies: scripts/eps-rgb`}>
                          CMYK
                        </span>
                      )}
                      <span className="ad-file">{it.base}</span>
                    </div>
                    {it.keywords.length > 0 && (
                      <p className="ad-keywords">{it.keywords.slice(0, 12).join(", ")}{it.keywords.length > 12 ? " …" : ""}</p>
                    )}
                  </div>
                  <div className="ad-status">
                    <span>{it.message}</span>
                    {it.status === "uploading" && (
                      <div className="ad-progress"><span style={{ width: `${Math.round(it.progress * 100)}%` }} /></div>
                    )}
                    {!locked && (
                      <button
                        className="ad-remove"
                        onClick={() => setItems((list) => list.filter((x) => x.base !== it.base))}
                        aria-label={`Remove ${it.base}`}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
      </>
      )}

      <ManageAssets key={tab} type={tab} refreshKey={published} />
    </section>
  );
}

export default Admin;
