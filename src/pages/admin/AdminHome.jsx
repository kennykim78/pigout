import { useNavigate } from "react-router-dom";

const AdminHome = () => {
  const navigate = useNavigate();

  const handleLogout = () => {
    sessionStorage.removeItem("adminKey");
    navigate("/admin/login");
  };

  return (
    <div className="min-h-screen bg-surface px-4 py-8">
      <div className="mx-auto max-w-3xl">
        <div className="mb-6 flex items-center justify-between">
          <h1 className="text-2xl font-bold text-on-surface">관리자</h1>
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-lg bg-secondary px-4 py-2 text-sm font-semibold text-on-secondary"
          >
            로그아웃
          </button>
        </div>

        <p className="text-on-surface-variant">
          대시보드·관리 화면은 Phase 3에서 추가됩니다.
        </p>
      </div>
    </div>
  );
};

export default AdminHome;
