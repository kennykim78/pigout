import { useState, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { analyzeFoodByTextStream, getFoodAnalysis } from "../services/api";
import { getUserProfile } from "../utils/deviceId";
import StreamingPopup from "../components/StreamingPopup";
import { useAnalysisStore } from "../store/analysisStore";
import { useMedicineStore } from "../store/medicineStore";
import html2canvas from "html2canvas";
import ShareModal from "../components/ShareModal";

// ==========================================
// MOCK DATA FOR DEVELOPMENT (optional fallback)
// ==========================================
const MOCK_ANALYSIS_DATA = {
  mode: "rule-based",
  foodName: "삼겹살",
  pros: ["고단백질 공급", "비타민 B1 풍부"],
  cons: ["높은 포화지방", "칼로리 밀도 높음"],
  nutrition: { calories: 348, protein: 15, carbs: 10, fat: 65, sodium: 240, saturatedFat: 12, calcium: 10 },
  servingSize: { amount: 150, unit: "g" },
  summary: "삼겹살은 양질의 단백질을 제공하지만, 지방 함량이 매우 높아 쌈 채소를 많이 곁들이는 것이 좋습니다."
};

const Result2 = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const abortRef = useRef(null);
  const resultRef = useRef(null);

  const [foodName, setFoodName] = useState("");
  const [foodImage, setFoodImage] = useState(null);
  const [detailedAnalysis, setDetailedAnalysis] = useState(null);
  const [showShareModal, setShowShareModal] = useState(false);
  const [sharePreviewUrl, setSharePreviewUrl] = useState(null);
  const [shareBlob, setShareBlob] = useState(null);
  
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamProgress, setStreamProgress] = useState(0);
  const [streamError, setStreamError] = useState(null);
  const [streamingStages, setStreamingStages] = useState([
    { stage: 1, name: "음식 식별", status: "pending" },
    { stage: 2, name: "영양 성분 분석", status: "pending" },
    { stage: 3, name: "건강 위험도 평가", status: "pending" },
    { stage: 4, name: "결과 종합", status: "pending" },
  ]);

  // ============================================
  // 스트리밍 데이터 패칭 로직
  // ============================================
  const startStreamingAnalysis = (foodNameParam) => {
    if (abortRef.current) abortRef.current();

    setIsStreaming(true);
    setStreamError(null);
    setStreamProgress(10);
    
    // reset analysis
    setDetailedAnalysis({
       foodName: foodNameParam,
       pros: [], cons: [], nutrition: {}, interactions: [], summary: ""
    });

    const abort = analyzeFoodByTextStream(foodNameParam, {
      onStart: () => setStreamProgress(20),
      onStage: (data) => {
        setStreamingStages((prev) =>
          prev.map((s) =>
            s.stage === data.stage
              ? { ...s, status: data.status }
              : s.stage < data.stage
                ? { ...s, status: "complete" }
                : s
          )
        );
        const progress = Math.min(20 + data.stage * 15, 90);
        setStreamProgress(progress);
      },
      onPartial: (data) => {
        setDetailedAnalysis((prev) => {
          const updated = { ...prev };
          switch (data.type) {
            case "pros_cons":
              updated.pros = data.data.pros || updated.pros;
              updated.cons = data.data.cons || updated.cons;
              break;
            case "nutrition":
              updated.nutrition = data.data.nutrition || updated.nutrition;
              if (data.data.servingSize) updated.servingSize = data.data.servingSize;
              break;
            case "summary":
              updated.summary = data.data.summary || updated.summary;
              break;
            default:
              Object.assign(updated, data.data);
          }
          return updated;
        });
      },
      onResult: (data) => {
        if (data.success && data.data) {
          const result = data.data;
          const analysisData = result.detailedAnalysis || result;
          
          setDetailedAnalysis((prevData) => {
            return { ...prevData, ...analysisData };
          });
        }
        setStreamProgress(100);
        setIsStreaming(false);
      },
      onError: (error) => {
        setStreamError(error.message);
        setIsStreaming(false);
      },
      onComplete: () => setIsStreaming(false),
    });

    abortRef.current = abort;
  };

  useEffect(() => {
    const queryParams = new URLSearchParams(location.search);
    const isMockMode = queryParams.get("mock") === "true";

    if (isMockMode) {
      setFoodName(MOCK_ANALYSIS_DATA.foodName);
      setDetailedAnalysis(MOCK_ANALYSIS_DATA);
      return;
    }

    if (location.state) {
      const stateFoodName = location.state.foodName;
      if (stateFoodName) setFoodName(stateFoodName);
      
      let blobUrl = null;
      if (location.state.foodImage) {
        blobUrl = URL.createObjectURL(location.state.foodImage);
        setFoodImage(blobUrl);
      } else if (location.state.imageUrl) {
        setFoodImage(location.state.imageUrl);
      }

      // foodName이 있으면 항상 스트리밍 AI 상세분석 실행
      // (FoodQuickResult에서 넘어온 간이 detailedAnalysis는 무시)
      if (stateFoodName) {
        startStreamingAnalysis(stateFoodName);
      } else if (location.state.analysisId) {
        // foodName 없이 analysisId만 있는 공유 링크 케이스
        getFoodAnalysis(location.state.analysisId)
          .then(data => {
            if (data?.detailedAnalysis) {
              setDetailedAnalysis(data.detailedAnalysis);
              if (data.foodName) setFoodName(data.foodName);
            }
          })
          .catch(() => {
            setStreamError("분석 결과를 불러올 수 없습니다.");
          });
      }

      return () => {
        if (blobUrl) URL.revokeObjectURL(blobUrl);
        if (abortRef.current) abortRef.current();
      };
    }
  }, [location.state, location.search]);

  const handleShare = async () => {
    if (!resultRef.current) return;
    try {
      const canvas = await html2canvas(resultRef.current, { scale: 2, useCORS: true, backgroundColor: "#f6f3f2" });
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      setShareBlob(blob);
      setSharePreviewUrl(URL.createObjectURL(blob));
      setShowShareModal(true);
    } catch (e) { console.error(e); }
  };

  const handleShareOther = async () => {
    if (!shareBlob) return;
    const file = new File([shareBlob], 'food_detail.png', { type: 'image/png' });
    try {
      if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ title: `[체체크] ${foodName} 상세 분석`, files: [file] });
      } else handleSaveImage();
    } catch (e) { console.error(e); }
    setShowShareModal(false);
  };

  const handleSaveImage = () => {
    if (!shareBlob) return;
    const url = URL.createObjectURL(shareBlob);
    const a = document.createElement("a");
    a.href = url; a.download = `체체크_${foodName}_상세분석.png`;
    document.body.appendChild(a); a.click();
    document.body.removeChild(a); URL.revokeObjectURL(url);
    setShowShareModal(false);
  };

  const getNutritionPercent = (value, standard) => Math.min(Math.round((value / standard) * 100), 100);

  // ============================================
  // 렌더링 로직
  // ============================================
  return (
    <div className="bg-surface-container-low text-on-surface min-h-screen pb-20 font-body">
      {/* Header */}
      <header className="bg-surface/80 backdrop-blur-md sticky top-0 z-50 flex justify-between items-center w-full px-6 py-4">
        <button onClick={() => navigate(-1)} className="hover:bg-surface-container transition-colors p-2 rounded-full active:scale-95 duration-150 ease-in-out">
          <span className="material-symbols-outlined text-primary text-2xl">arrow_back</span>
        </button>
        <h1 className="text-xl font-bold text-on-surface font-headline tracking-tight">상세 분석 결과</h1>
        <button onClick={handleShare} className="hover:bg-surface-container transition-colors p-2 rounded-full active:scale-95 duration-150 ease-in-out">
          <span className="material-symbols-outlined text-secondary text-2xl">share</span>
        </button>
      </header>

      {/* Streaming Modal */}
      <StreamingPopup
        isOpen={isStreaming}
        title="AI가 상세 분석 중이에요"
        stages={streamingStages}
        progress={streamProgress}
        onComplete={() => setIsStreaming(false)}
      />

      {/* Error State */}
      {streamError && (
        <div className="p-6 m-4 bg-error-container text-on-error-container rounded-2xl flex flex-col items-center gap-4">
          <p className="font-bold whitespace-pre-line text-center">{streamError}</p>
          <button onClick={() => startStreamingAnalysis(foodName)} className="px-6 py-2 bg-error text-on-error rounded-full font-bold">다시 시도</button>
        </div>
      )}

      {/* Main Content */}
      {detailedAnalysis && (
        <main ref={resultRef} className="max-w-md mx-auto px-6 pt-6 space-y-4 pb-12 flex flex-col gap-3">
          
          {/* Hero Section */}
          <section className="flex flex-col items-center text-center mb-6">
            <div className="w-32 h-32 rounded-full overflow-hidden border-4 border-surface shadow-sm mb-4 bg-surface-container flex items-center justify-center text-4xl">
              {foodImage ? (
                <img src={foodImage} alt={foodName} className="w-full h-full object-cover" />
              ) : (
                <span>🍽️</span>
              )}
            </div>
            <h2 className="text-[28px] font-extrabold text-on-surface font-headline tracking-tight">{foodName}</h2>
            <p className="text-[16px] text-on-surface-variant font-medium mt-1">AI의 꼼꼼한 종합 분석 결과입니다.</p>
          </section>

          {/* Pros & Cons */}
          <div className="bg-surface rounded-3xl p-6 shadow-sm border border-outline-variant/30">
            <h3 className="text-[20px] font-extrabold mb-5 flex items-center gap-2 font-headline">장단점 요약</h3>
            <div className="flex flex-wrap gap-2">
              {(detailedAnalysis.pros || []).map((pro, i) => (
                <span key={`pro-${i}`} className="px-4 py-2 bg-tertiary-fixed text-on-tertiary-fixed rounded-2xl text-[15px] font-bold flex items-center gap-1">
                  👍 {pro}
                </span>
              ))}
              {(detailedAnalysis.cons || []).map((con, i) => (
                <span key={`con-${i}`} className="px-4 py-2 bg-error-container text-on-error-container rounded-2xl text-[15px] font-bold flex items-center gap-1">
                  👎 {con}
                </span>
              ))}
            </div>
          </div>

          {/* Drug Interactions */}
          {detailedAnalysis.interactions && detailedAnalysis.interactions.length > 0 && (
            <div className="bg-surface rounded-3xl p-6 shadow-sm border border-outline-variant/30">
              <h3 className="text-[20px] font-extrabold mb-5 flex items-center gap-2 font-headline text-error">
                <span className="material-symbols-outlined">warning</span> 의약품 주의사항
              </h3>
              <div className="space-y-3">
                {detailedAnalysis.interactions.map((interaction, i) => (
                  <div key={`interaction-${i}`} className={`p-4 rounded-2xl flex items-start gap-3 ${interaction.risk_level === 'danger' ? 'bg-error-container text-on-error-container' : 'bg-secondary-container text-on-secondary-container'}`}>
                    <span className="material-symbols-outlined mt-0.5" style={{ fontVariationSettings: "'FILL' 1" }}>
                      {interaction.risk_level === 'danger' ? 'dangerous' : 'info'}
                    </span>
                    <div>
                      <p className="font-bold text-[16px] mb-1">{interaction.medicine_name}</p>
                      <p className="text-[14px] leading-relaxed font-medium opacity-90">{interaction.interaction_description}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Intake Timing */}
          {detailedAnalysis.timingGuide && (
            <div className="bg-surface rounded-3xl p-6 shadow-sm border border-outline-variant/30">
              <h3 className="text-[20px] font-extrabold mb-5 flex items-center gap-2 font-headline">🕐 섭취 타이밍 가이드</h3>
              <div className="grid grid-cols-3 gap-3">
                {['오전', '점심', '저녁'].map((time) => {
                  const isRecommended = detailedAnalysis.timingGuide.recommendedTime === time;
                  const isAvoid = detailedAnalysis.timingGuide.avoidTime === time;
                  
                  return (
                    <div key={time} className={`text-center p-4 rounded-2xl ${isRecommended ? 'bg-tertiary-fixed/30 border-2 border-tertiary' : isAvoid ? 'bg-error-container/30 border-2 border-error' : 'bg-surface-container border border-outline-variant/30'}`}>
                      <p className="text-[15px] font-bold mb-2">{time}</p>
                      <span className={`inline-block px-3 py-1 rounded-full text-[13px] font-bold ${isRecommended ? 'bg-tertiary text-on-tertiary shadow-sm' : isAvoid ? 'bg-error text-on-error shadow-sm' : 'bg-surface-variant text-on-surface-variant'}`}>
                        {isRecommended ? '추천' : isAvoid ? '주의' : '보통'}
                      </span>
                    </div>
                  );
                })}
              </div>
              <p className="mt-4 text-on-surface-variant font-medium text-[15px] leading-relaxed">
                {detailedAnalysis.timingGuide.reason}
              </p>
            </div>
          )}

          {/* Nutrition Info */}
          {detailedAnalysis.nutrition && (
            <div className="bg-surface rounded-3xl p-6 shadow-sm border border-outline-variant/30">
              <h3 className="text-[20px] font-extrabold mb-5 flex items-center gap-2 font-headline">🍽️ 영양 성분 정보</h3>
              
              <div className="flex items-center justify-between mb-8">
                {/* CSS Conic Gradient Pie Chart Fake */}
                <div className="relative w-28 h-28 rounded-full border-[10px] border-surface-container drop-shadow-sm" 
                     style={{ background: `conic-gradient(#ad1d7d 0% 50%, #225b00 50% 80%, #ff8f00 80% 100%)` }}>
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-surface rounded-full m-1">
                    <span className="text-[18px] font-extrabold font-headline">{detailedAnalysis.nutrition.calories || 0}</span>
                    <span className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider">Kcal</span>
                  </div>
                </div>
                
                <div className="flex-1 ml-6 space-y-3">
                  <div className="flex justify-between items-center text-[15px] font-bold">
                    <span className="flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-secondary"></div>지방</span>
                    <span>{detailedAnalysis.nutrition.fat || 0}g</span>
                  </div>
                  <div className="flex justify-between items-center text-[15px] font-bold">
                    <span className="flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-tertiary"></div>단백질</span>
                    <span>{detailedAnalysis.nutrition.protein || 0}g</span>
                  </div>
                  <div className="flex justify-between items-center text-[15px] font-bold">
                    <span className="flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-[#ff8f00]"></div>탄수화물</span>
                    <span>{detailedAnalysis.nutrition.carbs || 0}g</span>
                  </div>
                </div>
              </div>

              <div className="space-y-5">
                <div>
                  <div className="flex justify-between text-[14px] mb-2 font-bold">
                    <span>나트륨</span>
                    <span className="text-error">{detailedAnalysis.nutrition.sodium || 0}mg</span>
                  </div>
                  <div className="w-full bg-surface-container rounded-full h-2">
                    <div className="bg-error h-2 rounded-full" style={{ width: `${getNutritionPercent(detailedAnalysis.nutrition.sodium || 0, 2000)}%` }}></div>
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-[14px] mb-2 font-bold">
                    <span>당류</span>
                    <span className="text-[#ff8f00]">{detailedAnalysis.nutrition.sugar || 0}g</span>
                  </div>
                  <div className="w-full bg-surface-container rounded-full h-2">
                    <div className="bg-[#ff8f00] h-2 rounded-full" style={{ width: `${getNutritionPercent(detailedAnalysis.nutrition.sugar || 0, 50)}%` }}></div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Personalized Portion */}
          <div className="bg-surface rounded-3xl p-6 shadow-sm border border-outline-variant/30">
            <h3 className="text-[20px] font-extrabold mb-5 flex items-center gap-2 font-headline">📏 추천 섭취량</h3>
            <div className="flex items-center gap-4 p-5 bg-secondary-fixed/50 rounded-2xl border border-secondary-fixed">
              <span className="material-symbols-outlined text-secondary text-4xl" style={{ fontVariationSettings: "'FILL' 1" }}>person</span>
              <div>
                <p className="text-[18px] font-extrabold text-on-secondary-fixed">성인 1인분 기준</p>
                <p className="text-[14px] text-on-secondary-fixed-variant font-medium mt-1">연령 및 질환을 고려한 양입니다.</p>
              </div>
            </div>
            <p className="mt-4 text-[16px] font-semibold text-on-surface leading-relaxed">
              분석 결과, <span className="text-secondary font-extrabold bg-secondary-fixed/50 px-2 py-0.5 rounded-md">약 {detailedAnalysis?.servingSize?.amount || 150}{detailedAnalysis?.servingSize?.unit || "g"}</span> 이내로 섭취하시는 것을 권장합니다.
            </p>
          </div>

          {/* Final Analysis */}
          <div className="bg-secondary text-on-secondary rounded-3xl p-7 shadow-lg">
            <h3 className="text-[22px] font-extrabold mb-4 flex items-center gap-2 font-headline">
              <span className="material-symbols-outlined text-2xl">health_metrics</span>
              최종 분석
            </h3>
            <p className="text-[16px] font-medium leading-relaxed opacity-95">
              {detailedAnalysis.summary || detailedAnalysis.analysis || "분석 결과를 기반으로 건강하게 섭취해 보세요."}
            </p>
          </div>

          <footer className="pt-6 pb-2 text-center opacity-60">
            <p className="text-[13px] font-medium">AI 분석 결과는 참고용이며 의학적 판단을 대체하지 않습니다.</p>
          </footer>
        </main>
      )}

      <ShareModal
        isOpen={showShareModal}
        previewImageUrl={sharePreviewUrl}
        onShareOther={handleShareOther}
        onSaveImage={handleSaveImage}
        onClose={() => setShowShareModal(false)}
      />
    </div>
  );
};

export default Result2;
