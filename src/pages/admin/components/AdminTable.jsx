/**
 * AdminTable - 어드민 공용 테이블.
 * MD3 Tailwind 토큰만 사용. 로딩/빈 상태 포함.
 *
 * Props:
 *  - columns: Array<{ key: string, label: string, render?: (row) => ReactNode }>
 *  - rows: Array<object>
 *  - loading?: boolean
 *  - emptyText?: string
 *  - onRowClick?: (row) => void
 */

const AdminTable = ({
  columns = [],
  rows = [],
  loading = false,
  emptyText = "데이터가 없습니다.",
  onRowClick,
}) => {
  const colCount = columns.length || 1;
  const clickable = typeof onRowClick === "function";

  return (
    <div className="overflow-x-auto rounded-xl border border-outline-variant bg-surface-container-lowest">
      <table className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-outline-variant bg-surface-container-low">
            {columns.map((col) => (
              <th
                key={col.key}
                className="px-4 py-3 font-semibold text-on-surface-variant whitespace-nowrap"
              >
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {loading ? (
            <tr>
              <td colSpan={colCount} className="px-4 py-12 text-center">
                <div className="flex items-center justify-center gap-3 text-on-surface-variant">
                  <span className="h-5 w-5 animate-spin rounded-full border-t-2 border-secondary" />
                  <span>불러오는 중...</span>
                </div>
              </td>
            </tr>
          ) : rows.length === 0 ? (
            <tr>
              <td
                colSpan={colCount}
                className="px-4 py-12 text-center text-on-surface-variant"
              >
                {emptyText}
              </td>
            </tr>
          ) : (
            rows.map((row, rowIndex) => (
              <tr
                key={row.id ?? rowIndex}
                onClick={clickable ? () => onRowClick(row) : undefined}
                className={[
                  "border-b border-outline-variant last:border-b-0",
                  clickable
                    ? "cursor-pointer transition-colors hover:bg-surface-container-high"
                    : "",
                ].join(" ")}
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className="px-4 py-3 text-on-surface align-top"
                  >
                    {col.render ? col.render(row) : row[col.key]}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
};

export default AdminTable;
