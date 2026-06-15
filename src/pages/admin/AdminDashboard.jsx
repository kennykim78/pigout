import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getDashboard } from "../../services/adminApi";

/**
 * AdminDashboard - 어드민 대시보드 (인덱스 화면).
 * getDashboard() → 6개 카운트 카드 + 최근 활동 목록.
 * MD3 Tailwind 토큰만 사용, 한국어 UI.
 */

const COUNT_CARDS = [
  { key: "totalUsers", label: "전체 사용자" },
  { key: "todayUsers", label: "오늘 가입" },
  { key: "totalFoodRules", label: "음식 룰" },
  { key: "totalFoodCache", label: "음식 캐시" },
  { key: "totalAnalysisCache", label: "분석 캐시" },
  { key: "totalMedicineCache", label: "약 캐시" },
];

const formatCount = (value) => {
  if (typeof value === "number") return value.toLocaleString("ko-KR");
  if (value === null || value === undefined) return "-";
  return String(value);
};

const AdminDashboard = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;

    const fetchDashboard = async () => {
      setLoading(true);
      setError(null);
      try {
        const result = await getDashboard();
        if (!cancelled) setData(result);
      } catch (err) {
        if (!cancelled) {
          setError(
            err?.response?.data?.message ||
              err?.message ||
              "대시보드를 불러오지 못했습니다.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchDashboard();
    return () => {
      cancelled = true;
    };
  }, []);

  const recentActivity = Array.isArray(data?.recentActivity)
    ? data.recentActivity
    : [];

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="mb-6 text-2xl font-bold text-on-surface">대시보드</h1>

      {error && (
        <div className="mb-6 rounded-xl border border-error/30 bg-error-container px-4 py-3 text-sm text-on-error-container">
          {error}
        </div>
      )}

      {/* 카운트 카드 */}
      <section className="mb-8 grid grid-cols-2 gap-4 sm:grid-cols-3">
        {COUNT_CARDS.map((card) => (
          <div
            key={card.key}
            className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5"
          >
            <p className="mb-2 text-sm font-medium text-on-surface-variant">
              {card.label}
            </p>
            {loading ? (
              <div className="h-8 w-16 animate-pulse rounded bg-surface-container-high" />
            ) : (
              <p className="text-3xl font-bold text-secondary">
                {formatCount(data?.[card.key])}
              </p>
            )}
          </div>
        ))}
      </section>

      {/* 최근 활동 */}
      <section>
        <h2 className="mb-3 text-lg font-bold text-on-surface">최근 활동</h2>
        <div className="rounded-xl border border-outline-variant bg-surface-container-lowest">
          {loading ? (
            <div className="flex items-center justify-center gap-3 px-4 py-10 text-on-surface-variant">
              <span className="h-5 w-5 animate-spin rounded-full border-t-2 border-secondary" />
              <span>불러오는 중...</span>
            </div>
          ) : recentActivity.length === 0 ? (
            <div className="px-4 py-10 text-center text-on-surface-variant">
              최근 활동이 없습니다.
            </div>
          ) : (
            <ul className="divide-y divide-outline-variant">
              {recentActivity.map((item, idx) => (
                <li
                  key={idx}
                  className="flex items-center justify-between gap-4 px-4 py-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {item?.type && (
                      <span className="shrink-0 rounded-full bg-secondary-fixed px-2.5 py-0.5 text-xs font-semibold text-on-secondary-fixed">
                        {item.type}
                      </span>
                    )}
                    <span className="truncate text-sm text-on-surface">
                      {item?.message}
                    </span>
                  </div>
                  {item?.time && (
                    <span className="shrink-0 text-xs text-on-surface-variant">
                      {item.time}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Phase 4 운영지표 진입 카드 */}
      <section className="mt-8">
        <h2 className="mb-3 text-lg font-bold text-on-surface">운영 지표</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Link
            to="/admin/metrics/tokens"
            className="group rounded-xl border border-outline-variant bg-surface-container-lowest p-5 transition-colors hover:bg-surface-container-high"
          >
            <p className="mb-1 text-base font-bold text-secondary group-hover:underline">
              AI 토큰·비용
            </p>
            <p className="text-sm text-on-surface-variant">
              일·모델·기능별 토큰 사용량과 예상 비용(USD)을 집계합니다.
            </p>
          </Link>
          <Link
            to="/admin/metrics/ads"
            className="group rounded-xl border border-outline-variant bg-surface-container-lowest p-5 transition-colors hover:bg-surface-container-high"
          >
            <p className="mb-1 text-base font-bold text-secondary group-hover:underline">
              광고 노출
            </p>
            <p className="text-sm text-on-surface-variant">
              일자별 광고 노출량을 집계합니다(네이티브 앱 기준).
            </p>
          </Link>
        </div>
      </section>
    </div>
  );
};

export default AdminDashboard;
