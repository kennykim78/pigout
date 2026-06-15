import { useCallback, useEffect, useMemo, useState } from "react";
import AdminTable from "./components/AdminTable";
import { getAiUsage } from "../../services/adminApi";

/**
 * AdminMetricsTokens - AI 토큰/비용 운영지표 (Phase 4 D2).
 * from/to 날짜 범위 + groupBy(일/모델/기능) 토글로 GET /admin/metrics/ai-usage 집계 조회.
 * 그룹 행 테이블(prompt/candidates/total 토큰 + est_cost_usd) + 기간 합계 요약 카드.
 * MD3 Tailwind 토큰만, 한국어 UI. 로딩/에러/빈 상태 처리.
 */

// YYYY-MM-DD (로컬 기준)
const toDateInput = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const defaultFrom = () => {
  const d = new Date();
  d.setDate(d.getDate() - 6); // 최근 7일 (오늘 포함)
  return toDateInput(d);
};
const defaultTo = () => toDateInput(new Date());

// 날짜 입력(YYYY-MM-DD) → 하루 전체를 포함하는 ISO 경계
const fromBoundary = (dateStr) =>
  dateStr ? new Date(`${dateStr}T00:00:00`).toISOString() : undefined;
const toBoundary = (dateStr) =>
  dateStr ? new Date(`${dateStr}T23:59:59.999`).toISOString() : undefined;

const GROUP_OPTIONS = [
  { value: "day", label: "일" },
  { value: "model", label: "모델" },
  { value: "feature", label: "기능" },
];

const GROUP_HEADER = {
  day: "날짜",
  model: "모델",
  feature: "기능",
};

const fmtInt = (n) => (Number(n) || 0).toLocaleString("ko-KR");
const fmtUsd = (n) => `$${(Number(n) || 0).toFixed(4)}`;

const AdminMetricsTokens = () => {
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(defaultTo);
  const [groupBy, setGroupBy] = useState("day");

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchUsage = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getAiUsage({
        from: fromBoundary(from),
        to: toBoundary(to),
        groupBy,
      });
      setData(result);
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "토큰 지표를 불러오지 못했습니다.",
      );
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [from, to, groupBy]);

  useEffect(() => {
    fetchUsage();
  }, [fetchUsage]);

  const groups = Array.isArray(data?.groups) ? data.groups : [];
  const total = data?.total || {};

  // 인라인 막대 정규화 기준: 그룹 중 최대 totalTokens
  const maxTotal = useMemo(
    () => groups.reduce((max, g) => Math.max(max, Number(g.totalTokens) || 0), 0),
    [groups],
  );

  const columns = [
    { key: "key", label: GROUP_HEADER[groupBy] || "그룹" },
    {
      key: "promptTokens",
      label: "프롬프트",
      render: (row) => fmtInt(row.promptTokens),
    },
    {
      key: "candidatesTokens",
      label: "응답",
      render: (row) => fmtInt(row.candidatesTokens),
    },
    {
      key: "totalTokens",
      label: "총 토큰",
      render: (row) => (
        <div className="min-w-[140px]">
          <div className="mb-1 font-semibold text-on-surface">
            {fmtInt(row.totalTokens)}
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-container-high">
            <div
              className="h-full rounded-full bg-secondary"
              style={{
                width: `${
                  maxTotal > 0
                    ? Math.max(2, (Number(row.totalTokens) / maxTotal) * 100)
                    : 0
                }%`,
              }}
            />
          </div>
        </div>
      ),
    },
    {
      key: "estCostUsd",
      label: "비용(USD)",
      render: (row) => fmtUsd(row.estCostUsd),
    },
    { key: "count", label: "호출수", render: (row) => fmtInt(row.count) },
  ];

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="mb-6 text-2xl font-bold text-on-surface">AI 토큰·비용</h1>

      {/* 필터 */}
      <section className="mb-6 flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-on-surface-variant">시작일</span>
          <input
            type="date"
            value={from}
            max={to}
            onChange={(e) => setFrom(e.target.value)}
            className="rounded-lg border border-outline bg-surface-container-lowest px-3 py-2 text-on-surface outline-none focus:border-secondary"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-on-surface-variant">종료일</span>
          <input
            type="date"
            value={to}
            min={from}
            onChange={(e) => setTo(e.target.value)}
            className="rounded-lg border border-outline bg-surface-container-lowest px-3 py-2 text-on-surface outline-none focus:border-secondary"
          />
        </label>

        <div className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-on-surface-variant">그룹화</span>
          <div className="inline-flex overflow-hidden rounded-lg border border-outline">
            {GROUP_OPTIONS.map((opt, idx) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setGroupBy(opt.value)}
                className={[
                  "px-4 py-2 text-sm font-semibold transition-colors",
                  idx > 0 ? "border-l border-outline" : "",
                  groupBy === opt.value
                    ? "bg-secondary text-on-secondary"
                    : "bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container-high",
                ].join(" ")}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {error && (
        <div className="mb-6 rounded-xl border border-error/30 bg-error-container px-4 py-3 text-sm text-on-error-container">
          {error}
        </div>
      )}

      {/* 기간 합계 요약 카드 */}
      <section className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5">
          <p className="mb-2 text-sm font-medium text-on-surface-variant">
            총 토큰
          </p>
          {loading ? (
            <div className="h-8 w-20 animate-pulse rounded bg-surface-container-high" />
          ) : (
            <p className="text-3xl font-bold text-secondary">
              {fmtInt(total.totalTokens)}
            </p>
          )}
        </div>
        <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5">
          <p className="mb-2 text-sm font-medium text-on-surface-variant">
            총 비용(USD)
          </p>
          {loading ? (
            <div className="h-8 w-20 animate-pulse rounded bg-surface-container-high" />
          ) : (
            <p className="text-3xl font-bold text-secondary">
              {fmtUsd(total.estCostUsd)}
            </p>
          )}
        </div>
        <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5">
          <p className="mb-2 text-sm font-medium text-on-surface-variant">
            총 호출수
          </p>
          {loading ? (
            <div className="h-8 w-20 animate-pulse rounded bg-surface-container-high" />
          ) : (
            <p className="text-3xl font-bold text-secondary">
              {fmtInt(total.count)}
            </p>
          )}
        </div>
      </section>

      {/* 그룹 테이블 */}
      <AdminTable
        columns={columns}
        rows={groups}
        loading={loading}
        emptyText="해당 기간의 AI 사용 기록이 없습니다."
      />
    </div>
  );
};

export default AdminMetricsTokens;
