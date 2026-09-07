import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { motion, useScroll, useTransform } from "framer-motion";
import { useRef } from "react";
import { getFoodAnalysis, getRepresentativeImage } from "../../services/api";
import { getImageAttribution } from "../../utils/imageAttribution";

// 🆕 Result2와 동일한 컴포넌트들을 import하기 위해 필요 시 별도 분리 필요
// 여기서는 간소화된 버전으로 핵심 정보만 표시

const SharedFoodResult = () => {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  // 표시할 음식 이미지 src (없으면 🍽️ 아이콘)
  const [displayImageSrc, setDisplayImageSrc] = useState(null);
  // 깨진 이미지 onError 폴백 1회 가드 (무한 루프 방지)
  const imageFallbackTriedRef = useRef(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (id) {
      loadData(id);
    }
  }, [id]);

  const loadData = async (analysisId) => {
    try {
      setLoading(true);
      const result = await getFoodAnalysis(analysisId);
      console.log("[SharedFoodResult] 로드된 데이터:", result);
      setData(result);
    } catch (err) {
      console.error("[SharedFoodResult] 데이터 로드 실패:", err);
      setError("분석 결과를 찾을 수 없습니다.");
    } finally {
      setLoading(false);
    }
  };

  // ============================================
  // 공유 화면 표시 이미지 해상도 결정
  //  - 이 기기에는 로컬 사진/analysisId 가 없음 → 1·2단계(인메모리/로컬) 건너뜀
  //  - 데이터의 원격 imageUrl 우선 시도 (onError 시 대표 이미지로 폴백)
  //  - imageUrl 없으면 곧장 대표 이미지(foodName)
  // ============================================
  useEffect(() => {
    if (!data) return;
    let cancelled = false;
    imageFallbackTriedRef.current = false;

    const resolve = async () => {
      if (typeof data.imageUrl === "string" && data.imageUrl) {
        if (!cancelled) setDisplayImageSrc(data.imageUrl);
        return;
      }
      if (data.foodName) {
        const rep = await getRepresentativeImage(data.foodName);
        if (!cancelled) setDisplayImageSrc(rep || null);
        return;
      }
      if (!cancelled) setDisplayImageSrc(null);
    };

    resolve();
    return () => {
      cancelled = true;
    };
  }, [data]);

  // 깨진 이미지(예: 폐기된 Supabase 버킷 URL) → 대표 이미지로 폴백, 실패 시 아이콘(🍽️)
  const handleImageError = async () => {
    if (imageFallbackTriedRef.current) {
      setDisplayImageSrc(null);
      return;
    }
    imageFallbackTriedRef.current = true;
    const rep = data?.foodName
      ? await getRepresentativeImage(data.foodName)
      : null;
    setDisplayImageSrc(rep || null);
  };

  if (loading) {
    return (
      <div className="w-full min-h-screen bg-white flex flex-col pb-6 relative justify-center items-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-gray-200 border-t-primary rounded-full animate-spin"></div>
          <p className="text-gray-500 font-medium m-0">분석 결과를 불러오는 중...</p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="w-full min-h-screen bg-gray-50 flex flex-col pb-6 relative justify-center items-center">
        <div className="text-center p-8 bg-white rounded-2xl shadow-sm border border-gray-100 max-w-[80%]">
          <span className="text-5xl block mb-4">😢</span>
          <h2 className="text-[20px] font-bold text-gray-800 mb-2">결과를 찾을 수 없어요</h2>
          <p className="text-gray-500 text-[14px] m-0">{error || "요청한 분석 결과가 존재하지 않습니다."}</p>
        </div>
      </div>
    );
  }

  const { foodName, score, detailedAnalysis } = data;
  const analysis = detailedAnalysis || data;

  // 영양소 데이터 추출
  const nutrition = analysis?.nutrition || {};
  const riskFactors = analysis?.riskFactors || {};
  const pros = analysis?.pros || analysis?.goodPoints || [];
  const cons = analysis?.cons || analysis?.badPoints || [];
  const interactions = analysis?.medicalAnalysis?.drug_food_interactions || [];
  const summary = analysis?.summary || analysis?.expertAdvice || "";

  return (
    <div className="w-full min-h-full bg-white flex flex-col pb-6 relative" ref={containerRef}>
      {/* 인트로 섹션 */}
      <div className="flex flex-col items-center pt-8 pb-6 px-5 border-b border-gray-100 bg-gradient-to-b from-primary/5 to-transparent">
        <div className="flex items-center gap-2 bg-white px-4 py-2 rounded-full shadow-[0_4px_12px_rgba(0,0,0,0.05)] mb-6">
          <span className="material-symbols-rounded text-xl text-secondary">check_circle</span>
          <span className="text-[13px] font-bold text-primary">메디잇(MediEat) 분석결과</span>
        </div>
        <div className="w-[100px] h-[100px] rounded-full overflow-hidden bg-white shadow-sm border-2 border-white mb-4 flex items-center justify-center text-4xl">
          {displayImageSrc ? (
            <img
              src={displayImageSrc}
              alt={foodName}
              className="w-full h-full object-cover"
              onError={handleImageError}
            />
          ) : (
            <span>🍽️</span>
          )}
        </div>
        {getImageAttribution(displayImageSrc) && (
          <p className="text-[11px] text-gray-400 mb-2">
            {getImageAttribution(displayImageSrc)}
          </p>
        )}
        <h1 className="text-[24px] font-bold text-gray-800 mb-2 text-center m-0">{foodName}</h1>
        {score && (
          <div className="flex items-baseline gap-1 bg-primary text-white px-4 py-1.5 rounded-full mt-2">
            <span className="text-[24px] font-black">{score}</span>
            <span className="text-[14px] font-bold">점</span>
          </div>
        )}
      </div>

      {/* 장단점 섹션 */}
      {(pros.length > 0 || cons.length > 0) && (
        <div className="m-5 p-5 bg-white rounded-2xl shadow-sm border border-gray-100">
          <h2 className="text-[16px] font-bold text-gray-800 mb-4 flex items-center gap-2">👍 장점 & 👎 단점</h2>
          <div className="flex flex-col gap-4">
            {pros.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {pros.slice(0, 4).map((item, idx) => (
                  <span key={idx} className="px-3 py-1.5 rounded-lg text-[13px] font-bold bg-[#E8F5E9] text-[#2E7D32]">
                    👍 {item}
                  </span>
                ))}
              </div>
            )}
            {cons.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {cons.slice(0, 4).map((item, idx) => (
                  <span key={idx} className="px-3 py-1.5 rounded-lg text-[13px] font-bold bg-[#FFEBEE] text-[#C62828]">
                    👎 {item}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 영양 정보 섹션 */}
      {Object.keys(nutrition).length > 0 && (
        <div className="m-5 p-5 bg-white rounded-2xl shadow-sm border border-gray-100">
          <h2 className="text-[16px] font-bold text-gray-800 mb-4 flex items-center gap-2">🍽️ 영양 성분 정보</h2>
          <div className="flex flex-col gap-3">
            {nutrition.calories && (
              <div className="flex items-center justify-between p-3 bg-gray-50 rounded-xl">
                <span className="text-xl w-8 text-center">🔥</span>
                <span className="text-[14px] font-bold text-gray-600 flex-1">칼로리</span>
                <span className="text-[15px] font-black text-gray-800">
                  {nutrition.calories} kcal
                </span>
              </div>
            )}
            {nutrition.protein && (
              <div className="flex items-center justify-between p-3 bg-gray-50 rounded-xl">
                <span className="text-xl w-8 text-center">💪</span>
                <span className="text-[14px] font-bold text-gray-600 flex-1">단백질</span>
                <span className="text-[15px] font-black text-gray-800">{nutrition.protein}g</span>
              </div>
            )}
            {nutrition.carbs && (
              <div className="flex items-center justify-between p-3 bg-gray-50 rounded-xl">
                <span className="text-xl w-8 text-center">🍚</span>
                <span className="text-[14px] font-bold text-gray-600 flex-1">탄수화물</span>
                <span className="text-[15px] font-black text-gray-800">{nutrition.carbs}g</span>
              </div>
            )}
            {nutrition.fat && (
              <div className="flex items-center justify-between p-3 bg-gray-50 rounded-xl">
                <span className="text-xl w-8 text-center">🧈</span>
                <span className="text-[14px] font-bold text-gray-600 flex-1">지방</span>
                <span className="text-[15px] font-black text-gray-800">{nutrition.fat}g</span>
              </div>
            )}
            {nutrition.sodium && (
              <div className="flex items-center justify-between p-3 bg-gray-50 rounded-xl">
                <span className="text-xl w-8 text-center">🧂</span>
                <span className="text-[14px] font-bold text-gray-600 flex-1">나트륨</span>
                <span className="text-[15px] font-black text-gray-800">{nutrition.sodium}mg</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 약물 상호작용 섹션 */}
      {interactions.length > 0 && (
        <div className="m-5 p-5 bg-white rounded-2xl shadow-sm border border-gray-100">
          <h2 className="text-[16px] font-bold text-gray-800 mb-4 flex items-center gap-2">💊 약물 상호작용</h2>
          <div className="flex flex-col gap-3">
            {interactions.slice(0, 3).map((item, idx) => (
              <div
                key={idx}
                className={`p-4 rounded-xl border ${
                  item.risk_level === "danger" ? "border-[#FFCDD2] bg-[#FFEBEE]" :
                  item.risk_level === "caution" ? "border-[#FFE0B2] bg-[#FFF3E0]" :
                  "border-[#C8E6C9] bg-[#E8F5E9]"
                }`}
              >
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-lg">
                    {item.risk_level === "danger"
                      ? "🚨"
                      : item.risk_level === "caution"
                      ? "⚠️"
                      : "✅"}
                  </span>
                  <span className="text-[14px] font-bold text-gray-800">{item.medicine_name}</span>
                </div>
                <p className="text-[13px] text-gray-600 leading-relaxed m-0">
                  {item.interaction_description || item.recommendation}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 요약 섹션 */}
      {summary && (
        <div className="m-5 p-5 bg-gradient-to-br from-primary/10 to-transparent border border-primary/20 rounded-2xl shadow-sm">
          <h2 className="text-[16px] font-bold text-gray-800 mb-4 flex items-center gap-2">📝 AI 종합 분석</h2>
          <p className="text-[14px] leading-[1.6] text-gray-700 m-0">{summary}</p>
        </div>
      )}

      {/* 면책 조항 */}
      <div className="m-5 p-4 bg-gray-50 rounded-xl text-[11px] leading-[1.5] text-gray-500 text-justify">
        <p className="m-0">
          ※ 본 결과는 식품의약품안전처(https://www.mfds.go.kr), 건강보험심사평가원
          (https://www.hira.or.kr), 농촌진흥청(https://www.rda.go.kr)이 개방한
          공공데이터를 참고해 AI가 작성한 리포트입니다. 메디잇은 민간 앱으로,
          정부 기관을 대표하지 않으며 정부와 제휴·인증·승인 관계가 없습니다.
          원본 정보는 각 기관 공식 사이트에서 확인하시기 바랍니다. AI가 생성한
          내용이 포함되어 있어 실제와 다를 수 있으며, 의학적 소견이나 전문적인
          진단을 대체할 수 없습니다. 건강 관련 결정은 반드시 전문의나 약사 등
          의료 전문가와 상의하시기 바랍니다.
        </p>
      </div>
    </div>
  );
};

export default SharedFoodResult;
