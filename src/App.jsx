import { useEffect } from "react";
import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import IntroSplash from "./pages/IntroSplash";
import ProfileSetup from "./pages/ProfileSetup";
import SelectOption from "./pages/SelectOption";
import TermsPage from "./pages/TermsPage";
import PrivacyPage from "./pages/PrivacyPage";
import Main from "./pages/Main";
import Medicine from "./pages/Medicine";
import MedicineAdd from "./pages/MedicineAdd";
import MedicineAnalysis from "./pages/MedicineAnalysis";
import Result2 from "./pages/Result2";
import Settings from "./pages/Settings";
import SharedLayout from "./layout/SharedLayout";
import SharedFoodResult from "./pages/shared/SharedFoodResult";
import SharedMedicineResult from "./pages/shared/SharedMedicineResult";
import MainLayout from "./layout/MainLayout";
import FoodConfirm from "./pages/FoodConfirm";
import MedicineConfirm from "./pages/MedicineConfirm";
import FoodQuickResult from "./pages/FoodQuickResult";
import MedicineQuickResult from "./pages/MedicineQuickResult";
import { useAuthStore } from "./store/authStore";

const App = () => {
  const initializeAuth = useAuthStore((state) => state.initializeAuth);

  useEffect(() => {
    initializeAuth();
  }, []);

  return (
    <Router>
      <Routes>
        {/* 온보딩 */}
        <Route path="/" element={<IntroSplash />} />
        <Route path="/profile" element={<ProfileSetup />} />
        <Route path="/select" element={<SelectOption />} />

        {/* 메인 앱 (하단 탭 네비게이션) */}
        <Route element={<MainLayout />}>
          <Route path="/main" element={<Main />} />
          <Route path="/medicine" element={<Medicine />} />
        </Route>

        {/* 약 관리 */}
        <Route path="/medicine/add" element={<MedicineAdd />} />
        <Route path="/medicine/analysis" element={<MedicineAnalysis />} />
        <Route path="/medicine/confirm" element={<MedicineConfirm />} />
        <Route path="/medicine/quick-result" element={<MedicineQuickResult />} />

        {/* 음식 분석 */}
        <Route path="/food/confirm" element={<FoodConfirm />} />
        <Route path="/food/quick-result" element={<FoodQuickResult />} />
        <Route path="/result2" element={<Result2 />} />

        {/* 설정 */}
        <Route path="/settings" element={<Settings />} />

        {/* 공유 */}
        <Route path="/share" element={<SharedLayout />}>
          <Route path="food/:id" element={<SharedFoodResult />} />
          <Route path="medicine/:id" element={<SharedMedicineResult />} />
        </Route>

        {/* 약관 */}
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
      </Routes>
    </Router>
  );
};

export default App;
