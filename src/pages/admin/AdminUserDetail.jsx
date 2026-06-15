import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  deleteUser,
  getUserHistory,
  getUserStatus,
  updateUser,
} from "../../services/adminApi";
import AdminTable from "./components/AdminTable";
import Pagination from "./components/Pagination";
import ConfirmModal from "./components/ConfirmModal";

/**
 * AdminUserDetail - 사용자 상세 (질병·약 정보 + 분석 이력).
 * getUserStatus(id) → 형태 미정(방어적 렌더), getUserHistory(id, page, limit) → 페이지네이션.
 * 수정: updateUser (모달 폼) / 삭제: deleteUser (ConfirmModal → 성공 시 목록으로 복귀).
 */

const LIMIT = 20;

const formatDateTime = (value) => {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString("ko-KR");
};

const isPlainObject = (v) =>
  v !== null && typeof v === "object" && !Array.isArray(v);

// 미정 형태의 status 객체를 방어적으로 평탄화 렌더
const renderStatusValue = (value) => {
  if (value === null || value === undefined || value === "") return "-";
  if (Array.isArray(value))
    return value.length > 0 ? value.join(", ") : "-";
  if (isPlainObject(value)) return JSON.stringify(value);
  return String(value);
};

const HISTORY_COLUMNS = [
  {
    key: "name",
    label: "항목",
    render: (row) => (
      <span className="font-medium text-on-surface">{row.name || "-"}</span>
    ),
  },
  {
    key: "type",
    label: "유형",
    render: (row) => (
      <span className="rounded-full bg-secondary-fixed px-2.5 py-0.5 text-xs font-semibold text-on-secondary-fixed">
        {row.type || "기타"}
      </span>
    ),
  },
  {
    key: "lifeChangeDays",
    label: "수명변화(일)",
    render: (row) =>
      typeof row.lifeChangeDays === "number" ? row.lifeChangeDays : "-",
  },
  {
    key: "time",
    label: "시각",
    render: (row) => (
      <span className="whitespace-nowrap text-on-surface-variant">
        {row.time || formatDateTime(row.createdAt)}
      </span>
    ),
  },
];

const AdminUserDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const [status, setStatus] = useState(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState(null);

  const [history, setHistory] = useState([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyLoading, setHistoryLoading] = useState(true);

  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    nickname: "",
    age: "",
    gender: "",
    diseases: "",
  });
  const [saving, setSaving] = useState(false);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState(null);

  // 상태(질병·약) 로드
  useEffect(() => {
    let cancelled = false;
    const fetchStatus = async () => {
      setStatusLoading(true);
      setStatusError(null);
      try {
        const result = await getUserStatus(id);
        if (!cancelled) setStatus(result);
      } catch (err) {
        if (!cancelled) {
          setStatusError(
            err?.response?.data?.message ||
              err?.message ||
              "사용자 정보를 불러오지 못했습니다.",
          );
        }
      } finally {
        if (!cancelled) setStatusLoading(false);
      }
    };
    fetchStatus();
    return () => {
      cancelled = true;
    };
  }, [id]);

  // 분석 이력 로드 (그룹화된 historyList → 항목 평탄화)
  useEffect(() => {
    let cancelled = false;
    const fetchHistory = async () => {
      setHistoryLoading(true);
      try {
        const result = await getUserHistory(id, historyPage, LIMIT);
        if (cancelled) return;
        const groups = Array.isArray(result?.historyList)
          ? result.historyList
          : [];
        const flat = groups.flatMap((g) =>
          Array.isArray(g?.items) ? g.items : [],
        );
        setHistory(flat);
        setHistoryTotal(
          typeof result?.totalCount === "number" ? result.totalCount : 0,
        );
      } catch (err) {
        if (!cancelled) setHistory([]);
      } finally {
        if (!cancelled) setHistoryLoading(false);
      }
    };
    fetchHistory();
    return () => {
      cancelled = true;
    };
  }, [id, historyPage]);

  const openEdit = useCallback(() => {
    const profile = isPlainObject(status?.profile)
      ? status.profile
      : isPlainObject(status)
        ? status
        : {};
    setEditForm({
      nickname: profile.nickname ?? "",
      age: profile.age ?? "",
      gender: profile.gender ?? "",
      diseases: Array.isArray(profile.diseases)
        ? profile.diseases.join(", ")
        : (profile.diseases ?? ""),
    });
    setActionError(null);
    setEditOpen(true);
  }, [status]);

  const handleSave = async () => {
    setSaving(true);
    setActionError(null);
    try {
      const payload = {
        nickname: editForm.nickname || null,
        gender: editForm.gender || null,
      };
      if (editForm.age !== "" && editForm.age !== null) {
        const n = Number(editForm.age);
        if (!Number.isNaN(n)) payload.age = n;
      }
      payload.diseases = editForm.diseases
        ? editForm.diseases
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        : [];
      await updateUser(id, payload);
      setEditOpen(false);
      // 상태 재로드
      const refreshed = await getUserStatus(id);
      setStatus(refreshed);
    } catch (err) {
      setActionError(
        err?.response?.data?.message ||
          err?.message ||
          "저장에 실패했습니다.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    setActionError(null);
    try {
      await deleteUser(id);
      setConfirmDelete(false);
      navigate("/admin/users");
    } catch (err) {
      setActionError(
        err?.response?.data?.message ||
          err?.message ||
          "삭제에 실패했습니다.",
      );
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  // status 평탄화된 키/값 쌍 (방어적)
  const statusEntries = isPlainObject(status)
    ? Object.entries(status)
    : [];

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate("/admin/users")}
            className="rounded-lg border border-outline px-3 py-1.5 text-sm font-semibold text-on-surface-variant transition-colors hover:bg-surface-container-high"
          >
            ← 목록
          </button>
          <h1 className="text-2xl font-bold text-on-surface">사용자 상세</h1>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={openEdit}
            className="rounded-lg bg-secondary px-4 py-2 text-sm font-semibold text-on-secondary transition-transform active:scale-[0.98]"
          >
            수정
          </button>
          <button
            type="button"
            onClick={() => {
              setActionError(null);
              setConfirmDelete(true);
            }}
            className="rounded-lg border border-error px-4 py-2 text-sm font-semibold text-error transition-colors hover:bg-error-container"
          >
            삭제
          </button>
        </div>
      </div>

      <p className="mb-6 text-xs text-on-surface-variant">ID: {id}</p>

      {actionError && (
        <div className="mb-4 rounded-xl border border-error/30 bg-error-container px-4 py-3 text-sm text-on-error-container">
          {actionError}
        </div>
      )}

      {/* 질병·약 정보 (status, 미정 형태 방어적 렌더) */}
      <section className="mb-8">
        <h2 className="mb-3 text-lg font-bold text-on-surface">
          질병 · 약 정보
        </h2>
        <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5">
          {statusLoading ? (
            <div className="flex items-center justify-center gap-3 py-6 text-on-surface-variant">
              <span className="h-5 w-5 animate-spin rounded-full border-t-2 border-secondary" />
              <span>불러오는 중...</span>
            </div>
          ) : statusError ? (
            <p className="text-sm text-error">{statusError}</p>
          ) : statusEntries.length === 0 ? (
            <p className="text-sm text-on-surface-variant">
              표시할 정보가 없습니다.
            </p>
          ) : (
            <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
              {statusEntries.map(([key, value]) => (
                <div
                  key={key}
                  className="flex flex-col gap-0.5 border-b border-outline-variant pb-2"
                >
                  <dt className="text-xs font-semibold text-on-surface-variant">
                    {key}
                  </dt>
                  <dd className="break-words text-sm text-on-surface">
                    {renderStatusValue(value)}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </section>

      {/* 분석 이력 */}
      <section>
        <h2 className="mb-3 text-lg font-bold text-on-surface">분석 이력</h2>
        <AdminTable
          columns={HISTORY_COLUMNS}
          rows={history}
          loading={historyLoading}
          emptyText="분석 이력이 없습니다."
        />
        <Pagination
          page={historyPage}
          total={historyTotal}
          limit={LIMIT}
          onPageChange={setHistoryPage}
        />
      </section>

      {/* 수정 모달 */}
      {editOpen && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-6">
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-[2px]"
            onClick={() => !saving && setEditOpen(false)}
          />
          <div className="relative w-full max-w-md rounded-[24px] bg-surface-container-lowest p-6 shadow-2xl">
            <h2 className="mb-4 text-lg font-bold text-on-surface">
              사용자 수정
            </h2>
            <div className="space-y-4">
              <label className="block">
                <span className="mb-1 block text-sm font-semibold text-on-surface-variant">
                  닉네임
                </span>
                <input
                  type="text"
                  value={editForm.nickname}
                  onChange={(e) =>
                    setEditForm((f) => ({ ...f, nickname: e.target.value }))
                  }
                  className="w-full rounded-lg border border-outline bg-surface-container-lowest px-4 py-2.5 text-sm text-on-surface outline-none focus:border-secondary"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-semibold text-on-surface-variant">
                  나이
                </span>
                <input
                  type="number"
                  value={editForm.age}
                  onChange={(e) =>
                    setEditForm((f) => ({ ...f, age: e.target.value }))
                  }
                  className="w-full rounded-lg border border-outline bg-surface-container-lowest px-4 py-2.5 text-sm text-on-surface outline-none focus:border-secondary"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-semibold text-on-surface-variant">
                  성별
                </span>
                <input
                  type="text"
                  value={editForm.gender}
                  onChange={(e) =>
                    setEditForm((f) => ({ ...f, gender: e.target.value }))
                  }
                  className="w-full rounded-lg border border-outline bg-surface-container-lowest px-4 py-2.5 text-sm text-on-surface outline-none focus:border-secondary"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-semibold text-on-surface-variant">
                  질병 (쉼표로 구분)
                </span>
                <input
                  type="text"
                  value={editForm.diseases}
                  onChange={(e) =>
                    setEditForm((f) => ({ ...f, diseases: e.target.value }))
                  }
                  className="w-full rounded-lg border border-outline bg-surface-container-lowest px-4 py-2.5 text-sm text-on-surface outline-none focus:border-secondary"
                />
              </label>
            </div>
            <div className="mt-6 flex gap-3">
              <button
                type="button"
                disabled={saving}
                onClick={() => setEditOpen(false)}
                className="h-[48px] flex-1 rounded-xl border border-outline bg-surface-container-low font-bold text-on-surface-variant transition-transform active:scale-[0.98] disabled:opacity-50"
              >
                취소
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="h-[48px] flex-1 rounded-xl bg-secondary font-bold text-on-secondary shadow-md transition-transform active:scale-[0.98] disabled:opacity-50"
              >
                {saving ? "저장 중..." : "저장"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 삭제 확인 */}
      <ConfirmModal
        open={confirmDelete}
        danger
        title="사용자 삭제"
        message={
          deleting
            ? "삭제 중입니다..."
            : "이 사용자를 삭제하시겠습니까?\n이 작업은 되돌릴 수 없습니다."
        }
        confirmText="삭제"
        onConfirm={handleDelete}
        onCancel={() => !deleting && setConfirmDelete(false)}
      />
    </div>
  );
};

export default AdminUserDetail;
