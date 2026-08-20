import { useCallback, useEffect, useState } from "react";
import { deleteFoodAnalysis, getFoodAnalysis } from "../../services/adminApi";
import AdminTable from "./components/AdminTable";
import Pagination from "./components/Pagination";
import SearchBar from "./components/SearchBar";
import ConfirmModal from "../../components/ConfirmModal";

/**
 * AdminAnalysis - 음식 분석기록 관리 (food-analysis 전용).
 * getFoodAnalysis(page, limit, search) → { analyses, total, page, limit }.
 * 행 클릭 → 상세 모달. 삭제 → ConfirmModal → deleteFoodAnalysis.
 * (전체 삭제 / 약 분석 목록은 MVP 범위 밖)
 */

const LIMIT = 20;

const formatDateTime = (value) => {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString("ko-KR");
};

const COLUMNS = [
  {
    key: "food_name",
    label: "음식명",
    render: (row) => (
      <span className="font-semibold text-on-surface">
        {row.food_name || "(이름 없음)"}
      </span>
    ),
  },
  {
    key: "nickname",
    label: "사용자",
    render: (row) => row?.users?.nickname || "-",
  },
  {
    key: "score",
    label: "점수",
    render: (row) => (typeof row.score === "number" ? row.score : "-"),
  },
  {
    key: "created_at",
    label: "분석일",
    render: (row) => (
      <span className="whitespace-nowrap text-on-surface-variant">
        {formatDateTime(row.created_at)}
      </span>
    ),
  },
];

const AdminAnalysis = () => {
  const [analyses, setAnalyses] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [detail, setDetail] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState(null);

  const fetchAnalyses = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getFoodAnalysis(page, LIMIT, search || undefined);
      setAnalyses(Array.isArray(result?.analyses) ? result.analyses : []);
      setTotal(typeof result?.total === "number" ? result.total : 0);
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "분석기록을 불러오지 못했습니다.",
      );
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    fetchAnalyses();
  }, [fetchAnalyses]);

  const handleSearch = useCallback((term) => {
    setSearch(term);
    setPage(1);
  }, []);

  const handleDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    setActionError(null);
    try {
      await deleteFoodAnalysis(pendingDelete.id);
      setPendingDelete(null);
      setDetail(null);
      await fetchAnalyses();
    } catch (err) {
      setActionError(
        err?.response?.data?.message ||
          err?.message ||
          "삭제에 실패했습니다.",
      );
    } finally {
      setDeleting(false);
    }
  };

  const columnsWithActions = [
    ...COLUMNS,
    {
      key: "_actions",
      label: "관리",
      render: (row) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setActionError(null);
            setPendingDelete(row);
          }}
          className="rounded-lg border border-error px-3 py-1.5 text-xs font-semibold text-error transition-colors hover:bg-error-container"
        >
          삭제
        </button>
      ),
    },
  ];

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="mb-6 text-2xl font-bold text-on-surface">
        분석기록 관리
      </h1>

      {error && (
        <div className="mb-4 rounded-xl border border-error/30 bg-error-container px-4 py-3 text-sm text-on-error-container">
          {error}
        </div>
      )}

      <div className="mb-4">
        <SearchBar placeholder="음식명 검색..." onSearch={handleSearch} />
      </div>

      <AdminTable
        columns={columnsWithActions}
        rows={analyses}
        loading={loading}
        emptyText="분석기록이 없습니다."
        onRowClick={(row) => setDetail(row)}
      />

      <Pagination
        page={page}
        total={total}
        limit={LIMIT}
        onPageChange={setPage}
      />

      {/* 상세 모달 */}
      {detail && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-6">
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-[2px]"
            onClick={() => setDetail(null)}
          />
          <div className="relative max-h-[80vh] w-full max-w-lg overflow-y-auto rounded-[24px] bg-surface-container-lowest p-6 shadow-2xl">
            <h2 className="mb-1 text-lg font-bold text-on-surface">
              {detail.food_name || "분석 상세"}
            </h2>
            <p className="mb-4 text-xs text-on-surface-variant">
              {detail?.users?.nickname || "-"} ·{" "}
              {formatDateTime(detail.created_at)}
            </p>
            <pre className="max-h-[50vh] overflow-auto whitespace-pre-wrap break-words rounded-lg bg-surface-container-low p-4 text-xs text-on-surface">
              {JSON.stringify(detail, null, 2)}
            </pre>
            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={() => setDetail(null)}
                className="h-[48px] flex-1 rounded-xl border border-outline bg-surface-container-low font-bold text-on-surface-variant transition-transform active:scale-[0.98]"
              >
                닫기
              </button>
              <button
                type="button"
                onClick={() => {
                  setActionError(null);
                  setPendingDelete(detail);
                }}
                className="h-[48px] flex-1 rounded-xl bg-error font-bold text-white shadow-md transition-transform active:scale-[0.98]"
              >
                삭제
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 삭제 확인 */}
      <ConfirmModal
        open={!!pendingDelete}
        danger
        title="분석기록 삭제"
        message={
          deleting
            ? "삭제 중입니다..."
            : `"${pendingDelete?.food_name || ""}" 분석기록을 삭제하시겠습니까?\n이 작업은 되돌릴 수 없습니다.${
                actionError ? `\n\n${actionError}` : ""
              }`
        }
        confirmText="삭제"
        onConfirm={handleDelete}
        onCancel={() => !deleting && setPendingDelete(null)}
      />
    </div>
  );
};

export default AdminAnalysis;
