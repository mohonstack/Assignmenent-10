'use client';

/**
 * Pagination bar — info text ("Page 1 of 3 · 12 requests") plus prev /
 * numbered / next buttons. Renders the info line even for a single page so
 * the user always sees the total; buttons only appear when there is more
 * than one page.
 *
 * @param {{page: number, totalPages: number, total: number,
 *          onPage: (page: number) => void, label?: string}} props
 */

/** Up to 5 page numbers centred on the current page. */
function pageWindow(page, totalPages) {
  const start = Math.max(1, Math.min(page - 2, totalPages - 4));
  const end = Math.min(totalPages, start + 4);
  const pages = [];
  for (let i = start; i <= end; i += 1) pages.push(i);
  return pages;
}

export default function Pagination({ page = 1, totalPages = 1, total = 0, onPage, label = 'requests' }) {
  const go = (next) => {
    if (next >= 1 && next <= totalPages && next !== page && onPage) onPage(next);
  };

  return (
    <nav
      className="flex flex-wrap items-center justify-between gap-3 pt-4"
      aria-label="Pagination"
      data-testid="pagination"
    >
      <span className="text-sm text-base-content/70" data-testid="pagination-info">
        Page {page} of {totalPages} · {total} {label}
      </span>
      {totalPages > 1 && (
        <div className="join">
          <button
            type="button"
            className="btn btn-sm join-item"
            onClick={() => go(page - 1)}
            disabled={page <= 1}
            aria-label="Previous page"
            data-testid="page-prev"
          >
            «
          </button>
          {pageWindow(page, totalPages).map((p) => (
            <button
              key={p}
              type="button"
              className={`btn btn-sm join-item ${p === page ? 'btn-active' : ''}`}
              onClick={() => go(p)}
              aria-current={p === page ? 'page' : undefined}
              data-testid={`page-${p}`}
            >
              {p}
            </button>
          ))}
          <button
            type="button"
            className="btn btn-sm join-item"
            onClick={() => go(page + 1)}
            disabled={page >= totalPages}
            aria-label="Next page"
            data-testid="page-next"
          >
            »
          </button>
        </div>
      )}
    </nav>
  );
}
