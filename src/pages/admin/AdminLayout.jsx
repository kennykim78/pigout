import { useState, useEffect } from "react";
import { Outlet, NavLink, useNavigate } from "react-router-dom";
import "./AdminLayout.scss";

// 고정 관리자 계정 (환경변수로 분리 권장)
const ADMIN_CREDENTIALS = {
  email: "admin@pigout.co.kr",
  password: "pigout2025!@#",
};

function AdminLayout() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loginForm, setLoginForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const navigate = useNavigate();

  // 로그인 상태 확인
  useEffect(() => {
    const adminToken = sessionStorage.getItem("admin_authenticated");
    if (adminToken === "true") {
      setIsAuthenticated(true);
    }
  }, []);

  // 로그인 처리
  const handleLogin = (e) => {
    e.preventDefault();
    if (
      loginForm.email === ADMIN_CREDENTIALS.email &&
      loginForm.password === ADMIN_CREDENTIALS.password
    ) {
      setIsAuthenticated(true);
      sessionStorage.setItem("admin_authenticated", "true");
      setError("");
    } else {
      setError("이메일 또는 비밀번호가 올바르지 않습니다.");
    }
  };

  // 로그아웃 처리
  const handleLogout = () => {
    setIsAuthenticated(false);
    sessionStorage.removeItem("admin_authenticated");
    navigate("/admin");
  };

  // 로그인 화면
  if (!isAuthenticated) {
    return (
      <div className="admin-login">
        <div className="admin-login__card">
          <div className="admin-login__header">
            <h1>🐷 PigOut Admin</h1>
            <p>관리자 로그인</p>
          </div>
          <form onSubmit={handleLogin} className="admin-login__form">
            <div className="form-group">
              <label>이메일</label>
              <input
                type="email"
                value={loginForm.email}
                onChange={(e) =>
                  setLoginForm({ ...loginForm, email: e.target.value })
                }
                placeholder="admin@pigout.co.kr"
                required
              />
            </div>
            <div className="form-group">
              <label>비밀번호</label>
              <input
                type="password"
                value={loginForm.password}
                onChange={(e) =>
                  setLoginForm({ ...loginForm, password: e.target.value })
                }
                placeholder="비밀번호 입력"
                required
              />
            </div>
            {error && <p className="error-message">{error}</p>}
            <button type="submit" className="login-btn">
              로그인
            </button>
          </form>
        </div>
      </div>
    );
  }

  // 메인 레이아웃
  return (
    <div className={`admin-layout ${sidebarOpen ? "" : "sidebar-closed"}`}>
      {/* 사이드바 */}
      <aside className="admin-sidebar">
        <div className="sidebar-header">
          <h2>🐷 PigOut</h2>
          <span>Admin</span>
        </div>
        <nav className="sidebar-nav">
          <NavLink
            to="/admin"
            end
            className={({ isActive }) => (isActive ? "active" : "")}
          >
            <span className="icon">📊</span>
            대시보드
          </NavLink>

          <div className="nav-section">사용자/커뮤니티</div>
          <NavLink to="/admin/users">
            <span className="icon">👥</span>
            사용자 관리
          </NavLink>
          <NavLink to="/admin/posts">
            <span className="icon">📝</span>
            게시글 &amp; 댓글
          </NavLink>
          <NavLink to="/admin/reports">
            <span className="icon">🚨</span>
            신고 관리
          </NavLink>

          <div className="nav-section">캐시/분석</div>
          <NavLink to="/admin/food-cache">
            <span className="icon">🍔</span>
            음식 캐시
          </NavLink>
          <NavLink to="/admin/analysis-cache">
            <span className="icon">🤖</span>
            AI 분석 캐시
          </NavLink>
          <NavLink to="/admin/medicine-cache">
            <span className="icon">💊</span>
            의약품 캐시
          </NavLink>
          <NavLink to="/admin/food-analysis">
            <span className="icon">📈</span>
            분석 기록
          </NavLink>
          <NavLink to="/admin/recommendation">
            <span className="icon">🎯</span>내 추천 관리
          </NavLink>

          <div className="nav-section">데이터 관리</div>
          <NavLink to="/admin/food-rules">
            <span className="icon">📋</span>
            음식 룰베이스
          </NavLink>
        </nav>
      </aside>

      {/* 메인 콘텐츠 */}
      <div className="admin-main">
        <header className="admin-header">
          <button
            className="sidebar-toggle"
            onClick={() => setSidebarOpen(!sidebarOpen)}
          >
            ☰
          </button>
          <div className="header-right">
            <span className="admin-email">{ADMIN_CREDENTIALS.email}</span>
            <button onClick={handleLogout} className="logout-btn">
              로그아웃
            </button>
          </div>
        </header>
        <main className="admin-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export default AdminLayout;
