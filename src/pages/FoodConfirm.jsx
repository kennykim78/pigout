import { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { simpleAnalyzeFoodWithImage, simpleAnalyzeFoodByText } from "../services/api";
import AppAlertModal from "../components/AppAlertModal";

const FoodConfirm = () => {
  const location = useLocation();
  const navigate = useNavigate();

  // state: { imageBase64, imageUrl, initialFoodName }
  const { imageBase64, imageUrl, initialFoodName } = location.state || {};

  const [foodName, setFoodName] = useState(initialFoodName || "");
  const [isLoading, setIsLoading] = useState(false);
  const [alertMsg, setAlertMsg] = useState(null);

  // If directly navigated without data, go back
  useEffect(() => {
    if (!location.state) {
      navigate(-1);
    }
  }, [location, navigate]);

  const handleAnalyze = async () => {
    if (!foodName.trim()) {
      setAlertMsg("음식 이름을 입력해주세요.");
      return;
    }

    setIsLoading(true);
    try {
      let result;
      if (imageBase64) {
        // 이미지가 있으면 이미지 기반 분석 우선 사용
        result = await simpleAnalyzeFoodWithImage(foodName.trim(), imageBase64);
      } else {
        result = await simpleAnalyzeFoodByText(foodName.trim());
      }
      
      const navigationData = {
        foodName: result.data?.foodName || result.foodName || foodName,
        imageUrl: result.data?.imageUrl || result.imageUrl || imageUrl,
        imageBase64: imageBase64, // Pass through the base64 image
        score: result.data?.score || result.score,
        analysis: result.data?.analysis || result.analysis,
        detailedAnalysis: result.data?.detailedAnalysis || result.detailedAnalysis,
        analysisId: result.data?.id || result.id,
        category: result.data?.category || result.category,
      };

      navigate("/food/quick-result", { state: navigationData });
    } catch (error) {
      console.error(error);
      const msg =
        error?.response?.data?.message ||
        error?.message ||
        "분석에 실패했습니다.";
      setAlertMsg(msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="bg-surface-container-low text-on-surface min-h-screen flex flex-col font-body">
      {/* TopAppBar */}
      <header className="fixed top-0 w-full z-50 bg-surface/70 backdrop-blur-md shadow-sm h-16 flex items-center justify-between px-6">
        <div className="flex items-center gap-4">
          <button 
            onClick={() => navigate(-1)} 
            className="active:scale-95 transition-transform text-on-surface-variant"
          >
            <span className="material-symbols-outlined" style={{ fontSize: "28px" }}>arrow_back</span>
          </button>
          <h1 className="font-headline text-lg font-bold text-on-surface">음식 확인</h1>
        </div>
        <div className="w-6"></div>
      </header>

      <main className="flex-grow pt-24 pb-12 px-6 max-w-md mx-auto w-full">
        {/* Hero Section: Food Image Preview */}
        {imageUrl || imageBase64 ? (
          <div className="relative group">
            <div className="aspect-square w-full rounded-[2rem] overflow-hidden bg-surface-container-highest shadow-sm border-4 border-surface-container-lowest">
              <img 
                src={imageUrl || `data:image/jpeg;base64,${imageBase64}`} 
                alt="Captured food" 
                className="w-full h-full object-cover" 
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent"></div>
            </div>
            {/* Status Badge */}
            <div className="absolute top-4 right-4 bg-white/90 backdrop-blur-sm px-4 py-2 rounded-full flex items-center gap-2 shadow-sm">
              <span className="material-symbols-outlined text-secondary text-sm" style={{ fontVariationSettings: "'FILL' 1" }}>auto_awesome</span>
              <span className="text-[12px] font-bold text-on-surface-variant">AI 스캔 완료</span>
            </div>
          </div>
        ) : (
          <div className="relative group">
            <div className="aspect-square w-full rounded-[2rem] overflow-hidden bg-surface-container-highest shadow-sm border-4 border-surface-container-lowest flex items-center justify-center">
              <span className="material-symbols-outlined text-surface-tint" style={{ fontSize: "64px" }}>restaurant</span>
            </div>
          </div>
        )}

        {/* Analysis Form Section */}
        <div className="mt-10 space-y-8">
          <div className="space-y-4">
            <label className="text-secondary font-bold text-sm flex items-center gap-2 px-1">
              <span className="material-symbols-outlined text-lg">restaurant</span>
              AI가 인식한 음식:
            </label>
            <div className="relative flex flex-col gap-2">
              <div className="flex items-center bg-surface-container-lowest rounded-2xl h-[72px] px-6 border-b-2 border-primary group focus-within:border-secondary transition-all shadow-sm">
                <input 
                  type="text"
                  value={foodName}
                  onChange={(e) => setFoodName(e.target.value)}
                  className="bg-transparent border-none focus:ring-0 text-2xl font-bold text-on-surface w-full p-0 leading-tight" 
                  placeholder="음식 이름 입력" 
                />
                <button className="text-on-surface-variant hover:text-secondary p-2 rounded-full active:scale-90 transition-all">
                  <span className="material-symbols-outlined">edit</span>
                </button>
              </div>
              <p className="text-on-surface-variant text-sm px-2 font-medium flex items-center gap-1.5">
                <span className="material-symbols-outlined text-sm">info</span>
                틀리면 수정해주세요
              </p>
            </div>
          </div>

          {/* Primary CTA */}
          <div className="pt-4">
            <button 
              onClick={handleAnalyze}
              disabled={isLoading}
              className="w-full h-[64px] rounded-full bg-on-surface text-surface-container-lowest flex items-center justify-center gap-3 text-lg font-extrabold shadow-lg active:scale-95 transition-all group overflow-hidden relative disabled:opacity-70 disabled:active:scale-100"
            >
              <div className="absolute inset-0 bg-gradient-to-r from-secondary to-secondary-fixed-dim opacity-0 group-hover:opacity-10 transition-opacity"></div>
              {isLoading ? (
                <span>분석 중...</span>
              ) : (
                <>
                  <span className="text-2xl">✅</span>
                  이 음식으로 분석하기
                </>
              )}
            </button>
            <p className="text-center mt-4 text-on-surface-variant/60 text-xs font-medium uppercase tracking-widest">
              Verified by HealthSense AI
            </p>
          </div>
        </div>
      </main>
      <div className="h-10"></div>
      <AppAlertModal
        isOpen={!!alertMsg}
        message={alertMsg}
        onClose={() => setAlertMsg(null)}
      />
    </div>
  );
};

export default FoodConfirm;
