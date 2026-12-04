// After publishing, the published cards leave the list and this note stays,
// as on The Noun Project: nothing to clear by hand. Failed files stay below,
// and the note names them with the reason (a slow or lost connection), as
// Google Drive's upload panel does, so it's clear which ones to try again.
// It shows after every run, even one where nothing went up.

const FAILED = new Set(["error", "failed"]);
// the first few by name; the rest are counted
const SHOWN = 8;

const nameOf = (it) => it.base ?? it.key ?? it.title ?? "Untitled";
// the browser's words for a lost connection ("Failed to fetch" in Chrome,
// "Load failed" in Safari), said plainly
const reasonOf = (message = "") =>
  /failed to fetch|load failed|network|timed? ?out|aborted/i.test(message) ? "Connection lost or too slow" : message;

function DoneNote({ finished, noun, items = [], onClose }) {
  if (!finished) return null;
  const { published, where } = finished;
  // the rows that are still failed now (one tried again and published, or
  // removed, leaves the list)
  const failedRows = items.filter((it) => FAILED.has(it.status));
  const failed = failedRows.length;
  if (!published && !failed) return null;
  return (
    <div className={`ad-done ${failed ? "has-failed" : ""}`} role="status">
      <span className="ad-done-check" aria-hidden="true">{published ? "✓" : "!"}</span>
      <div>
        <strong>
          {published ? `Done · ${published} ${published === 1 ? noun[0] : noun[1]} published` : "Nothing was published"}
          {failed ? ` · ${failed} failed` : ""}
        </strong>
        <span>
          {where && published ? `In ${where}. ` : ""}
          {failed ? "They stay below: check the connection, then press Publish to try them again." : "They're on the site now."}
        </span>
        {failed > 0 && (
          <ul className="ad-done-failed">
            {failedRows.slice(0, SHOWN).map((it) => (
              <li key={nameOf(it)}>
                <b>{nameOf(it)}</b>
                {it.message ? ` · ${reasonOf(it.message)}` : ""}
              </li>
            ))}
            {failed > SHOWN && <li>and {failed - SHOWN} more below</li>}
          </ul>
        )}
      </div>
      <button onClick={onClose} aria-label="Close">×</button>
    </div>
  );
}

export default DoneNote;
