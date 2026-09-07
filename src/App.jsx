import { useEffect, Suspense, lazy } from "react";
import { BrowserRouter as Router, Routes, Route, useNavigate, useLocation } from "react-router-dom";
import { App as CapApp } from "@capacitor/app";
import IntroSplash from "./pages/IntroSplash";
import ProfileSetup from "./pages/ProfileSetup";
import SelectOption from "./pages/SelectOption";
import Main from "./pages/Main";
import Medicine from "./pages/Medicine";
import SharedLayout from "./layout/SharedLayout";
import MainLayout from "./layout/MainLayout";

// 지연 로딩 페이지
const TermsPage = lazy(() => import("./pages/TermsPage"));
const SourcesPage = lazy(() => import("./pages/SourcesPage"));
const PrivacyPage = lazy(() => import("./pages/PrivacyPage"));
const MedicineAdd = lazy(() => import("./pages/MedicineAdd"));
const MedicineAnalysis = lazy(() => import("./pages/MedicineAnalysis"));
const MedicineQuickResult = lazy(() => import("./pages/MedicineQuickResult"));
const MedicineConfirm = lazy(() => import("./pages/MedicineConfirm"));
const Result2 = lazy(() => import("./pages/Result2"));
const Settings = lazy(() => import("./pages/Settings"));
const SettingsHistory = lazy(() => import("./pages/SettingsHistory"));
const FoodConfirm = lazy(() => import("./pages/FoodConfirm"));
const FoodQuickResult = lazy(() => import("./pages/FoodQuickResult"));
const SharedFoodResult = lazy(() => import("./pages/shared/SharedFoodResult"));
const SharedMedicineResult = lazy(
  () => import("./pages/shared/SharedMedicineResult"),
);

// 어드민 — 운영자용 웹 전용 화면. 앱(Android) 번들에서는 제외한다.
// `npm run build:app` 이면 vite 가 __ADMIN_ENABLED__ 를 false 리터럴로 치환하고,
// 아래 dynamic import 가 죽은 코드가 되어 Rollup 이 청크째 제거한다.
// 이유는 scripts/build-app.mjs 주석 참고 (Play "앱 액세스 권한" + 건강정보 노출).
const AdminLogin = __ADMIN_ENABLED__
  ? lazy(() => import("./pages/admin/AdminLogin"))
  : null;
const RequireAdmin = __ADMIN_ENABLED__
  ? lazy(() => import("./pages/admin/RequireAdmin"))
  : null;
const AdminLayout = __ADMIN_ENABLED__
  ? lazy(() => import("./pages/admin/components/AdminLayout"))
  : null;
const AdminDashboard = __ADMIN_ENABLED__
  ? lazy(() => import("./pages/admin/AdminDashboard"))
  : null;
const AdminUsers = __ADMIN_ENABLED__
  ? lazy(() => import("./pages/admin/AdminUsers"))
  : null;
const AdminUserDetail = __ADMIN_ENABLED__
  ? lazy(() => import("./pages/admin/AdminUserDetail"))
  : null;
const AdminAnalysis = __ADMIN_ENABLED__
  ? lazy(() => import("./pages/admin/AdminAnalysis"))
  : null;
const AdminFoodRules = __ADMIN_ENABLED__
  ? lazy(() => import("./pages/admin/AdminFoodRules"))
  : null;
const AdminCache = __ADMIN_ENABLED__
  ? lazy(() => import("./pages/admin/AdminCache"))
  : null;
const AdminMetricsTokens = __ADMIN_ENABLED__
  ? lazy(() => import("./pages/admin/AdminMetricsTokens"))
  : null;
const AdminMetricsAds = __ADMIN_ENABLED__
  ? lazy(() => import("./pages/admin/AdminMetricsAds"))
  : null;

// 지연 로딩 레이아웃
const SharedLayoutLazy = lazy(() => import("./layout/SharedLayout"));

// 로딩 대체 컴포넌트
const LoadingFallback = () => (
  <div className="flex items-center justify-center min-h-screen">
    <div className="text-center">
      <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-primary mx-auto mb-4"></div>
      <p className="text-on-surface-variant">페이지를 불러오는 중...</p>
    </div>
  </div>
);

// 안드로이드 하드웨어 백 버튼 처리 핸들러 컴포넌트
const BackButtonHandler = () => {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const handleBackButton = (data) => {
      const exitPaths = ["/main", "/medicine", "/select", "/"];
      if (exitPaths.includes(location.pathname)) {
        CapApp.exitApp();
      } else {
        navigate(-1);
      }
    };

    const listenerPromise = CapApp.addListener("backButton", handleBackButton);

    return () => {
      listenerPromise.then((listener) => {
        listener.remove();
      });
    };
  }, [location, navigate]);

  return null;
};

const App = () => {
  return (
    <Router>
      <BackButtonHandler />
      <Routes>
        {/* 온보딩 (빠른 로드 필수) */}
        <Route path="/" element={<IntroSplash />} />
        <Route path="/profile" element={<ProfileSetup />} />
        <Route path="/select" element={<SelectOption />} />

        {/* 메인 앱 (하단 탭 네비게이션) */}
        <Route element={<MainLayout />}>
          <Route path="/main" element={<Main />} />
          <Route path="/medicine" element={<Medicine />} />
        </Route>

        {/* 약 관리 */}
        <Route
          path="/medicine/add"
          element={
            <Suspense fallback={<LoadingFallback />}>
              <MedicineAdd />
            </Suspense>
          }
        />
        <Route
          path="/medicine/analysis"
          element={
            <Suspense fallback={<LoadingFallback />}>
              <MedicineAnalysis />
            </Suspense>
          }
        />
        <Route
          path="/medicine/confirm"
          element={
            <Suspense fallback={<LoadingFallback />}>
              <MedicineConfirm />
            </Suspense>
          }
        />
        <Route
          path="/medicine/quick-result"
          element={
            <Suspense fallback={<LoadingFallback />}>
              <MedicineQuickResult />
            </Suspense>
          }
        />

        {/* 음식 분석 */}
        <Route
          path="/food/confirm"
          element={
            <Suspense fallback={<LoadingFallback />}>
              <FoodConfirm />
            </Suspense>
          }
        />
        <Route
          path="/food/quick-result"
          element={
            <Suspense fallback={<LoadingFallback />}>
              <FoodQuickResult />
            </Suspense>
          }
        />
        <Route
          path="/result2"
          element={
            <Suspense fallback={<LoadingFallback />}>
              <Result2 />
            </Suspense>
          }
        />

        {/* 설정 */}
        <Route
          path="/settings"
          element={
            <Suspense fallback={<LoadingFallback />}>
              <Settings />
            </Suspense>
          }
        />
        <Route
          path="/settings/history"
          element={
            <Suspense fallback={<LoadingFallback />}>
              <SettingsHistory />
            </Suspense>
          }
        />

        {/* 공유 */}
        <Route
          path="/share"
          element={
            <Suspense fallback={<LoadingFallback />}>
              <SharedLayout />
            </Suspense>
          }
        >
          <Route
            path="food/:id"
            element={
              <Suspense fallback={<LoadingFallback />}>
                <SharedFoodResult />
              </Suspense>
            }
          />
          <Route
            path="medicine/:id"
            element={
              <Suspense fallback={<LoadingFallback />}>
                <SharedMedicineResult />
              </Suspense>
            }
          />
        </Route>

        {/* 어드민 — 웹 빌드에만 등록된다. 앱 빌드에서는 라우트 자체가 사라진다. */}
        {__ADMIN_ENABLED__ && (
          <Route
            path="/admin/login"
            element={
              <Suspense fallback={<LoadingFallback />}>
                <AdminLogin />
              </Suspense>
            }
          />
        )}
        {__ADMIN_ENABLED__ && (
          <Route
            path="/admin"
            element={
              <Suspense fallback={<LoadingFallback />}>
                <RequireAdmin />
              </Suspense>
            }
          >
            <Route
              element={
                <Suspense fallback={<LoadingFallback />}>
                  <AdminLayout />
                </Suspense>
              }
            >
              <Route index element={<AdminDashboard />} />
              <Route path="users" element={<AdminUsers />} />
              <Route path="users/:id" element={<AdminUserDetail />} />
              <Route path="analysis" element={<AdminAnalysis />} />
              <Route path="food-rules" element={<AdminFoodRules />} />
              <Route path="cache" element={<AdminCache />} />
              <Route path="metrics/tokens" element={<AdminMetricsTokens />} />
              <Route path="metrics/ads" element={<AdminMetricsAds />} />
            </Route>
          </Route>
        )}

        {/* 약관 */}
        <Route
          path="/terms"
          element={
            <Suspense fallback={<LoadingFallback />}>
              <TermsPage />
            </Suspense>
          }
        />
        <Route
          path="/privacy"
          element={
            <Suspense fallback={<LoadingFallback />}>
              <PrivacyPage />
            </Suspense>
          }
        />
        <Route
          path="/sources"
          element={
            <Suspense fallback={<LoadingFallback />}>
              <SourcesPage />
            </Suspense>
          }
        />
      </Routes>
    </Router>
  );
};

export default App;
