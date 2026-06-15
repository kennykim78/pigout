import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { Suspense } from "react";

/**
 * AdminLayout - 어드민 콘솔 셸 (웹 전용 / 데스크톱 기준).
 * 좌측 사이드 네비 + 헤더(로그아웃) + <Outlet/>.
 * MD3 Tailwind 토큰만 사용 (SCSS 금지), 한국어 UI.
 */

const NAV_ITEMS = [
  { to: "/admin", label: "대시보드", end: true },
  { to: "/admin/users", label: "사용자", end: false },
  { to: "/admin/analysis", label: "분석기록", end: false },
  { to: "/admin/food-rules", label: "음식룰", end: false },
  { to: "/admin/cache", label: "캐시", end: false },
  { to: "/admin/metrics/tokens", label: "토큰/비용", end: false },
  { to: "/admin/metrics/ads", label: "광고", end: false },
];

const LayoutFallback = () => (
  <div className="flex items-center justify-center py-20">
    <div className="text-center">
      <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-secondary mx-auto mb-3" />
      <p className="text-on-surface-variant text-sm">불러오는 중...</p>
    </div>
  </div>
);

const AdminLayout = () => {
  const navigate = useNavigate();

  const handleLogout = () => {
    sessionStorage.removeItem("adminKey");
    navigate("/admin/login");
  };

  return (
    <div className="flex min-h-screen bg-surface text-on-surface">
      {/* 좌측 사이드 네비 */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-outline-variant bg-surface-container-low md:flex">
        <div className="flex h-16 items-center px-6 text-lg font-bold text-secondary">
          CheckYak 관리자
        </div>
        <nav className="flex flex-1 flex-col gap-1 px-3 py-4">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                [
                  "rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors",
                  isActive
                    ? "bg-secondary text-on-secondary"
                    : "text-on-surface-variant hover:bg-surface-container-high",
                ].join(" ")
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
      </aside>

      {/* 본문 영역 */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* 헤더 */}
        <header className="flex h-16 items-center justify-between border-b border-outline-variant bg-surface-container-lowest px-6">
          {/* 모바일 폭에서 보이는 네비(가로 스크롤) */}
          <nav className="flex gap-1 overflow-x-auto md:hidden">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  [
                    "whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                    isActive
                      ? "bg-secondary text-on-secondary"
                      : "text-on-surface-variant hover:bg-surface-container-high",
                  ].join(" ")
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="hidden md:block" />
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-lg border border-outline px-4 py-2 text-sm font-semibold text-on-surface-variant transition-colors hover:bg-surface-container-high"
          >
            로그아웃
          </button>
        </header>

        {/* 페이지 콘텐츠 */}
        <main className="flex-1 overflow-y-auto px-6 py-6">
          <Suspense fallback={<LayoutFallback />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  );
};

export default AdminLayout;
