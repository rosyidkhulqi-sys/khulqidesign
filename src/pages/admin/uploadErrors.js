// the browser's words for a lost connection ("Failed to fetch" in Chrome,
// "Load failed" in Safari), said plainly; every upload tab shows its errors
// through this
export const reasonOf = (message = "") =>
  /failed to fetch|load failed|network|timed? ?out|aborted/i.test(message) ? "Connection lost or too slow" : message;
