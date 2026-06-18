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
import { useAuthStore } from "./store/authStore";

// 지연 로딩 페이지
const TermsPage = lazy(() => import("./pages/TermsPage"));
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

// 어드민 (웹 전용 — 모바일 UI/네비에서 미링크)
const AdminLogin = lazy(() => import("./pages/admin/AdminLogin"));
const RequireAdmin = lazy(() => import("./pages/admin/RequireAdmin"));
const AdminLayout = lazy(() => import("./pages/admin/components/AdminLayout"));
const AdminDashboard = lazy(() => import("./pages/admin/AdminDashboard"));
const AdminUsers = lazy(() => import("./pages/admin/AdminUsers"));
const AdminUserDetail = lazy(() => import("./pages/admin/AdminUserDetail"));
const AdminAnalysis = lazy(() => import("./pages/admin/AdminAnalysis"));
const AdminFoodRules = lazy(() => import("./pages/admin/AdminFoodRules"));
const AdminCache = lazy(() => import("./pages/admin/AdminCache"));
const AdminMetricsTokens = lazy(
  () => import("./pages/admin/AdminMetricsTokens"),
);
const AdminMetricsAds = lazy(() => import("./pages/admin/AdminMetricsAds"));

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
  const initializeAuth = useAuthStore((state) => state.initializeAuth);

  useEffect(() => {
    initializeAuth();
  }, []);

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

        {/* 어드민 (웹 전용, 모바일 미링크) */}
        <Route
          path="/admin/login"
          element={
            <Suspense fallback={<LoadingFallback />}>
              <AdminLogin />
            </Suspense>
          }
        />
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
      </Routes>
    </Router>
  );
};

export default App;
