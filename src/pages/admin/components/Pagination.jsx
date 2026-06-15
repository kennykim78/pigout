/**
 * Pagination - 이전/다음 + 페이지 정보.
 * 경계에서 안전하게 no-op.
 *
 * Props:
 *  - page: number (1-base)
 *  - total: number (전체 항목 수)
 *  - limit: number (페이지당 항목 수)
 *  - onPageChange: (nextPage) => void
 */

const Pagination = ({ page = 1, total = 0, limit = 20, onPageChange }) => {
  const safeLimit = limit > 0 ? limit : 1;
  const totalPages = Math.max(1, Math.ceil(total / safeLimit));
  const current = Math.min(Math.max(1, page), totalPages);

  const canPrev = current > 1;
  const canNext = current < totalPages;

  const go = (next) => {
    if (next < 1 || next > totalPages || next === current) return;
    if (typeof onPageChange === "function") onPageChange(next);
  };

  const btn =
    "rounded-lg border border-outline px-4 py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 enabled:hover:bg-surface-container-high text-on-surface-variant";

  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <button
        type="button"
        onClick={() => go(current - 1)}
        disabled={!canPrev}
        className={btn}
      >
        이전
      </button>

      <span className="text-sm text-on-surface-variant">
        {current} / {totalPages} 페이지
        <span className="ml-2 text-on-surface-variant/70">(총 {total}건)</span>
      </span>

      <button
        type="button"
        onClick={() => go(current + 1)}
        disabled={!canNext}
        className={btn}
      >
        다음
      </button>
    </div>
  );
};

export default Pagination;
