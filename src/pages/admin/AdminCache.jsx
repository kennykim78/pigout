import { useCallback, useEffect, useMemo, useState } from "react";
import {
  clearAllAnalysisCache,
  clearAllFoodCache,
  clearAllMedicineAnalysisCache,
  clearAllMedicineCache,
  clearExpiredAnalysisCache,
  deleteAnalysisCache,
  deleteFoodCache,
  deleteMedicineCache,
  getAnalysisCache,
  getCacheEventStats,
  getFoodCache,
  getMedicineAnalysisCache,
  getMedicineCache,
} from "../../services/adminApi";
import AdminTable from "./components/AdminTable";
import SearchBar from "./components/SearchBar";
import ConfirmModal from "../../components/ConfirmModal";

/**
 * AdminCache - 캐시 관리 (탭형).
 * 음식 / 분석 / 약 / 약분석 캐시 + 이벤트 통계 패널.
 * 각 탭: 목록(AdminTable) + 행별 삭제 + 전체삭제. 모든 파괴적 동작은 ConfirmModal.
 *  - 음식: getFoodCache(search) / deleteFoodCache / clearAllFoodCache
 *  - 분석: getAnalysisCache(search) / deleteAnalysisCache / clearExpired + clearAll
 *  - 약: getMedicineCache() [검색 없음] / deleteMedicineCache / clearAllMedicineCache
 *  - 약분석: getMedicineAnalysisCache() [검색 없음] / clearAllMedicineAnalysisCache (행별 삭제 없음, GAP-3)
 */

const TABS = [
  { key: "food", label: "음식 캐시", searchable: true, rowDelete: true },
  { key: "analysis", label: "분석 캐시", searchable: true, rowDelete: true },
  { key: "medicine", label: "약 캐시", searchable: false, rowDelete: true },
  {
    key: "medicineAnalysis",
    label: "약분석 캐시",
    searchable: false,
    rowDelete: false,
  },
];

const formatCell = (value) => {
  if (value === null || value === undefined || value === "") return "-";
  if (typeof value === "object") return JSON.stringify(value);
  const s = String(value);
  return s.length > 60 ? `${s.slice(0, 60)}…` : s;
};

// 캐시 행에서 표시할 컬럼 키를 데이터에서 추출 (시스템/대용량 키 제외 우선순위)
const PREFERRED_KEYS = [
  "id",
  "food_name",
  "medicine_name",
  "name",
  "cache_key",
  "query",
  "hit_count",
  "expires_at",
  "created_at",
  "updated_at",
];

const AdminCache = () => {
  const [tab, setTab] = useState("food");
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");

  const [pendingDelete, setPendingDelete] = useState(null); // {id, label}
  const [pendingClear, setPendingClear] = useState(null); // {action, label, message}
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState(null);

  const [stats, setStats] = useState(null);
  const [statsLoading, setStatsLoading] = useState(true);

  const activeTab = TABS.find((t) => t.key === tab) || TABS[0];

  const fetchRows = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let result;
      if (tab === "food") result = await getFoodCache(search || undefined);
      else if (tab === "analysis")
        result = await getAnalysisCache(search || undefined);
      else if (tab === "medicine") result = await getMedicineCache();
      else result = await getMedicineAnalysisCache();
      setRows(Array.isArray(result?.caches) ? result.caches : []);
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "캐시를 불러오지 못했습니다.",
      );
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [tab, search]);

  useEffect(() => {
    fetchRows();
  }, [fetchRows]);

  // 이벤트 통계 (1회 로드)
  useEffect(() => {
    let cancelled = false;
    const fetchStats = async () => {
      setStatsLoading(true);
      try {
        const result = await getCacheEventStats(7);
        if (!cancelled) setStats(result);
      } catch (err) {
        if (!cancelled) setStats(null);
      } finally {
        if (!cancelled) setStatsLoading(false);
      }
    };
    fetchStats();
    return () => {
      cancelled = true;
    };
  }, []);

  const switchTab = (key) => {
    setTab(key);
    setSearch("");
    setActionError(null);
  };

  // 표시 컬럼 결정 (현재 행 데이터 기반)
  const columns = useMemo(() => {
    const present = new Set();
    rows.forEach((r) => Object.keys(r || {}).forEach((k) => present.add(k)));
    let keys = PREFERRED_KEYS.filter((k) => present.has(k));
    if (keys.length === 0) keys = Array.from(present).slice(0, 4);
    else keys = keys.slice(0, 5);

    const cols = keys.map((key) => ({
      key,
      label: key,
      render: (row) => (
        <span className="block max-w-[240px] truncate text-on-surface">
          {formatCell(row[key])}
        </span>
      ),
    }));

    if (activeTab.rowDelete) {
      cols.push({
        key: "_actions",
        label: "관리",
        render: (row) => (
          <button
            type="button"
            onClick={() => {
              setActionError(null);
              setPendingDelete({
                id: row.id,
                label:
                  row.food_name ||
                  row.medicine_name ||
                  row.name ||
                  row.cache_key ||
                  row.id,
              });
            }}
            className="rounded-lg border border-error px-3 py-1.5 text-xs font-semibold text-error transition-colors hover:bg-error-container"
          >
            삭제
          </button>
        ),
      });
    }
    return cols;
  }, [rows, activeTab]);

  const deleteRowApi = (id) => {
    if (tab === "food") return deleteFoodCache(id);
    if (tab === "analysis") return deleteAnalysisCache(id);
    if (tab === "medicine") return deleteMedicineCache(id);
    return Promise.reject(new Error("삭제할 수 없습니다."));
  };

  const handleDelete = async () => {
    if (!pendingDelete) return;
    setBusy(true);
    setActionError(null);
    try {
      await deleteRowApi(pendingDelete.id);
      setPendingDelete(null);
      await fetchRows();
    } catch (err) {
      setActionError(
        err?.response?.data?.message ||
          err?.message ||
          "삭제에 실패했습니다.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleClear = async () => {
    if (!pendingClear) return;
    setBusy(true);
    setActionError(null);
    try {
      await pendingClear.action();
      setPendingClear(null);
      await fetchRows();
    } catch (err) {
      setActionError(
        err?.response?.data?.message ||
          err?.message ||
          "작업에 실패했습니다.",
      );
    } finally {
      setBusy(false);
    }
  };

  // 탭별 전체삭제(클리어) 버튼들
  const clearButtons = useMemo(() => {
    if (tab === "food")
      return [
        {
          label: "전체 삭제",
          action: clearAllFoodCache,
          message: "모든 음식 캐시를 삭제하시겠습니까?",
        },
      ];
    if (tab === "analysis")
      return [
        {
          label: "만료분 삭제",
          action: clearExpiredAnalysisCache,
          message: "만료된 분석 캐시를 삭제하시겠습니까?",
        },
        {
          label: "전체 삭제",
          action: clearAllAnalysisCache,
          message: "모든 분석 캐시를 삭제하시겠습니까?",
        },
      ];
    if (tab === "medicine")
      return [
        {
          label: "전체 삭제",
          action: clearAllMedicineCache,
          message: "모든 약 캐시를 삭제하시겠습니까?",
        },
      ];
    return [
      {
        label: "전체 삭제",
        action: clearAllMedicineAnalysisCache,
        message: "모든 약분석 캐시를 삭제하시겠습니까?",
      },
    ];
  }, [tab]);

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="mb-6 text-2xl font-bold text-on-surface">캐시 관리</h1>

      {/* 이벤트 통계 패널 */}
      <section className="mb-6">
        <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5">
          <h2 className="mb-3 text-sm font-bold text-on-surface-variant">
            최근 7일 캐시 이벤트
          </h2>
          {statsLoading ? (
            <div className="h-6 w-40 animate-pulse rounded bg-surface-container-high" />
          ) : !stats ? (
            <p className="text-sm text-on-surface-variant">
              통계를 불러올 수 없습니다.
            </p>
          ) : (
            <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-words text-xs text-on-surface">
              {JSON.stringify(stats, null, 2)}
            </pre>
          )}
        </div>
      </section>

      {/* 탭 */}
      <div className="mb-4 flex flex-wrap gap-1 border-b border-outline-variant">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => switchTab(t.key)}
            className={[
              "rounded-t-lg px-4 py-2.5 text-sm font-semibold transition-colors",
              tab === t.key
                ? "border-b-2 border-secondary text-secondary"
                : "text-on-surface-variant hover:bg-surface-container-high",
            ].join(" ")}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-error/30 bg-error-container px-4 py-3 text-sm text-on-error-container">
          {error}
        </div>
      )}

      {/* 검색 + 전체삭제 버튼 */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        {activeTab.searchable ? (
          <SearchBar placeholder="검색..." onSearch={setSearch} />
        ) : (
          <div />
        )}
        <div className="flex gap-2">
          {clearButtons.map((btn) => (
            <button
              key={btn.label}
              type="button"
              onClick={() => {
                setActionError(null);
                setPendingClear(btn);
              }}
              className="rounded-lg border border-error px-4 py-2 text-sm font-semibold text-error transition-colors hover:bg-error-container"
            >
              {btn.label}
            </button>
          ))}
        </div>
      </div>

      <AdminTable
        columns={columns}
        rows={rows}
        loading={loading}
        emptyText="캐시가 없습니다."
      />

      <p className="py-3 text-sm text-on-surface-variant">총 {rows.length}건</p>

      {/* 행 삭제 확인 */}
      <ConfirmModal
        open={!!pendingDelete}
        danger
        title="캐시 삭제"
        message={
          busy
            ? "삭제 중입니다..."
            : `"${pendingDelete?.label || ""}" 캐시를 삭제하시겠습니까?${
                actionError ? `\n\n${actionError}` : ""
              }`
        }
        confirmText="삭제"
        onConfirm={handleDelete}
        onCancel={() => !busy && setPendingDelete(null)}
      />

      {/* 전체/만료 삭제 확인 */}
      <ConfirmModal
        open={!!pendingClear}
        danger
        title={pendingClear?.label || "캐시 삭제"}
        message={
          busy
            ? "처리 중입니다..."
            : `${pendingClear?.message || ""}\n이 작업은 되돌릴 수 없습니다.${
                actionError ? `\n\n${actionError}` : ""
              }`
        }
        confirmText="삭제"
        onConfirm={handleClear}
        onCancel={() => !busy && setPendingClear(null)}
      />
    </div>
  );
};

export default AdminCache;
