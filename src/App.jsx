import { useEffect } from "react";
import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import IntroSplash from "./pages/IntroSplash";
import ProfileSetup from "./pages/ProfileSetup";
import SelectOption from "./pages/SelectOption";
import LoginPage from "./pages/LoginPage";
import SignupPage from "./pages/SignupPage";
import FindPasswordPage from "./pages/FindPasswordPage";
import TermsPage from "./pages/TermsPage";
import PrivacyPage from "./pages/PrivacyPage";
import Main from "./pages/Main";
import Medicine from "./pages/Medicine";
import MedicineAdd from "./pages/MedicineAdd";
import MedicineAnalysis from "./pages/MedicineAnalysis";
import MyStatus from "./pages/MyStatus";
import MyRecommendation from "./pages/MyRecommendation";
import MyPage from "./pages/MyPage";
import Result01 from "./pages/Result01";
import Result2 from "./pages/Result2";
import Settings from "./pages/Settings";
import PigLounge from "./pages/PigLounge";
import PigLoungeWrite from "./pages/PigLoungeWrite";
import SharedLayout from "./layout/SharedLayout";
import SharedFoodResult from "./pages/shared/SharedFoodResult";
import SharedMedicineResult from "./pages/shared/SharedMedicineResult";
import MainLayout from "./layout/MainLayout";
// 관리자 페이지
import AdminLayout from "./pages/admin/AdminLayout";
import AdminDashboard from "./pages/admin/AdminDashboard";
import AdminUsers from "./pages/admin/AdminUsers";
import AdminPosts from "./pages/admin/AdminPosts";
import AdminComments from "./pages/admin/AdminComments";
import AdminReports from "./pages/admin/AdminReports";
import AdminFoodRules from "./pages/admin/AdminFoodRules";
import AdminFoodCache from "./pages/admin/AdminFoodCache";
import AdminAnalysisCache from "./pages/admin/AdminAnalysisCache";
import AdminDrugInteraction from "./pages/admin/AdminDrugInteraction";
import AdminFoodAnalysis from "./pages/admin/AdminFoodAnalysis";
import AdminRecommendation from "./pages/admin/AdminRecommendation";
import AdminDeepAnalysis from "./pages/admin/AdminDeepAnalysis";
import "./App.scss";
import { useAuthStore } from "./store/authStore"; // Import store

const App = () => {
  const initializeAuth = useAuthStore((state) => state.initializeAuth);

  useEffect(() => {
    initializeAuth();
    // ... existing splash logic
  }, []);

  return (
    <Router>
      <Routes>
        {/* 온보딩 페이지 (네비게이션 바 없음) */}
        <Route path="/" element={<IntroSplash />} />
        <Route path="/profile" element={<ProfileSetup />} />
        <Route path="/select" element={<SelectOption />} />

        {/* 메인 앱 (하단 네비게이션 바 포함) */}
        <Route element={<MainLayout />}>
          <Route path="/main" element={<Main />} />
          <Route path="/medicine" element={<Medicine />} />
          <Route path="/status" element={<MyStatus />} />
          <Route path="/recommendation" element={<MyRecommendation />} />
          <Route path="/lounge" element={<PigLounge />} />
        </Route>

        {/* 피그라운지 글쓰기 */}
        <Route path="/lounge/write" element={<PigLoungeWrite />} />

        {/* 내약 추가 페이지 (네비게이션 바 없음) */}
        <Route path="/medicine/add" element={<MedicineAdd />} />

        {/* 🆕 약물 상호작용 분석 결과 페이지 (네비게이션 바 없음) */}
        <Route path="/medicine/analysis" element={<MedicineAnalysis />} />

        {/* 결과 페이지 (네비게이션 바 없음) */}
        <Route path="/result01" element={<Result01 />} />
        <Route path="/result2" element={<Result2 />} />
        {/* 설정 페이지 */}
        <Route path="/settings" element={<Settings />} />

        {/* 소셜 공유 페이지 (Shared Layout 적용) */}
        <Route path="/share" element={<SharedLayout />}>
          <Route path="food/:id" element={<SharedFoodResult />} />
          <Route path="medicine/:id" element={<SharedMedicineResult />} />
        </Route>

        {/* 🆕 회원가입/로그인 (네비게이션 바 없음) */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/find-password" element={<FindPasswordPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />

        {/* 🔐 관리자 페이지 */}
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<AdminDashboard />} />
          <Route path="users" element={<AdminUsers />} />
          <Route path="posts" element={<AdminPosts />} />
          <Route path="comments" element={<AdminComments />} />
          <Route path="reports" element={<AdminReports />} />
          <Route path="deep-analysis" element={<AdminDeepAnalysis />} />
          <Route path="food-cache" element={<AdminFoodCache />} />
          <Route path="analysis-cache" element={<AdminAnalysisCache />} />
          <Route path="medicine-cache" element={<AdminDrugInteraction />} />
          <Route path="food-analysis" element={<AdminFoodAnalysis />} />
          <Route path="recommendation" element={<AdminRecommendation />} />
          <Route path="food-rules" element={<AdminFoodRules />} />
        </Route>
      </Routes>
    </Router>
  );
};

export default App;
