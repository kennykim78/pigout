import { useCallback, useEffect, useMemo, useState } from "react";
import AdminTable from "./components/AdminTable";
import { getAdImpressions } from "../../services/adminApi";

/**
 * AdminMetricsAds - 광고 노출량 운영지표 (Phase 4 D3).
 * from/to 날짜 범위로 GET /admin/metrics/ad-impressions 일자별 노출 집계 조회.
 * 일별 노출수 테이블(+ad_type 분리) + 기간 합계 카드.
 * 광고 노출은 네이티브 앱에서만 적재되므로 빈 상태 안내 문구 포함.
 * MD3 Tailwind 토큰만, 한국어 UI.
 */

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

const fromBoundary = (dateStr) =>
  dateStr ? new Date(`${dateStr}T00:00:00`).toISOString() : undefined;
const toBoundary = (dateStr) =>
  dateStr ? new Date(`${dateStr}T23:59:59.999`).toISOString() : undefined;

const AD_TYPE_LABEL = {
  banner: "배너",
  rewarded_interstitial: "리워드 전면",
};

const fmtInt = (n) => (Number(n) || 0).toLocaleString("ko-KR");

const AdminMetricsAds = () => {
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(defaultTo);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchImpressions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getAdImpressions({
        from: fromBoundary(from),
        to: toBoundary(to),
      });
      setData(result);
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "광고 노출 지표를 불러오지 못했습니다.",
      );
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => {
    fetchImpressions();
  }, [fetchImpressions]);

  const days = Array.isArray(data?.days) ? data.days : [];
  const total = Number(data?.total) || 0;

  // 응답에 등장한 모든 ad_type 수집 → 동적 컬럼
  const adTypes = useMemo(() => {
    const set = new Set();
    days.forEach((d) => {
      Object.keys(d?.byAdType || {}).forEach((t) => set.add(t));
    });
    return Array.from(set).sort();
  }, [days]);

  const columns = useMemo(() => {
    const base = [
      { key: "day", label: "날짜" },
      {
        key: "total",
        label: "총 노출",
        render: (row) => (
          <span className="font-semibold text-on-surface">
            {fmtInt(row.total)}
          </span>
        ),
      },
    ];
    const adTypeCols = adTypes.map((t) => ({
      key: `adType_${t}`,
      label: AD_TYPE_LABEL[t] || t,
      render: (row) => fmtInt(row?.byAdType?.[t]),
    }));
    return [...base, ...adTypeCols];
  }, [adTypes]);

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="mb-6 text-2xl font-bold text-on-surface">광고 노출</h1>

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
      </section>

      {error && (
        <div className="mb-6 rounded-xl border border-error/30 bg-error-container px-4 py-3 text-sm text-on-error-container">
          {error}
        </div>
      )}

      {/* 기간 합계 카드 */}
      <section className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5">
          <p className="mb-2 text-sm font-medium text-on-surface-variant">
            총 노출수
          </p>
          {loading ? (
            <div className="h-8 w-20 animate-pulse rounded bg-surface-container-high" />
          ) : (
            <p className="text-3xl font-bold text-secondary">{fmtInt(total)}</p>
          )}
        </div>
      </section>

      {/* 일별 노출 테이블 */}
      <AdminTable
        columns={columns}
        rows={days}
        loading={loading}
        emptyText="해당 기간의 광고 노출 기록이 없습니다."
      />

      {/* 빈 상태 안내: 노출은 네이티브 앱에서만 적재됨 */}
      {!loading && days.length === 0 && !error && (
        <p className="mt-3 text-center text-xs text-on-surface-variant">
          광고 노출은 네이티브(안드로이드) 앱에서만 기록됩니다. 웹에서는
          집계되지 않습니다.
        </p>
      )}
    </div>
  );
};

export default AdminMetricsAds;
