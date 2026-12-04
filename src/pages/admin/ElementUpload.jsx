// The Elements tab on /admin: parts for the Create editor. Drop SVG, PNG or
// JPG files; each one is an element or a background (JPGs start as backgrounds).
import { useEffect, useRef, useState } from "react";
import DoneNote from "./DoneNote";
import { reasonOf } from "./uploadErrors";
import BatchField from "./BatchField";
import { openBatch } from "./batches";
import UploadProgress from "./UploadProgress";
import useUploadRun from "./useUploadRun";
import useKeptQueue from "./useKeptQueue";

// elements published at the same time (SVGs are small), as icons go up
const ELEMENTS_AT_ONCE = 6;
import { parseKeywords } from "./vectorUpload";
import {
  MAX_KEYWORDS,
  backgroundCategoryLabel,
  categoriesOf,
  elementCategoryLabel,
  isElementFile,
  missingField,
  publishElement,
  readElement,
} from "./elementPublish";

const mb = (bytes) => `${(bytes / 1_000_000).toFixed(1)} MB`;

// type keywords with commas or Enter; each becomes a tag, up to the limit
function KeywordField({ keywords, disabled, onChange }) {
  const [draft, setDraft] = useState("");
  const full = keywords.length >= MAX_KEYWORDS;

  const add = (text) => {
    onChange(parseKeywords([...keywords, text].join(",")).slice(0, MAX_KEYWORDS));
    setDraft("");
  };

  return (
    <>
      <input
        value={draft}
        placeholder={full ? `${MAX_KEYWORDS} keywords reached` : "Separate multiple keywords using commas"}
        disabled={disabled || full}
        aria-label="Keywords"
        onChange={(e) => (/[,;\n]/.test(e.target.value) ? add(e.target.value) : setDraft(e.target.value))}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          if (draft.trim()) add(draft);
        }}
        onBlur={() => draft.trim() && add(draft)}
      />
      {keywords.length > 0 && (
        <div className="ad-tags">
          {keywords.map((k) => (
            <button key={k} type="button" className="ad-tag" disabled={disabled} aria-label={`Remove ${k}`}
                    onClick={() => onChange(keywords.filter((x) => x !== k))}>
              {k} <span aria-hidden="true">×</span>
            </button>
          ))}
        </div>
      )}
    </>
  );
}

function ElementUpload({ onPublished }) {
  const [items, setItems] = useState([]);
  const [publishing, setPublishing] = useState(false);
  // the last publish: how many went up, how many failed
  const [finished, setFinished] = useState(null);
  const [batch, setBatch] = useState("");
  const [batchError, setBatchError] = useState(null);
  const [dragging, setDragging] = useState(false);
  // the license every file in this upload starts with, and changes to at once
  const [allLicense, setAllLicense] = useState("free");
  const input = useRef(null);

  const update = (base, patch) => setItems((list) => list.map((it) => (it.base === base ? { ...it, ...patch } : it)));

  // the queue comes back after a refresh (a file still being read then is
  // asked for again)
  const thumbs = useRef([]);
  useEffect(() => () => thumbs.current.forEach((u) => URL.revokeObjectURL(u)), []);
  useKeptQueue("element", items, setItems, {
    // an element keeps its file name without the extension
    sourceName: (it) => (it.base ?? "").replace(/\.[^.]+$/, ""),
    revive: (it) => {
      if (!it.format) return { ...it, status: "failed", message: "Wasn't read before the refresh: drop this file again" };
      const thumb = URL.createObjectURL(it.file);
      thumbs.current.push(thumb);
      return { ...it, thumb };
    },
  });

  const addFiles = async (fileList) => {
    // dropping a file again replaces its row when it was revised since (or
    // couldn't be read); the same file again, or one going up, is left alone
    const known = new Map(items.map((it) => [it.base, it]));
    const keep = (f) => {
      const it = known.get(f.name);
      if (!it) return true;
      if (it.status === "uploading" || it.status === "done") return false;
      const unread = it.status === "failed" && !it.format;
      return unread || it.originalSize !== f.size || it.originalModified !== f.lastModified;
    };
    const fresh = [...fileList]
      .filter((f) => isElementFile(f) && keep(f))
      .map((file) => ({
        base: file.name,
        file,
        originalSize: file.size,
        originalModified: file.lastModified,
        thumb: null,
        title: "",
        format: "",
        kind: "element",
        category: "",
        license: allLicense,
        description: "",
        keywords: [],
        status: "reading",
        message: "Reading the file",
        progress: 0,
      }));
    const again = new Set(fresh.map((it) => it.base));
    setItems((list) => [...list.filter((it) => !again.has(it.base)), ...fresh]);

    // one file at a time, copied into memory first: hundreds of previews
    // opening the files on a disk at once made Safari refuse to read them
    // ("The I/O read operation failed"), and a copy can't go stale if the
    // file on disk is written again later
    for (const item of fresh) {
      try {
        const { file } = item;
        const copy = new File([await file.arrayBuffer()], file.name, { type: file.type, lastModified: file.lastModified });
        const info = await readElement(copy);
        update(item.base, { ...info, file: copy, thumb: URL.createObjectURL(copy), status: "ready", message: `${info.width} × ${info.height}` });
      } catch (e) {
        update(item.base, { status: "failed", message: reasonOf(e.message) });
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
      batchId = await openBatch("element", batch);
    } catch (e) {
      setBatchError(e.message);
      setPublishing(false);
      return;
    }
    setBatchError(null);
    // six at a time, and the tab stays alive in the background meanwhile
    const queue = items.filter((it) => it.status === "ready" || (it.status === "failed" && it.format));
    await pool(queue, ELEMENTS_AT_ONCE, async (item) => {
      const missing = missingField(item);
      if (missing) {
        update(item.base, { status: "failed", message: `Add ${missing === "category" ? "a category" : missing === "title" ? "a title" : "keywords"} first` });
        return;
      }
      update(item.base, { status: "uploading", progress: 0, message: "Preparing" });
      try {
        const code = await publishElement({ ...item, batchId }, (message, progress) => update(item.base, { message, progress }));
        update(item.base, { status: "done", progress: 1, message: `Published as ${code}` });
        published += 1;
      } catch (e) {
        update(item.base, { status: "failed", message: reasonOf(e.message) });
      }
    });
    // the published cards go, a Done note stays (as on The Noun Project)
    setItems((list) => list.filter((it) => it.status !== "done"));
    setFinished({ published, where: batch.trim() || null });
    setPublishing(false);
    onPublished?.();
  };

  const failedCount = items.filter((it) => it.status === "failed").length;
  const ready = items.filter((it) => it.status === "ready" || (it.status === "failed" && it.format)).length;

  return (
    <>
      <DoneNote finished={finished} noun={["file", "files"]} items={items} onClose={() => setFinished(null)} />
      <BatchField type="element" value={batch} onChange={setBatch} disabled={publishing} />
      {/* one switch for the whole upload, as on Photos and Mockups; each file
          can still differ below */}
      <div className="ad-upload-defaults">
        <span>For this upload</span>
        <div className="ad-seg" role="radiogroup" aria-label="License for this upload">
          {[["free", "Free"], ["premium", "Premium"]].map(([value, label]) => (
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
      </div>
      {batchError && <p className="ad-error">{batchError}</p>}
      <div
        className={`ad-drop ${dragging ? "is-over" : ""}`}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); addFiles(e.dataTransfer.files); }}
      >
        <strong>Drop SVG, PNG or JPG files here</strong>
        <span>
          Each file becomes one part for Create. SVG stays recolorable, PNG keeps its transparency,
          and JPG starts as a background. To add a reusable photo, choose Element → Photos. Icon sets
          are managed on the Icons tab and appear in Create automatically. Pictures over 3000 px are scaled down.
        </span>
        <button onClick={() => input.current?.click()}>Choose files</button>
        <input ref={input} type="file" multiple accept=".svg,.png,.jpg,.jpeg" hidden
               onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
      </div>

      {items.length > 0 && (
        <>
          <div className="ad-bar">
            <UploadProgress run={run} items={items}>
              <span>{items.length} {items.length === 1 ? "file" : "files"}</span>
            </UploadProgress>
            {failedCount > 0 && (
              <button onClick={() => setItems((l) => l.filter((it) => it.status !== "failed"))} disabled={publishing}>
                Remove failed ({failedCount})
              </button>
            )}
            <button onClick={() => setItems([])} disabled={publishing}>Clear all</button>
            <button className="ad-primary" onClick={publishAll} disabled={publishing || ready === 0}>
              {publishing ? "Publishing…" : `Publish ${ready}`}
            </button>
          </div>

          <div className="ad-list">
            {items.map((it) => {
              const locked = publishing || it.status === "done" || it.status === "uploading" || !it.format;
              return (
                <div className={`ad-item is-${it.status === "failed" ? "error" : it.status}`} key={it.base}>
                  <div className="ad-thumb is-icon">{it.thumb && <img src={it.thumb} alt="" />}</div>
                  <div className="ad-fields">
                    <input value={it.title} placeholder="Short title" maxLength={100} disabled={locked} aria-label="Title"
                           onChange={(e) => update(it.base, { title: e.target.value })} />
                    <div className="ad-row">
                      <select value={it.kind} disabled={locked} aria-label="Type"
                              onChange={(e) => update(it.base, { kind: e.target.value, category: e.target.value === "element" ? "graphics" : "" })}>
                        <option value="element">Element</option>
                        <option value="background">Background</option>
                      </select>
                      <select value={it.category} disabled={locked} aria-label="Category"
                              onChange={(e) => update(it.base, { category: e.target.value })}>
                        <option value="" disabled>Category</option>
                        {categoriesOf(it.kind).map((c) => (
                          <option key={c} value={c}>
                            {it.kind === "background" ? backgroundCategoryLabel(c) : elementCategoryLabel(c)}
                          </option>
                        ))}
                      </select>
                      <select value={it.license} disabled={locked} aria-label="License"
                              onChange={(e) => update(it.base, { license: e.target.value })}>
                        <option value="free">Free</option>
                        <option value="premium">Premium</option>
                      </select>
                      {/* read from the file's IPTC mark, as on Photos; saved as ai_generated */}
                      <label className={`ad-ai-chip ${it.aiGenerated ? "on" : ""}`} title="Made with generative AI">
                        <input type="checkbox" checked={Boolean(it.aiGenerated)} disabled={locked}
                               onChange={(e) => update(it.base, { aiGenerated: e.target.checked })} />
                        AI
                      </label>
                    </div>
                    <KeywordField keywords={it.keywords} disabled={locked}
                                  onChange={(keywords) => update(it.base, { keywords })} />
                    <p className="ad-keywords">
                      {it.format} {mb(it.file.size)} · {it.keywords.length}/{MAX_KEYWORDS} keywords
                    </p>
                  </div>
                  <div className="ad-status">
                    <span>{it.message}</span>
                    {it.status === "uploading" && (
                      <div className="ad-progress"><span style={{ width: `${Math.round(it.progress * 100)}%` }} /></div>
                    )}
                    {!(publishing || it.status === "done" || it.status === "uploading") && (
                      <button className="ad-remove" onClick={() => setItems((l) => l.filter((x) => x.base !== it.base))}>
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
  );
}

export default ElementUpload;
