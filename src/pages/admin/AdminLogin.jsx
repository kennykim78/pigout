import { useState } from "react";
import { useNavigate } from "react-router-dom";

const AdminLogin = () => {
  const navigate = useNavigate();
  const [adminKey, setAdminKey] = useState("");

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = adminKey.trim();
    if (!trimmed) {
      return;
    }
    sessionStorage.setItem("adminKey", trimmed);
    navigate("/admin");
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface px-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-2xl bg-surface-container p-6 shadow-md"
      >
        <h1 className="mb-6 text-center text-xl font-bold text-on-surface">
          관리자 로그인
        </h1>

        <label
          htmlFor="adminKey"
          className="mb-2 block text-sm text-on-surface-variant"
        >
          어드민 키
        </label>
        <input
          id="adminKey"
          type="password"
          value={adminKey}
          onChange={(e) => setAdminKey(e.target.value)}
          autoComplete="off"
          className="mb-6 w-full rounded-lg border border-outline bg-surface px-4 py-3 text-on-surface outline-none focus:border-secondary"
          placeholder="어드민 키를 입력하세요"
        />

        <button
          type="submit"
          disabled={!adminKey.trim()}
          className="w-full rounded-lg bg-secondary px-4 py-3 font-semibold text-on-secondary disabled:opacity-50"
        >
          로그인
        </button>
      </form>
    </div>
  );
};

export default AdminLogin;
