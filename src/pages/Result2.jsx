import { useState, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  analyzeFoodByTextStream,
  getFoodAnalysis,
  getRepresentativeImage,
} from "../services/api";
import { getLocalFoodImage } from "../services/localFoodImages";
import { getUserProfile } from "../utils/deviceId";
import StreamingPopup from "../components/StreamingPopup";
import { useAnalysisStore } from "../store/analysisStore";
import { useMedicineStore } from "../store/medicineStore";
import html2canvas from "html2canvas";
import ShareModal from "../components/ShareModal";
import ResultGate from "../components/ResultGate";
import { useAdMob } from "../hooks/useAdMob";
import { shareAnalysisResult, saveAnalysisResult } from "../utils/shareHelper";
import ReportContentButton from "../components/ReportContentButton";
import { getImageAttribution } from "../utils/imageAttribution";
import AppAlertModal from "../components/AppAlertModal";

// ==========================================
// MOCK DATA FOR DEVELOPMENT (optional fallback)
// ==========================================
const MOCK_ANALYSIS_DATA = {
  mode: "rule-based",
  foodName: "삼겹살",
  pros: ["고단백질 공급", "비타민 B1 풍부"],
  cons: ["높은 포화지방", "칼로리 밀도 높음"],
  nutrition: {
    calories: 348,
    protein: 15,
    carbs: 10,
    fat: 65,
    sodium: 240,
    saturatedFat: 12,
    calcium: 10,
  },
  servingSize: { amount: 150, unit: "g" },
  summary:
    "삼겹살은 양질의 단백질을 제공하지만, 지방 함량이 매우 높아 쌈 채소를 많이 곁들이는 것이 좋습니다.",
};

// ==========================================
// 유틸: pros/cons 값을 항상 배열로 변환 (문자열/배열 모두 처리)
// ==========================================
const toArray = (val) => {
  if (Array.isArray(val)) return val.filter(Boolean);
  if (!val) return [];
  return val
    .split(/[,，\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
};

const parseServingSize = (value) => {
  if (!value) return null;
  // 이미 { amount, unit } 객체 형태라면 그대로 반환
  if (typeof value === "object" && value.amount != null) {
    return {
      amount: parseFloat(value.amount) || 100,
      unit: value.unit || "g",
    };
  }
  if (typeof value === "string") {
    // "소량 (0.5인분)" 패턴 - 괄호 안 숫자 추출
    const parenMatch = value.match(/\((\d+(?:\.\d+)?)\s*([^\d\s)]+)\)/);
    if (parenMatch) {
      return {
        amount: parseFloat(parenMatch[1]),
        unit: parenMatch[2].trim() || "인분",
      };
    }
    // "1회 200ml", "2회 150g" 패턴 - "N회"보다 실제 용량/단위를 우선 추출
    const servingMatch = value.match(
      /\d+(?:\.\d+)?\s*회\s*분?\s*(\d+(?:\.\d+)?)\s*([^\d\s]+)/
    );
    if (servingMatch) {
      return {
        amount: parseFloat(servingMatch[1]),
        unit: servingMatch[2].trim(),
      };
    }
    const match = value.match(/(\d+(?:\.\d+)?)\s*([^\d\s]+)/);
    if (match) {
      return {
        amount: parseFloat(match[1]),
        unit: match[2].trim() || "g",
      };
    }
  }
  return null;
};

const Result2 = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const abortRef = useRef(null);
  const resultRef = useRef(null);
  // 분석 1회당 보상형 전면 1회만 트리거하도록 하는 가드
  const adTriggeredRef = useRef(false);
  // 깨진 이미지 onError 폴백 1회 가드 (무한 루프 방지)
  const imageFallbackTriedRef = useRef(false);
  const {
    showBanner,
    removeBanner,
    showRewardedGate,
    showInterstitialOnce,
    isNativeAndroid,
  } = useAdMob();
  // 보상형 게이트: 네이티브에서는 해금 전까지 상세 본문을 가린다.
  // 웹/PWA에서는 게이트가 no-op(처음부터 unlocked).
  const [unlocked, setUnlocked] = useState(!isNativeAndroid);
  const [gateBusy, setGateBusy] = useState(false);

  const stopStreaming = () => {
    if (!abortRef.current) return;

    if (typeof abortRef.current === "function") {
      abortRef.current();
    } else if (typeof abortRef.current.abort === "function") {
      abortRef.current.abort();
    }

    abortRef.current = null;
  };

  const [foodName, setFoodName] = useState("");
  const [foodImage, setFoodImage] = useState(null);
  const [detailedAnalysis, setDetailedAnalysis] = useState(null);
  const [showShareModal, setShowShareModal] = useState(false);
  // 공유/저장 결과 알림 (원시 브라우저 alert 대체)
  const [alertMsg, setAlertMsg] = useState(null);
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

  // 광고: 상세 결과 배너. 웹에서는 no-op이며 흐름을 막지 않는다.
  useEffect(() => {
    showBanner();
    return () => removeBanner();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 보상형 게이트 플로우: 광고 시청 → 해금. 거절/실패 → 일반 전면 1회 후
  // 해금(영구히 막히지 않음). 분석 시작 시 자동 트리거되어 로딩과 병렬로
  // 광고가 재생된다(수동 탭 없음).
  // 보상형 전면 게이트. 분석 시작 시 1회 자동 트리거된다.
  //
  // 폴백 조건은 `rewarded` 가 아니라 `shown` 이다. 광고가 실제로 표시된 뒤
  // 사용자가 SDK 인트로 화면에서 거부했다면(shown:true, rewarded:false) 그건
  // 명시적 거절이므로 일반 전면을 대신 띄우지 않는다 — 거부했는데 광고를 또 받는 건
  // Play 가 말하는 예상치 못한 광고/다크 패턴에 해당한다.
  // 광고가 아예 표시되지 않은 경우에만(로드 실패·표시 실패·타임아웃) 일반 전면 1회로
  // 폴백한다. 어느 경로든 마지막에는 반드시 해금한다(영구히 막히면 안 됨).
  const handleUnlock = async () => {
    if (gateBusy) return;
    setGateBusy(true);
    try {
      const { shown } = await showRewardedGate("deep");
      if (!shown) await showInterstitialOnce();
    } finally {
      setUnlocked(true);
      setGateBusy(false);
    }
  };

  const handleBack = () => {
    navigate(-1);
  };

  // 깨진 이미지(예: 폐기된 Supabase 버킷 URL) → 대표 이미지로 폴백, 실패 시 아이콘(🍽️)
  const handleImageError = async () => {
    if (imageFallbackTriedRef.current) {
      setFoodImage(null);
      return;
    }
    imageFallbackTriedRef.current = true;
    const rep = foodName ? await getRepresentativeImage(foodName) : null;
    setFoodImage(rep || null);
  };

  // ============================================
  // 스트리밍 데이터 패칭 로직
  // ============================================
  const startStreamingAnalysis = (foodNameParam, analysisIdParam) => {
    stopStreaming();

    setIsStreaming(true);
    setStreamError(null);
    setStreamProgress(10);

    // reset analysis
    setDetailedAnalysis({
      foodName: foodNameParam,
      pros: [],
      cons: [],
      nutrition: {},
      interactions: [],
      summary: "",
    });

    const abort = analyzeFoodByTextStream(
      foodNameParam,
      {
        onStart: () => setStreamProgress(20),
        onStage: (data) => {
          setStreamingStages((prev) =>
            prev.map((s) =>
              s.stage === data.stage
                ? { ...s, status: data.status }
                : s.stage < data.stage
                  ? { ...s, status: "complete" }
                  : s,
            ),
          );
          const progress = Math.min(20 + data.stage * 15, 90);
          setStreamProgress(progress);
        },
        onPartial: (data) => {
          setDetailedAnalysis((prev) => {
            const updated = { ...prev };
            switch (data.type) {
              case "pros_cons":
                updated.pros =
                  toArray(data.data.pros || data.data.goodPoints) ||
                  updated.pros;
                updated.cons =
                  toArray(data.data.cons || data.data.badPoints) ||
                  updated.cons;
                break;
              case "nutrition":
                updated.nutrition = data.data.nutrition || updated.nutrition;
                updated.servingSize =
                  parseServingSize(data.data.servingSize) ||
                  parseServingSize(data.data.nutrition?.servingSize) ||
                  updated.servingSize;
                // personalAdvice: 질환 맞춤 섭취량 권장 (우선순위 높음)
                if (data.data.personalAdvice) {
                  updated.personalAdvice = data.data.personalAdvice;
                }
                break;
              case "drug_interactions":
              case "interactions":
                // 백엔드가 drug_food_interactions 또는 interactions로 전송
                updated.interactions =
                  data.data.interactions ||
                  data.data.drug_food_interactions ||
                  updated.interactions;
                break;
              case "timing_guide": {
                const tg = data.data.timing_guide || data.data;
                updated.timingGuide = {
                  recommendedTime: tg.bestTime || tg.recommendedTime || "점심",
                  avoidTime: tg.avoidTime || "취침 전",
                  reason: tg.reason || "",
                };
                break;
              }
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
              const merged = { ...prevData, ...analysisData };

              // onPartial로 받은 timingGuide가 있으면 보존
              if (!merged.timingGuide && prevData?.timingGuide) {
                merged.timingGuide = prevData.timingGuide;
              }

              // onPartial로 받은 personalAdvice(질환 맞춤 섭취량)가 있으면 보존
              if (!merged.personalAdvice && prevData?.personalAdvice) {
                merged.personalAdvice = prevData.personalAdvice;
              }

              // 약물 상호작용: medicalAnalysis 내부에서 추출하여 최상위 interactions로 매핑
              if (!merged.interactions || merged.interactions.length === 0) {
                const drugInteractions =
                  analysisData.medicalAnalysis?.drug_food_interactions ||
                  analysisData.drug_food_interactions ||
                  analysisData.medicalAnalysis?.interactions ||
                  result.drug_food_interactions ||
                  [];
                if (drugInteractions.length > 0) {
                  merged.interactions = drugInteractions;
                }
              }

              // goodPoints/badPoints → pros/cons 호환 (food_rules 경로)
              // toArray로 문자열/배열 모두 안전하게 처리
              merged.pros = toArray(merged.pros || merged.goodPoints);
              merged.cons = toArray(merged.cons || merged.badPoints);

              // personalAdvice 기반 섭취량을 최우선으로 사용 (질환 맞춤 값)
              const personalServingSize = parseServingSize(
                merged.personalAdvice?.recommendation ||
                  prevData?.personalAdvice?.recommendation,
              );
              merged.servingSize =
                personalServingSize ||
                parseServingSize(prevData?.servingSize) ||
                parseServingSize(merged.servingSize) ||
                parseServingSize(analysisData?.nutrition?.servingSize) ||
                parseServingSize(prevData?.nutrition?.servingSize) ||
                merged.servingSize;

              return merged;
            });
          }
          // 서버가 success:true 로 응답해도 내용이 비어 있을 수 있다(오염된 캐시
          // 엔트리를 그대로 재생하는 경로가 있었다). 그때 빈 화면을 보여주는 대신
          // 기존 에러 카드 + '다시 시도' 로 유도한다.
          const d = data?.data?.detailedAnalysis || data?.data || {};
          const hasContent =
            (Array.isArray(d.pros) && d.pros.length > 0) ||
            (Array.isArray(d.cons) && d.cons.length > 0) ||
            Object.entries(d.nutrition || {}).some(
              ([k, v]) =>
                k !== "servingSize" &&
                k !== "dataSource" &&
                Number.isFinite(parseFloat(v)) &&
                parseFloat(v) !== 0,
            );
          if (!hasContent) {
            setStreamError("분석 결과를 불러오지 못했어요. 다시 시도해 주세요.");
          }
          setStreamProgress(100);
          setIsStreaming(false);
        },
        onError: (error) => {
          setStreamError(error.message);
          setIsStreaming(false);
        },
        onComplete: () => setIsStreaming(false),
      },
      analysisIdParam,
    );

    abortRef.current = abort;
  };

  const triggerRewardedAdAndRunAnalysis = (foodNameParam, analysisIdParam) => {
    // 새 분석 시작: 네이티브에서 재잠금하고 자동-광고 가드를 리셋해 다음 회차가
    // 보상형 전면을 정확히 1회만 트리거하게 한다.
    setUnlocked(!isNativeAndroid);
    adTriggeredRef.current = false;
    // 보상형 전면(Rewarded Interstitial)을 deep 스트림과 병렬로 자동 재생한다
    // (네이티브 전용, 분석당 1회). 이 포맷은 자연스러운 전환 구간의 자동 표시를
    // 전제로 설계됐고, 거부 수단은 SDK 인트로 화면이 제공한다.
    if (isNativeAndroid && !adTriggeredRef.current) {
      adTriggeredRef.current = true;
      handleUnlock();
    }
    // 스트리밍은 게이트와 무관하게 즉시 시작(병렬).
    startStreamingAnalysis(foodNameParam, analysisIdParam);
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

      // ============================================
      // 표시 이미지 해상도 결정
      //  1) 신선한 인메모리 사진(foodImage File / imageBase64 / data:·blob: imageUrl)
      //  2) getLocalFoodImage(analysisId)
      //  3) 원격 imageUrl (onError 시 대표 이미지로 폴백)
      //  4) getRepresentativeImage(foodName)
      // ============================================
      imageFallbackTriedRef.current = false;
      let blobUrl = null;
      const stateImageUrl = location.state.imageUrl;
      const stateAnalysisId = location.state.analysisId;
      const isFreshUrl =
        typeof stateImageUrl === "string" &&
        (stateImageUrl.startsWith("data:") ||
          stateImageUrl.startsWith("blob:"));

      if (location.state.foodImage) {
        // 1) 방금 선택/촬영한 File
        blobUrl = URL.createObjectURL(location.state.foodImage);
        setFoodImage(blobUrl);
      } else if (location.state.imageBase64) {
        // 1) 인메모리 base64
        setFoodImage(`data:image/jpeg;base64,${location.state.imageBase64}`);
      } else if (isFreshUrl) {
        // 1) data:/blob: URL
        setFoodImage(stateImageUrl);
      } else {
        // 2)~4) 비동기 해상도
        setFoodImage(null);
        (async () => {
          if (stateAnalysisId) {
            const local = await getLocalFoodImage(stateAnalysisId);
            if (local) {
              setFoodImage(local);
              return;
            }
          }
          if (typeof stateImageUrl === "string" && stateImageUrl) {
            // 원격 URL 우선 시도 (실패 시 onError → 대표 이미지)
            setFoodImage(stateImageUrl);
            return;
          }
          const repTarget = location.state.foodName;
          if (repTarget) {
            const rep = await getRepresentativeImage(repTarget);
            if (rep) setFoodImage(rep);
          }
        })();
      }

      const shouldUseStreaming = location.state.useStreaming !== false;
      const stateDetailed = location.state.detailedAnalysis;

      if (!shouldUseStreaming) {
        if (stateDetailed) {
          setDetailedAnalysis(stateDetailed);
        } else if (location.state.analysisId) {
          getFoodAnalysis(location.state.analysisId)
            .then((data) => {
              if (data?.detailedAnalysis) {
                setDetailedAnalysis(data.detailedAnalysis);
                if (data.foodName) setFoodName(data.foodName);
              }
            })
            .catch(() => {
              setStreamError("분석 결과를 불러올 수 없습니다.");
            });
        } else if (stateFoodName) {
          triggerRewardedAdAndRunAnalysis(stateFoodName, location.state.analysisId);
        }
      } else if (stateFoodName) {
        triggerRewardedAdAndRunAnalysis(stateFoodName, location.state.analysisId);
      } else if (location.state.analysisId) {
        // foodName 없이 analysisId만 있는 공유 링크 케이스
        getFoodAnalysis(location.state.analysisId)
          .then((data) => {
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
        stopStreaming();
      };
    }
  }, [location.state, location.search]);

  const [shareCanvas, setShareCanvas] = useState(null);

  const handleShare = async () => {
    if (!resultRef.current) return;
    try {
      const canvas = await html2canvas(resultRef.current, {
        scale: 2,
        useCORS: true,
        backgroundColor: "#f6f3f2",
      });
      setShareCanvas(canvas);
      const blob = await new Promise((resolve) =>
        canvas.toBlob(resolve, "image/png"),
      );
      setShareBlob(blob);
      setSharePreviewUrl(URL.createObjectURL(blob));
      setShowShareModal(true);
    } catch (e) {
      console.error(e);
    }
  };

  const handleShareOther = async () => {
    if (!shareCanvas) return;
    await shareAnalysisResult(shareCanvas, foodName, { notify: setAlertMsg });
    setShowShareModal(false);
  };

  const handleSaveImage = async () => {
    if (!shareCanvas) return;
    await saveAnalysisResult(shareCanvas, foodName, { notify: setAlertMsg });
    setShowShareModal(false);
  };

  const getNutritionPercent = (value, standard) =>
    Math.min(Math.round((value / standard) * 100), 100);

  // ============================================
  // 렌더링 로직
  // ============================================
  return (
    <div className="bg-surface-container-low text-on-surface min-h-screen pb-20 font-body">
      {/* Header */}
      <header className="bg-surface/80 backdrop-blur-md sticky top-0 z-50 grid grid-cols-[auto_1fr_auto] items-center w-full px-4 py-4 gap-2">
        <div className="flex items-center gap-1">
          <button
            onClick={handleBack}
            className="hover:bg-surface-container transition-colors p-2 rounded-full active:scale-95 duration-150 ease-in-out"
          >
            <span className="material-symbols-outlined text-primary text-2xl">
              arrow_back
            </span>
          </button>
          <button
            onClick={() => navigate("/main")}
            className="hover:bg-surface-container transition-colors p-2 rounded-full active:scale-95 duration-150 ease-in-out"
          >
            <span className="material-symbols-outlined text-primary text-2xl">
              home
            </span>
          </button>
        </div>
        <h1 className="text-lg font-bold text-on-surface font-headline tracking-tight text-center whitespace-nowrap">
          상세 분석 결과
        </h1>
        <div className="flex justify-end w-10">
          {unlocked && (
            <button
              onClick={handleShare}
              className="hover:bg-surface-container transition-colors p-2 rounded-full active:scale-95 duration-150 ease-in-out"
            >
              <span className="material-symbols-outlined text-secondary text-2xl">
                share
              </span>
            </button>
          )}
        </div>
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
          <p className="font-bold whitespace-pre-line text-center">
            {streamError}
          </p>
          <button
            onClick={() => startStreamingAnalysis(foodName)}
            className="px-6 py-2 bg-error text-on-error rounded-full font-bold"
          >
            다시 시도
          </button>
        </div>
      )}

      {/* 보상형 게이트: 네이티브에서 해금 전까지 상세 본문을 가린다.
          광고 재생은 아래 카드의 버튼 탭에서만 시작된다(자동 재생 없음). */}
      {detailedAnalysis && !unlocked && <ResultGate />}

      {/* Main Content */}
      {detailedAnalysis && unlocked && (
        <main
          ref={resultRef}
          className="max-w-md mx-auto px-6 pt-6 space-y-4 pb-12 flex flex-col gap-3"
        >
          {/* Hero Section */}
          <section className="flex flex-col items-center text-center mb-6">
            <div className="w-32 h-32 rounded-full overflow-hidden border-4 border-surface shadow-sm mb-4 bg-surface-container flex items-center justify-center text-4xl">
              {foodImage ? (
                <img
                  src={foodImage}
                  alt={foodName}
                  className="w-full h-full object-cover"
                  onError={handleImageError}
                />
              ) : (
                <span>🍽️</span>
              )}
            </div>
            {getImageAttribution(foodImage) && (
              <p className="mb-1 text-[11px] text-on-surface-variant opacity-60">
                {getImageAttribution(foodImage)}
              </p>
            )}
            <h2 className="text-[28px] font-extrabold text-on-surface font-headline tracking-tight">
              {foodName}
            </h2>
            <p className="text-[16px] text-on-surface-variant font-medium mt-1">
              AI의 꼼꼼한 종합 분석 결과입니다.
            </p>
          </section>

          {/* Pros & Cons */}
          <div className="bg-surface rounded-3xl p-6 shadow-sm border border-outline-variant/30">
            <h3 className="text-[20px] font-extrabold mb-5 flex items-center gap-2 font-headline">
              장단점 요약
            </h3>
            <div className="flex flex-wrap gap-2">
              {toArray(
                detailedAnalysis.pros || detailedAnalysis.goodPoints,
              ).map((pro, i) => (
                <span
                  key={`pro-${i}`}
                  className="px-4 py-2 bg-tertiary-fixed text-on-tertiary-fixed rounded-2xl text-[15px] font-bold flex items-center gap-1"
                >
                  👍 {pro}
                </span>
              ))}
              {toArray(detailedAnalysis.cons || detailedAnalysis.badPoints).map(
                (con, i) => (
                  <span
                    key={`con-${i}`}
                    className="px-4 py-2 bg-error-container text-on-error-container rounded-2xl text-[15px] font-bold flex items-center gap-1"
                  >
                    👎 {con}
                  </span>
                ),
              )}
            </div>
          </div>

          {/* Drug Interactions */}
          {detailedAnalysis.interactions &&
            detailedAnalysis.interactions.length > 0 &&
            (() => {
              const dangerItems = detailedAnalysis.interactions.filter(
                (i) => i.risk_level === "danger",
              );
              const cautionItems = detailedAnalysis.interactions.filter(
                (i) => i.risk_level === "caution",
              );
              const safeItems = detailedAnalysis.interactions.filter(
                (i) => i.risk_level === "safe",
              );
              const hasRisk = dangerItems.length > 0 || cautionItems.length > 0;

              return (
                <div className="bg-surface rounded-3xl p-6 shadow-sm border border-outline-variant/30">
                  {/* 헤더: 위험도에 따라 색상 변경 */}
                  <div className="flex items-center justify-between mb-5">
                    <h3
                      className={`text-[20px] font-extrabold flex items-center gap-2 font-headline ${dangerItems.length > 0 ? "text-error" : cautionItems.length > 0 ? "text-[#e65100]" : "text-tertiary"}`}
                    >
                      <span
                        className="material-symbols-outlined"
                        style={{ fontVariationSettings: "'FILL' 1" }}
                      >
                        {dangerItems.length > 0
                          ? "warning"
                          : cautionItems.length > 0
                            ? "info"
                            : "verified_user"}
                      </span>
                      {hasRisk ? "약물 상호작용 주의" : "약물 안전 확인"}
                    </h3>
                    {/* 위험도 카운트 배지 */}
                    <div className="flex gap-1.5">
                      {dangerItems.length > 0 && (
                        <span className="px-2.5 py-1 bg-error text-on-error rounded-full text-[12px] font-bold">
                          위험 {dangerItems.length}
                        </span>
                      )}
                      {cautionItems.length > 0 && (
                        <span className="px-2.5 py-1 bg-[#ff8f00] text-white rounded-full text-[12px] font-bold">
                          주의 {cautionItems.length}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-3">
                    {/* 위험(danger) 항목 */}
                    {dangerItems.map((interaction, i) => (
                      <div
                        key={`danger-${i}`}
                        className="p-4 rounded-2xl bg-error-container text-on-error-container border border-error/20"
                      >
                        <div className="flex items-start gap-3">
                          <span
                            className="material-symbols-outlined mt-0.5 text-error"
                            style={{ fontVariationSettings: "'FILL' 1" }}
                          >
                            dangerous
                          </span>
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-1.5">
                              <p className="font-bold text-[16px]">
                                {interaction.medicine_name}
                              </p>
                              <span className="px-2 py-0.5 bg-error/20 text-error rounded-md text-[11px] font-bold">
                                위험
                              </span>
                            </div>
                            <p className="text-[14px] leading-relaxed font-medium opacity-90">
                              {interaction.interaction_description ||
                                interaction.description}
                            </p>
                            {interaction.recommendation && (
                              <div className="mt-2.5 pt-2.5 border-t border-error/15 flex items-start gap-1.5">
                                <span className="material-symbols-outlined text-[16px] mt-0.5 opacity-80">
                                  tips_and_updates
                                </span>
                                <p className="text-[13px] font-medium opacity-85">
                                  {interaction.recommendation}
                                </p>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}

                    {/* 주의(caution) 항목 */}
                    {cautionItems.map((interaction, i) => (
                      <div
                        key={`caution-${i}`}
                        className="p-4 rounded-2xl bg-[#fff3e0] text-[#4e342e] border border-[#ff8f00]/20"
                      >
                        <div className="flex items-start gap-3">
                          <span
                            className="material-symbols-outlined mt-0.5 text-[#e65100]"
                            style={{ fontVariationSettings: "'FILL' 1" }}
                          >
                            info
                          </span>
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-1.5">
                              <p className="font-bold text-[16px]">
                                {interaction.medicine_name}
                              </p>
                              <span className="px-2 py-0.5 bg-[#ff8f00]/20 text-[#e65100] rounded-md text-[11px] font-bold">
                                주의
                              </span>
                            </div>
                            <p className="text-[14px] leading-relaxed font-medium opacity-90">
                              {interaction.interaction_description ||
                                interaction.description}
                            </p>
                            {interaction.recommendation && (
                              <div className="mt-2.5 pt-2.5 border-t border-[#ff8f00]/15 flex items-start gap-1.5">
                                <span className="material-symbols-outlined text-[16px] mt-0.5 opacity-80">
                                  tips_and_updates
                                </span>
                                <p className="text-[13px] font-medium opacity-85">
                                  {interaction.recommendation}
                                </p>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}

                    {/* 안전(safe) 항목 - 축약 표시 */}
                    {safeItems.length > 0 && (
                      <div className="p-4 rounded-2xl bg-tertiary-fixed/30 text-on-surface border border-tertiary/15">
                        <div className="flex items-center gap-2 mb-2">
                          <span
                            className="material-symbols-outlined text-tertiary"
                            style={{ fontVariationSettings: "'FILL' 1" }}
                          >
                            check_circle
                          </span>
                          <p className="font-bold text-[15px] text-tertiary">
                            안전 확인된 약물
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {safeItems.map((interaction, i) => (
                            <span
                              key={`safe-${i}`}
                              className="px-3 py-1.5 bg-tertiary-fixed text-on-tertiary-fixed rounded-xl text-[13px] font-bold"
                            >
                              ✅ {interaction.medicine_name}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}

          {/* Intake Timing */}
          {detailedAnalysis.timingGuide && (
            <div className="bg-surface rounded-3xl p-6 shadow-sm border border-outline-variant/30">
              <h3 className="text-[20px] font-extrabold mb-5 flex items-center gap-2 font-headline">
                🕐 섭취 타이밍 가이드
              </h3>
              <div className="grid grid-cols-3 gap-3">
                {["오전", "점심", "저녁"].map((time) => {
                  const isRecommended = (
                    detailedAnalysis.timingGuide.recommendedTime || ""
                  ).includes(time);
                  const isAvoid = (
                    detailedAnalysis.timingGuide.avoidTime || ""
                  ).includes(time);

                  return (
                    <div
                      key={time}
                      className={`text-center p-4 rounded-2xl ${isRecommended ? "bg-tertiary-fixed/30 border-2 border-tertiary" : isAvoid ? "bg-error-container/30 border-2 border-error" : "bg-surface-container border border-outline-variant/30"}`}
                    >
                      <p className="text-[15px] font-bold mb-2">{time}</p>
                      <span
                        className={`inline-block px-3 py-1 rounded-full text-[13px] font-bold ${isRecommended ? "bg-tertiary text-on-tertiary shadow-sm" : isAvoid ? "bg-error text-on-error shadow-sm" : "bg-surface-variant text-on-surface-variant"}`}
                      >
                        {isRecommended ? "추천" : isAvoid ? "주의" : "보통"}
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
              <h3 className="text-[20px] font-extrabold mb-5 flex items-center gap-2 font-headline">
                🍽️ 영양 성분 정보
              </h3>

              {(() => {
                const n = detailedAnalysis.nutrition;
                const fatCal = (n.fat || 0) * 9;
                const proteinCal = (n.protein || 0) * 4;
                const carbsCal = (n.carbs || 0) * 4;
                const totalCal = fatCal + proteinCal + carbsCal || 1;
                const fatPct = Math.round((fatCal / totalCal) * 100);
                const proteinPct = Math.round((proteinCal / totalCal) * 100);
                // carbsPct uses the remainder to avoid rounding gaps
                const chartGradient = `conic-gradient(#ad1d7d 0% ${fatPct}%, #225b00 ${fatPct}% ${fatPct + proteinPct}%, #ff8f00 ${fatPct + proteinPct}% 100%)`;
                return (
                  <div className="flex items-center justify-between mb-8">
                    {/* CSS Conic Gradient Pie Chart — 탄/단/지 실제 비율 기반 */}
                    <div
                      className="relative w-28 h-28 rounded-full border-[10px] border-surface-container drop-shadow-sm"
                      style={{ background: chartGradient }}
                    >
                      <div className="absolute inset-0 flex flex-col items-center justify-center bg-surface rounded-full m-1">
                        <span className="text-[18px] font-extrabold font-headline">
                          {detailedAnalysis.nutrition.calories || 0}
                        </span>
                        <span className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider">
                          Kcal
                        </span>
                      </div>
                    </div>

                    <div className="flex-1 ml-6 space-y-3">
                      <div className="flex justify-between items-center text-[15px] font-bold">
                        <span className="flex items-center gap-2">
                          <div className="w-3 h-3 rounded-full bg-secondary"></div>
                          지방
                        </span>
                        <span>{detailedAnalysis.nutrition.fat || 0}g</span>
                      </div>
                      <div className="flex justify-between items-center text-[15px] font-bold">
                        <span className="flex items-center gap-2">
                          <div className="w-3 h-3 rounded-full bg-tertiary"></div>
                          단백질
                        </span>
                        <span>{detailedAnalysis.nutrition.protein || 0}g</span>
                      </div>
                      <div className="flex justify-between items-center text-[15px] font-bold">
                        <span className="flex items-center gap-2">
                          <div className="w-3 h-3 rounded-full bg-[#ff8f00]"></div>
                          탄수화물
                        </span>
                        <span>{detailedAnalysis.nutrition.carbs || 0}g</span>
                      </div>
                    </div>
                  </div>
                );
              })()}

              <div className="space-y-5">
                <div>
                  <div className="flex justify-between text-[14px] mb-2 font-bold">
                    <span>나트륨</span>
                    <span className="text-error">
                      {detailedAnalysis.nutrition.sodium || 0}mg
                    </span>
                  </div>
                  <div className="w-full bg-surface-container rounded-full h-2">
                    <div
                      className="bg-error h-2 rounded-full"
                      style={{
                        width: `${getNutritionPercent(detailedAnalysis.nutrition.sodium || 0, 2000)}%`,
                      }}
                    ></div>
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-[14px] mb-2 font-bold">
                    <span>당류</span>
                    <span className="text-[#ff8f00]">
                      {detailedAnalysis.nutrition.sugar || 0}g
                    </span>
                  </div>
                  <div className="w-full bg-surface-container rounded-full h-2">
                    <div
                      className="bg-[#ff8f00] h-2 rounded-full"
                      style={{
                        width: `${getNutritionPercent(detailedAnalysis.nutrition.sugar || 0, 50)}%`,
                      }}
                    ></div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Personalized Portion */}
          <div className="bg-surface rounded-3xl p-6 shadow-sm border border-outline-variant/30">
            <h3 className="text-[20px] font-extrabold mb-5 flex items-center gap-2 font-headline">
              📏 추천 섭취량
            </h3>
            <div className="flex items-center gap-4 p-5 bg-secondary-fixed/50 rounded-2xl border border-secondary-fixed">
              <span
                className="material-symbols-outlined text-secondary text-4xl"
                style={{ fontVariationSettings: "'FILL' 1" }}
              >
                person
              </span>
              <div>
                <p className="text-[18px] font-extrabold text-on-secondary-fixed">
                  성인 1인분 기준
                </p>
                <p className="text-[14px] text-on-secondary-fixed-variant font-medium mt-1">
                  연령 및 질환을 고려한 양입니다.
                </p>
              </div>
            </div>
            {(() => {
              const personalAdvice = detailedAnalysis?.personalAdvice;
              // personalAdvice 기반 권장량 우선, 없으면 servingSize 탐색
              const serving =
                parseServingSize(personalAdvice?.recommendation) ||
                parseServingSize(detailedAnalysis?.servingSize) ||
                parseServingSize(detailedAnalysis?.nutrition?.servingSize);
              if (serving) {
                return (
                  <>
                    <p className="mt-4 text-[16px] font-semibold text-on-surface leading-relaxed">
                      분석 결과,{" "}
                      <span className="text-secondary font-extrabold bg-secondary-fixed/50 px-2 py-0.5 rounded-md">
                        약 {serving.amount}
                        {serving.unit}
                      </span>{" "}
                      이내로 섭취하시는 것을 권장합니다.
                    </p>
                    {personalAdvice?.message && (
                      <p className="mt-2 text-[14px] text-on-surface-variant leading-relaxed">
                        {personalAdvice.message}
                      </p>
                    )}
                  </>
                );
              }
              return (
                <p className="mt-4 text-[16px] font-semibold text-on-surface leading-relaxed">
                  AI가 권장 섭취량을 분석하지 못했습니다. 음식 유형에 맞는
                  일반적인 1회 분량을 참고해 주세요.
                </p>
              );
            })()}
          </div>

          {/* Final Analysis */}
          <div className="bg-secondary text-on-secondary rounded-3xl p-7 shadow-lg">
            <h3 className="text-[22px] font-extrabold mb-4 flex items-center gap-2 font-headline">
              <span className="material-symbols-outlined text-2xl">
                health_metrics
              </span>
              최종 분석
            </h3>
            <p className="text-[16px] font-medium leading-relaxed opacity-95">
              {detailedAnalysis.summary ||
                detailedAnalysis.analysis ||
                "분석 결과를 기반으로 건강하게 섭취해 보세요."}
            </p>
          </div>

          <footer className="flex flex-col items-center gap-2 pt-6 pb-2 text-center">
            <p className="text-[13px] font-medium opacity-60">
              AI 분석 결과는 참고용이며 의학적 판단을 대체하지 않습니다.
            </p>
            <ReportContentButton
              targetType="food"
              targetId={location.state?.analysisId}
              contentSnapshot={detailedAnalysis?.summary || foodName}
            />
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

      <AppAlertModal
        isOpen={!!alertMsg}
        message={alertMsg || ""}
        onClose={() => setAlertMsg(null)}
      />
    </div>
  );
};

export default Result2;
