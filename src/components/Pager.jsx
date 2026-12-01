// The end of a library grid: while the page is still arriving, a marker that
// asks for more as it nears the screen (useCatalogPages); once it's all
// there, the page numbers. A page number goes back to the top, as stock
// sites do.
function Pager({ currentPage, totalPages, onPage, hasMore, loadingMore = false, sentinel }) {
  if (hasMore) {
    return (
      <div ref={sentinel} className="grid-more" aria-hidden="true">
        {loadingMore && <span className="grid-more-dot" />}
      </div>
    );
  }
  if (totalPages <= 1) return null;
  const go = (p) => {
    onPage(p);
    window.scrollTo({ top: 0 });
  };
  return (
    <div className="pagination">
      <button className="page-arrow" onClick={() => go(Math.max(1, currentPage - 1))} disabled={currentPage === 1} aria-label="Previous page">‹</button>
      {Array.from({ length: totalPages }, (_, i) => i + 1)
        .slice(Math.max(0, currentPage - 3), Math.min(totalPages, currentPage + 2))
        .map((p) => (
          <button key={p} className={`page-number ${currentPage === p ? "active" : ""}`} onClick={() => go(p)}>{p}</button>
        ))}
      <button className="page-arrow" onClick={() => go(Math.min(totalPages, currentPage + 1))} disabled={currentPage === totalPages} aria-label="Next page">›</button>
    </div>
  );
}

export default Pager;
