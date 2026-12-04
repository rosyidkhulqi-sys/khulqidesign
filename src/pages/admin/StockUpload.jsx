// The Photos and Mockups tabs on /admin: drop JPGs (and PSDs for mockups),
// check the details read from each JPG, publish a few at a time.
import { useEffect, useRef, useState } from "react";
import DoneNote from "./DoneNote";
import { reasonOf } from "./uploadErrors";
import BatchField from "./BatchField";
import { openBatch } from "./batches";
import { readMetadata, shortTitle } from "./vectorUpload";
import { STOCK, findExisting, groupFiles, missingFile, publishStock } from "./stockUpload";
import { prepareKit } from "./mockupKitUpload";
import KeywordChips from "./KeywordChips";
import UploadProgress from "./UploadProgress";
import useUploadRun from "./useUploadRun";
import useKeptQueue from "./useKeptQueue";
import { MOCKUP_CATEGORY_OPTIONS, PHOTO_CATEGORY_OPTIONS } from "../../data/stockCategories";

// photos and mockups published at the same time
const AT_ONCE = 3;

function StockUpload({ kind, onPublished }) {
  const { accept, noun } = STOCK[kind];
  const categories = kind === "photo" ? PHOTO_CATEGORY_OPTIONS : MOCKUP_CATEGORY_OPTIONS;
  const [items, setItems] = useState([]);
  const [publishing, setPublishing] = useState(false);
  const [finished, setFinished] = useState(null);
  const [batch, setBatch] = useState("");
  const [batchError, setBatchError] = useState(null);
  const [dragging, setDragging] = useState(false);
  // every file dropped next is AI-made (a whole batch of AI photos)
  const [allAi, setAllAi] = useState(false);
  // the license every file in this upload starts with: Free, Premium or
  // (photos) Editorial, as microstocks ask
  const [allLicense, setAllLicense] = useState("premium");
  const input = useRef(null);
  const urls = useRef([]);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const update = (base, patch) => setItems((list) => list.map((it) => (it.base === base ? { ...it, ...patch } : it)));

  // the queue comes back after a refresh; a mockup's Create kit is made again
  useKeptQueue(kind, items, setItems, {
    skip: ["kit", "kitPreview"],
    revive: (it) => {
      const thumb = it.jpg ? URL.createObjectURL(it.jpg) : null;
      if (thumb) urls.current.push(thumb);
      return { ...it, thumb, ...(kind === "mockup" && it.status === "ready" ? { status: "reading", kit: null } : {}) };
    },
    afterRestore: async (rows) => {
      if (kind !== "mockup") return;
      for (const item of rows.filter((it) => it.status === "reading")) {
        update(item.base, { ...(await makeKit(item)), status: "ready" });
      }
    },
  });

  const addFiles = async (dropped) => {
    const fresh = groupFiles(kind, dropped)
      .filter((g) => !items.some((it) => it.base === g.base))
      .map((g) => {
        const thumb = g.jpg ? URL.createObjectURL(g.jpg) : null;
        if (thumb) urls.current.push(thumb);
        const lacks = missingFile(kind, g);
        return {
          ...g, thumb, title: "", longTitle: "", description: "", keywords: [], aiGenerated: allAi,
          category: "other", license: allLicense, progress: 0,
          status: lacks ? "incomplete" : "reading",
          message: lacks ? `Missing ${lacks}` : "Reading metadata",
        };
      });
    setItems((list) => [...list, ...fresh]);
    // a mockup already on the site is read and shown as any other, but held
    // back from Publish unless "Publish again" is ticked: publishing it would
    // make a second copy (mockups only: photos come in many look-alike files)
    const existing = kind === "mockup" ? await findExisting(kind, fresh.map((it) => it.base)).catch(() => ({})) : {};
    for (const item of fresh) {
      if (existing[item.base]) update(item.base, { existing: existing[item.base], again: false });
    }
    for (const item of fresh.filter((it) => it.status === "reading")) {
      let done;
      try {
        const meta = await readMetadata(item.jpg);
        done = {
          ...meta,
          // the file's own AI mark, or the batch switch
          aiGenerated: meta.aiGenerated || allAi,
          title: shortTitle(meta.longTitle) || shortTitle(item.base.replace(/[-_]+/g, " ")),
          message: meta.keywords.length ? `${meta.keywords.length} keywords` : "No keywords in this file",
        };
      } catch {
        done = { title: shortTitle(item.base), message: "Couldn't read metadata" };
      }
      if (kind === "mockup") Object.assign(done, await makeKit(item));
      update(item.base, { ...done, status: "ready" });
    }
  };

  // a mockup's Create kit, from its PSD and clean scene PNG; one with a
  // problem is left out (the mockup still publishes, just not for Create)
  const makeKit = async (item) => {
    if (!item.scene) return { kit: null, kitNote: "No PNG of the clean scene: no Create kit" };
    update(item.base, { message: "Making the Create kit" });
    try {
      const made = await prepareKit(item.psd, item.scene, (text) => update(item.base, { message: `Create kit: ${text}` }));
      if (made.problems.length) return { kit: null, kitPreview: made.preview, kitNote: `No Create kit: ${made.problems.join(" ")}`, kitBad: true };
      return { kit: made, kitPreview: made.preview, kitNote: `Create kit: ${made.areas} design ${made.areas === 1 ? "area" : "areas"}` };
    } catch (e) {
      return { kit: null, kitNote: `No Create kit: ${e.message}`, kitBad: true };
    }
  };

  // what Publish takes: read and not held back as already on the site
  const publishable = (it) => (it.status === "ready" || it.status === "error") && (!it.existing || it.again);
  const ready = items.filter(publishable).length;
  const [run, pool] = useUploadRun();

  const publishAll = async () => {
    setPublishing(true);
    setFinished(null);
    let published = 0;
    let batchId;
    try {
      batchId = await openBatch(kind, batch);
    } catch (e) {
      setBatchError(e.message);
      setPublishing(false);
      return;
    }
    setBatchError(null);
    const queue = items.filter(publishable);
    await pool(queue, AT_ONCE, async (item) => {
      if (!item.title.trim()) {
        update(item.base, { status: "error", message: "Add a title first" });
        return;
      }
      update(item.base, { status: "uploading", progress: 0, message: "Preparing" });
      try {
        const code = await publishStock(kind, { ...item, batchId, title: item.title.trim() }, (message, progress) =>
          update(item.base, { message, progress }));
        update(item.base, { status: "done", progress: 1, message: `Published as ${code}` });
        published += 1;
      } catch (e) {
        update(item.base, { status: "error", message: reasonOf(e.message) });
      }
    });
    setItems((list) => list.filter((it) => it.status !== "done"));
    setFinished({ published, where: batch.trim() || null });
    setPublishing(false);
    onPublished?.();
  };

  return (
    <>
      <DoneNote finished={finished} noun={noun} items={items} onClose={() => setFinished(null)} />
      <BatchField type={kind} value={batch} onChange={setBatch} disabled={publishing} />
      {/* one row for the whole upload: its license and the AI label */}
      <div className="ad-upload-defaults">
        <span>For this upload</span>
        {/* the three choices side by side, as the admin's tabs: no popup menu */}
        <div className="ad-seg" role="radiogroup" aria-label="License for this upload">
          {[["free", "Free"], ["premium", "Premium"], ...(kind === "photo" ? [["editorial", "Editorial"]] : [])].map(([value, label]) => (
            <button key={value} type="button" role="radio" aria-checked={allLicense === value} disabled={publishing}
                    className={allLicense === value ? "active" : ""}
                    onClick={() => {
                      setAllLicense(value);
                      setItems((list) => list.map((it) => (it.status === "done" ? it : { ...it, license: value })));
                    }}>
              {label}
            </button>
          ))}
        </div>
        <label className="ad-ai-switch">
          <input type="checkbox" checked={allAi} disabled={publishing}
                 onChange={(e) => {
                   setAllAi(e.target.checked);
                   setItems((list) => list.map((it) => (it.status === "done" ? it : { ...it, aiGenerated: e.target.checked })));
                 }} />
          <span><strong>AI-generated</strong></span>
        </label>
      </div>
      {batchError && <p className="ad-error">{batchError}</p>}
      <div
        className={`ad-drop ${dragging ? "is-over" : ""}`}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); addFiles([...e.dataTransfer.files]); }}
      >
        <strong>{kind === "photo" ? "Drop JPG or PNG photos here" : "Drop PSD, JPG and PNG files here"}</strong>
        <span>
          {kind === "photo"
            ? "Each JPG or PNG becomes one photo, sold full size; a transparent PNG stays transparent. Title, description and keywords come from the file's metadata, as on Adobe Stock."
            : "A PSD and a JPG with the same name become one mockup: the PSD is sold, the JPG shows it. Add the clean scene PNG of the same name and it can be filled in Create too. Details come from the JPG's metadata."}
        </span>
        <button onClick={() => input.current?.click()}>Choose files</button>
        <input ref={input} type="file" multiple accept={accept} hidden
               onChange={(e) => { addFiles([...e.target.files]); e.target.value = ""; }} />
      </div>

      {items.length > 0 && (
        <>
          <div className="ad-bar">
            <UploadProgress run={run} items={items}>
              <span>{items.length} {items.length === 1 ? noun[0] : noun[1]}</span>
            </UploadProgress>
            <button className="ad-primary" onClick={publishAll} disabled={publishing || ready === 0}>
              {publishing ? "Publishing…" : `Publish ${ready}`}
            </button>
          </div>
          <div className="ad-list">
            {items.map((it) => {
              const locked = publishing || it.status === "done" || it.status === "uploading" || it.status === "incomplete";
              return (
                <div className={`ad-item is-${it.status}`} key={it.base}>
                  <div className="ad-thumb">{it.thumb && <img src={it.thumb} alt="" />}</div>
                  <div className="ad-fields">
                    <input value={it.title} placeholder="Short title" maxLength={80} disabled={locked}
                           onChange={(e) => update(it.base, { title: e.target.value })} aria-label="Title" />
                    <div className="ad-row">
                      <select value={it.category} disabled={locked} aria-label="Category"
                              onChange={(e) => update(it.base, { category: e.target.value })}>
                        {categories.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                      </select>
                      <select value={it.license} disabled={locked} aria-label="License"
                              onChange={(e) => update(it.base, { license: e.target.value })}>
                        <option value="free">Free</option>
                        <option value="premium">Premium</option>
                        {kind === "photo" && <option value="editorial">Editorial</option>}
                      </select>
                      <label className={`ad-ai-chip ${it.aiGenerated ? "on" : ""}`} title="Made with generative AI">
                        <input type="checkbox" checked={Boolean(it.aiGenerated)} disabled={locked}
                               onChange={(e) => update(it.base, { aiGenerated: e.target.checked })} />
                        AI
                      </label>
                      <span className="ad-file">{it.base}</span>
                    </div>
                    {/* the file's keywords, editable before publishing */}
                    {(it.status === "ready" || it.status === "error") && (
                      <KeywordChips compact value={it.keywords} disabled={locked}
                                    onChange={(keywords) => update(it.base, { keywords })} />
                    )}
                    {it.kitNote && (
                      <p className={`ad-kit ${it.kitBad ? "is-bad" : ""}`}>
                        {it.kitNote}
                        {/* shown right here: a blob link in a new tab opens blank in some browsers */}
                        {it.kitPreview && (
                          <> · <button type="button" className="ad-link" aria-expanded={Boolean(it.showKit)}
                                       onClick={() => update(it.base, { showKit: !it.showKit })}>
                            {it.showKit ? "Hide preview" : "Preview"}
                          </button></>
                        )}
                      </p>
                    )}
                    {it.showKit && it.kitPreview && (
                      <img className="ad-kit-preview" src={it.kitPreview} alt={`Create kit preview of ${it.base}`} />
                    )}
                  </div>
                  <div className="ad-status">
                    <span>{it.message}</span>
                    {it.existing && it.status !== "done" && (
                      <div className="ad-existing">
                        <span>Already on the site as {it.existing}</span>
                        <label>
                          <input type="checkbox" checked={Boolean(it.again)} disabled={publishing}
                                 onChange={(e) => update(it.base, { again: e.target.checked })} />
                          Publish again
                        </label>
                      </div>
                    )}
                    {it.status === "uploading" && (
                      <div className="ad-progress"><span style={{ width: `${Math.round(it.progress * 100)}%` }} /></div>
                    )}
                    {!publishing && it.status !== "uploading" && (
                      <button className="ad-remove" onClick={() => setItems((list) => list.filter((x) => x.base !== it.base))}
                              aria-label={`Remove ${it.base}`}>Remove</button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}

export default StockUpload;
