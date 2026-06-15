import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getUsers } from "../../services/adminApi";
import AdminTable from "./components/AdminTable";
import Pagination from "./components/Pagination";
import SearchBar from "./components/SearchBar";

/**
 * AdminUsers - 기기 사용자 목록/검색/페이지네이션.
 * getUsers(page, limit, search) → { users, total, page, limit }.
 * 행 클릭 → /admin/users/:id 상세로 이동.
 */

const LIMIT = 20;

const formatDate = (value) => {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString("ko-KR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const COLUMNS = [
  {
    key: "device_id",
    label: "기기 ID",
    render: (row) => {
      const value = row.device_id || row.id || "-";
      return (
        <span
          title={value}
          className="block max-w-[260px] truncate font-mono text-xs font-semibold text-on-surface"
        >
          {value}
        </span>
      );
    },
  },
  {
    key: "diseases",
    label: "질병",
    render: (row) =>
      Array.isArray(row.diseases) && row.diseases.length > 0
        ? row.diseases.join(", ")
        : "-",
  },
  {
    key: "created_at",
    label: "가입일",
    render: (row) => (
      <span className="whitespace-nowrap text-on-surface-variant">
        {formatDate(row.created_at)}
      </span>
    ),
  },
  {
    key: "last_active_at",
    label: "최근활동",
    render: (row) => (
      <span className="whitespace-nowrap text-on-surface-variant">
        {formatDate(row.last_active_at)}
      </span>
    ),
  },
];

const AdminUsers = () => {
  const navigate = useNavigate();
  const [users, setUsers] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const fetchUsers = async () => {
      setLoading(true);
      setError(null);
      try {
        const result = await getUsers(page, LIMIT, search || undefined);
        if (cancelled) return;
        setUsers(Array.isArray(result?.users) ? result.users : []);
        setTotal(typeof result?.total === "number" ? result.total : 0);
      } catch (err) {
        if (!cancelled) {
          setError(
            err?.response?.data?.message ||
              err?.message ||
              "사용자 목록을 불러오지 못했습니다.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchUsers();
    return () => {
      cancelled = true;
    };
  }, [page, search]);

  const handleSearch = useCallback((term) => {
    setSearch(term);
    setPage(1);
  }, []);

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="mb-6 text-2xl font-bold text-on-surface">사용자 관리</h1>

      {error && (
        <div className="mb-4 rounded-xl border border-error/30 bg-error-container px-4 py-3 text-sm text-on-error-container">
          {error}
        </div>
      )}

      <div className="mb-4">
        <SearchBar
          placeholder="기기 ID 검색..."
          onSearch={handleSearch}
        />
      </div>

      <AdminTable
        columns={COLUMNS}
        rows={users}
        loading={loading}
        emptyText="사용자가 없습니다."
        onRowClick={(row) =>
          navigate(`/admin/users/${row.id}`, {
            state: { deviceId: row.device_id },
          })
        }
      />

      <Pagination
        page={page}
        total={total}
        limit={LIMIT}
        onPageChange={setPage}
      />
    </div>
  );
};

export default AdminUsers;
