import { useCallback, useEffect, useMemo, useState } from "react";
import {
  createFoodRule,
  deleteFoodRule,
  getFoodRules,
  updateFoodRule,
} from "../../services/adminApi";
import AdminTable from "./components/AdminTable";
import SearchBar from "./components/SearchBar";
import ConfirmModal from "../../components/ConfirmModal";

/**
 * AdminFoodRules - 음식 룰베이스 관리.
 * getFoodRules(search) → { rules, count } (페이지네이션 없음).
 * 생성/수정 → 폼 모달 (실제 반환 데이터의 키로 폼 구성).
 * 삭제 → ConfirmModal → deleteFoodRule.
 */

// 폼에서 제외할 시스템 키 (편집 불가)
const SYSTEM_KEYS = new Set(["id", "created_at", "updated_at"]);

// 복잡한(객체/배열) 값인지 판단 → textarea(JSON)
const isComplex = (v) => v !== null && typeof v === "object";

const formatCell = (value) => {
  if (value === null || value === undefined || value === "") return "-";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
};

const AdminFoodRules = () => {
  const [rules, setRules] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState("create"); // create | edit
  const [formRow, setFormRow] = useState(null); // 편집 대상 원본
  const [formFields, setFormFields] = useState({}); // key -> string value
  const [complexKeys, setComplexKeys] = useState(new Set());
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState(null);

  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState(null);

  const fetchRules = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getFoodRules(search || undefined);
      setRules(Array.isArray(result?.rules) ? result.rules : []);
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "룰베이스를 불러오지 못했습니다.",
      );
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    fetchRules();
  }, [fetchRules]);

  // 실제 데이터에서 편집 가능한 키 집합 도출 (행들의 키 합집합 - 시스템 키)
  const editableKeys = useMemo(() => {
    const keys = new Set();
    rules.forEach((r) => {
      Object.keys(r || {}).forEach((k) => {
        if (!SYSTEM_KEYS.has(k)) keys.add(k);
      });
    });
    // food_name을 항상 맨 앞에
    const ordered = [];
    if (keys.has("food_name")) ordered.push("food_name");
    keys.forEach((k) => {
      if (k !== "food_name") ordered.push(k);
    });
    return ordered;
  }, [rules]);

  const columns = useMemo(() => {
    const displayKeys = editableKeys.slice(0, 4);
    const cols = displayKeys.map((key) => ({
      key,
      label: key,
      render: (row) => (
        <span className="block max-w-[220px] truncate text-on-surface">
          {formatCell(row[key])}
        </span>
      ),
    }));
    cols.push({
      key: "_actions",
      label: "관리",
      render: (row) => (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openEdit(row);
            }}
            className="rounded-lg border border-outline px-3 py-1.5 text-xs font-semibold text-on-surface-variant transition-colors hover:bg-surface-container-high"
          >
            수정
          </button>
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
        </div>
      ),
    });
    return cols;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editableKeys]);

  const buildForm = (row) => {
    const fields = {};
    const complex = new Set();
    // 키 소스: 편집키 합집합 ∪ 해당 행 키
    const keySource = new Set(editableKeys);
    if (row) {
      Object.keys(row).forEach((k) => {
        if (!SYSTEM_KEYS.has(k)) keySource.add(k);
      });
    }
    // 데이터가 전혀 없을 때 최소 폼
    if (keySource.size === 0) keySource.add("food_name");

    keySource.forEach((k) => {
      const v = row ? row[k] : undefined;
      if (isComplex(v)) {
        complex.add(k);
        fields[k] = JSON.stringify(v, null, 2);
      } else {
        fields[k] = v === null || v === undefined ? "" : String(v);
      }
    });
    setFormFields(fields);
    setComplexKeys(complex);
  };

  const openCreate = () => {
    setFormMode("create");
    setFormRow(null);
    setFormError(null);
    buildForm(null);
    setFormOpen(true);
  };

  const openEdit = (row) => {
    setFormMode("edit");
    setFormRow(row);
    setFormError(null);
    buildForm(row);
    setFormOpen(true);
  };

  const handleSave = async () => {
    setSaving(true);
    setFormError(null);
    try {
      const payload = {};
      for (const [key, raw] of Object.entries(formFields)) {
        if (complexKeys.has(key)) {
          const trimmed = (raw || "").trim();
          if (trimmed === "") {
            payload[key] = null;
          } else {
            try {
              payload[key] = JSON.parse(trimmed);
            } catch (e) {
              throw new Error(`"${key}" 필드의 JSON 형식이 올바르지 않습니다.`);
            }
          }
        } else {
          payload[key] = raw === "" ? null : raw;
        }
      }
      if (formMode === "create") {
        await createFoodRule(payload);
      } else {
        await updateFoodRule(formRow.id, payload);
      }
      setFormOpen(false);
      await fetchRules();
    } catch (err) {
      setFormError(
        err?.response?.data?.message ||
          err?.message ||
          "저장에 실패했습니다.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    setActionError(null);
    try {
      await deleteFoodRule(pendingDelete.id);
      setPendingDelete(null);
      await fetchRules();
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

  const formKeys = Object.keys(formFields);

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-6 flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-on-surface">
          음식 룰베이스 관리
        </h1>
        <button
          type="button"
          onClick={openCreate}
          className="rounded-lg bg-secondary px-4 py-2 text-sm font-semibold text-on-secondary transition-transform active:scale-[0.98]"
        >
          + 새 룰
        </button>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-error/30 bg-error-container px-4 py-3 text-sm text-on-error-container">
          {error}
        </div>
      )}

      <div className="mb-4">
        <SearchBar placeholder="음식명 검색..." onSearch={setSearch} />
      </div>

      <AdminTable
        columns={columns}
        rows={rules}
        loading={loading}
        emptyText="등록된 룰이 없습니다."
      />

      <p className="py-3 text-sm text-on-surface-variant">총 {rules.length}건</p>

      {/* 생성/수정 폼 모달 */}
      {formOpen && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-6">
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-[2px]"
            onClick={() => !saving && setFormOpen(false)}
          />
          <div className="relative max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-[24px] bg-surface-container-lowest p-6 shadow-2xl">
            <h2 className="mb-4 text-lg font-bold text-on-surface">
              {formMode === "create" ? "새 룰 추가" : "룰 수정"}
            </h2>

            {formError && (
              <div className="mb-4 rounded-xl border border-error/30 bg-error-container px-4 py-3 text-sm text-on-error-container">
                {formError}
              </div>
            )}

            <div className="space-y-4">
              {formKeys.length === 0 ? (
                <p className="text-sm text-on-surface-variant">
                  편집 가능한 필드를 결정할 수 없습니다.
                </p>
              ) : (
                formKeys.map((key) => (
                  <label key={key} className="block">
                    <span className="mb-1 block text-sm font-semibold text-on-surface-variant">
                      {key}
                      {complexKeys.has(key) && (
                        <span className="ml-1 text-xs text-on-surface-variant/70">
                          (JSON)
                        </span>
                      )}
                    </span>
                    {complexKeys.has(key) ? (
                      <textarea
                        rows={4}
                        value={formFields[key]}
                        onChange={(e) =>
                          setFormFields((f) => ({
                            ...f,
                            [key]: e.target.value,
                          }))
                        }
                        className="w-full rounded-lg border border-outline bg-surface-container-lowest px-4 py-2.5 font-mono text-xs text-on-surface outline-none focus:border-secondary"
                      />
                    ) : (
                      <input
                        type="text"
                        value={formFields[key]}
                        onChange={(e) =>
                          setFormFields((f) => ({
                            ...f,
                            [key]: e.target.value,
                          }))
                        }
                        className="w-full rounded-lg border border-outline bg-surface-container-lowest px-4 py-2.5 text-sm text-on-surface outline-none focus:border-secondary"
                      />
                    )}
                  </label>
                ))
              )}
            </div>

            <div className="mt-6 flex gap-3">
              <button
                type="button"
                disabled={saving}
                onClick={() => setFormOpen(false)}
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
        open={!!pendingDelete}
        danger
        title="룰 삭제"
        message={
          deleting
            ? "삭제 중입니다..."
            : `"${
                pendingDelete?.food_name || pendingDelete?.id || ""
              }" 룰을 삭제하시겠습니까?\n이 작업은 되돌릴 수 없습니다.${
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

export default AdminFoodRules;
