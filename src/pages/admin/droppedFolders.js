// The files of a drop with the folder each came from. A drop of one set's
// folder with a subfolder per style (Halloween/outline, Halloween/glyph)
// comes back as groups, one per folder that holds SVGs; a drop of loose
// files is one group. Browsers without folder entries give one group.
const readAll = (reader) =>
  new Promise((resolve, reject) => {
    const all = [];
    // readEntries hands out at most 100 at a time
    const next = () => reader.readEntries((batch) => {
      if (!batch.length) resolve(all);
      else {
        all.push(...batch);
        next();
      }
    }, reject);
    next();
  });

const fileOf = (entry) => new Promise((resolve, reject) => entry.file(resolve, reject));

async function walk(entry, folder, out) {
  if (entry.isFile) {
    out.push({ file: await fileOf(entry), folder });
  } else if (entry.isDirectory) {
    for (const child of await readAll(entry.createReader())) await walk(child, entry.name, out);
  }
}

// [{ folder, files }], folders in name order
export async function droppedGroups(dataTransfer, accept = () => true) {
  const entries = [...(dataTransfer.items ?? [])].map((item) => item.webkitGetAsEntry?.()).filter(Boolean);
  if (!entries.some((e) => e.isDirectory)) return [{ folder: "", files: [...dataTransfer.files].filter(accept) }];
  const found = [];
  for (const entry of entries) await walk(entry, "", found);
  const groups = new Map();
  for (const { file, folder } of found) {
    if (!accept(file)) continue;
    if (!groups.has(folder)) groups.set(folder, []);
    groups.get(folder).push(file);
  }
  return [...groups.entries()]
    .map(([folder, files]) => ({ folder, files }))
    .sort((a, b) => a.folder.localeCompare(b.folder));
}
