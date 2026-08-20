import { useState, useEffect, useRef, useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { analyzeAllMedicinesStream } from "../services/api";
import { looksLikeHealthFood } from "../utils/medicineUtils";
import StreamingPopup from "../components/StreamingPopup";
import ShareModal from "../components/ShareModal";
import ResultGate from "../components/ResultGate";
import { useAdMob } from "../hooks/useAdMob";
import { shareAnalysisResult, saveAnalysisResult } from "../utils/shareHelper";
import ReportContentButton from "../components/ReportContentButton";
import AppAlertModal from "../components/AppAlertModal";

const toTagList = (value) =>
  String(value || "")
    .split(/[,/|]/)
    .map((v) => v.trim())
    .filter(Boolean)
    .slice(0, 4);

const getActionGuideLabel = (type) => {
  if (type === "timing") return "시간 가이드";
  if (type === "dosage") return "용량 가이드";
  return "복용 팁";
};

const getActionGuideMaterialIcon = (guide) => {
  if (guide?.icon === "⏰" || guide?.type === "timing") return "schedule";
  if (guide?.icon === "🚫" || guide?.type === "avoid") return "block";
  if (guide?.icon === "👍" || guide?.type === "dosage") return "monitoring";
  return "medication";
};

const normalizeInteractionRiskLevel = (riskLevel) => {
  const normalized = String(riskLevel || "")
    .trim()
    .toLowerCase();

  if (
    normalized.includes("danger") ||
    normalized.includes("high") ||
    normalized.includes("위험") ||
    normalized.includes("높음")
  ) {
    return "danger";
  }

  if (
    normalized.includes("safe") ||
    normalized.includes("low") ||
    normalized.includes("안전") ||
    normalized.includes("낮음")
  ) {
    return "safe";
  }

  if (
    normalized.includes("caution") ||
    normalized.includes("warn") ||
    normalized.includes("주의") ||
    normalized.includes("보통") ||
    normalized.includes("중간")
  ) {
    return "caution";
  }

  return "neutral";
};

const getInteractionRiskStyle = (riskLevel) => {
  const tone = normalizeInteractionRiskLevel(riskLevel);

  if (tone === "danger") {
    return {
      cardClass: "border-[#ef9a9a] bg-[#fff1f1]",
      badgeClass: "bg-[#d93025] text-white",
      detailClass: "text-[#8c1d18]",
      icon: "dangerous",
      label: "위험",
    };
  }

  if (tone === "caution") {
    return {
      cardClass: "border-[#ffd08a] bg-[#fff7e8]",
      badgeClass: "bg-[#ff9800] text-white",
      detailClass: "text-[#9a5b00]",
      icon: "warning",
      label: "주의",
    };
  }

  if (tone === "safe") {
    return {
      cardClass: "border-[#8edcc4] bg-[#ecfbf6]",
      badgeClass: "bg-[#0f9d7a] text-white",
      detailClass: "text-[#0b6b53]",
      icon: "verified",
      label: "안전",
    };
  }

  return {
    cardClass: "border-outline-variant/30 bg-surface-container",
    badgeClass: "bg-surface-variant text-on-surface-variant",
    detailClass: "text-on-surface-variant",
    icon: "info",
    label: String(riskLevel || "확인 필요"),
  };
};

const MedicineAnalysis = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const abortRef = useRef(null);
  const resultRef = useRef(null);
  const lastMedicineContextRef = useRef(null);
  // 분석 1회당 보상형 전면 1회만 트리거하도록 하는 가드
  const adTriggeredRef = useRef(false);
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

  const [medicines, setMedicines] = useState([]);
  const [existingMedicines, setExistingMedicines] = useState([]);
  const [newMedicines, setNewMedicines] = useState([]);
  const [analysisResult, setAnalysisResult] = useState({ analysis: {} });
  const [showShareModal, setShowShareModal] = useState(false);
  // 공유/저장 결과 알림 (원시 브라우저 alert 대체)
  const [alertMsg, setAlertMsg] = useState(null);
  const [sharePreviewUrl, setSharePreviewUrl] = useState(null);
  const [shareBlob, setShareBlob] = useState(null);
  const [shareCanvas, setShareCanvas] = useState(null);

  const [isStreaming, setIsStreaming] = useState(false);
  const [streamProgress, setStreamProgress] = useState(0);
  const [streamError, setStreamError] = useState(null);
  const [streamingStages, setStreamingStages] = useState([
    { stage: 1, name: "약물 데이터 로딩", status: "pending" },
    { stage: 2, name: "약물간 상호작용 검사", status: "pending" },
    { stage: 3, name: "복용 가이드 생성", status: "pending" },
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

  const startStreamingAnalysis = useCallback(async (medicineContext) => {
    if (medicineContext !== undefined)
      lastMedicineContextRef.current = medicineContext;
    setIsStreaming(true);
    setStreamError(null);

    const { abort } = analyzeAllMedicinesStream(
      {
        onStart: () => setStreamProgress(10),
        onStage: (data) => {
          setStreamingStages((prev) =>
            prev.map((s) =>
              s.stage === data.stage
                ? { ...s, status: data.status, message: data.message }
                : s.stage < data.stage
                  ? { ...s, status: "complete" }
                  : s,
            ),
          );
          const progress = Math.min(20 + data.stage * 15, 90);
          setStreamProgress(progress);
        },
        onPartial: (data) => {
          setAnalysisResult((prev) => {
            const updated = { ...prev };
            const analysis = { ...(prev.analysis || {}) };

            switch (data.type) {
              case "safety":
                analysis.overallSafety =
                  data.data.overallSafety || analysis.overallSafety;
                analysis.overallScore =
                  data.data.overallScore || analysis.overallScore;
                analysis.scoreReason =
                  data.data.scoreReason || analysis.scoreReason;
                break;
              case "guide":
                analysis.actionGuide =
                  data.data.actionGuide || analysis.actionGuide;
                break;
              case "summary":
                analysis.summary = data.data.summary || analysis.summary;
                break;
            }
            updated.analysis = analysis;
            return updated;
          });
        },
        onResult: (data) => {
          if (data.success && data.data) {
            setAnalysisResult(data.data);
            if (Array.isArray(data.data.existingMedicines)) {
              setExistingMedicines(
                data.data.existingMedicines.map((name, idx) => ({
                  id: `existing_${idx}`,
                  name,
                })),
              );
            }
            if (Array.isArray(data.data.newMedicines)) {
              setNewMedicines(
                data.data.newMedicines.map((name, idx) => ({
                  id: `new_${idx}`,
                  name,
                })),
              );
            }
            if (Array.isArray(data.data.medicines)) {
              setMedicines(data.data.medicines);
            }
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
      medicineContext,
    );

    abortRef.current = abort;
  }, []);

  const triggerRewardedAdAndRunAnalysis = (medicineContext) => {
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
    startStreamingAnalysis(medicineContext);
  };

  useEffect(() => {
    const queryParams = new URLSearchParams(location.search);
    const isMockMode = queryParams.get("mock") === "true";

    if (isMockMode && import.meta.env.DEV) {
      setMedicines(MOCK_MED_DATA.medicines);
      setAnalysisResult({ analysis: MOCK_MED_DATA.analysis });
      return;
    }

    if (location.state?.analysisResult) {
      setAnalysisResult(location.state.analysisResult);
      const existingList = location.state.existingMedicines || [];
      const newList = location.state.newMedicines || [];
      setExistingMedicines(existingList);
      setNewMedicines(newList);
      setMedicines(
        [...(existingList || []), ...(newList || [])].length > 0
          ? [...(existingList || []), ...(newList || [])]
          : location.state.medicines || [],
      );
      return;
    }

    const savedExistingMedicines = location.state?.existingMedicines || [];
    const savedNewMedicines = location.state?.newMedicines || [];

    if (savedExistingMedicines.length > 0 || savedNewMedicines.length > 0) {
      setExistingMedicines(savedExistingMedicines);
      setNewMedicines(savedNewMedicines);
      setMedicines([...savedExistingMedicines, ...savedNewMedicines]);

      const normalizeName = (m) =>
        m?.apiMatch?.itemName || m?.detectedName || m?.name || m?.item_name;

      const existingMedicineNames = savedExistingMedicines
        .map(normalizeName)
        .filter(Boolean);
      const newMedicineNames = savedNewMedicines
        .map(normalizeName)
        .filter(Boolean);

      triggerRewardedAdAndRunAnalysis({
        existingMedicineNames,
        newMedicineNames,
      });
    } else if (location.state?.medicines?.length > 0) {
      const savedMedicines = location.state.medicines;
      setMedicines(savedMedicines);
      triggerRewardedAdAndRunAnalysis({
        medicineNames: savedMedicines
          .map(
            (m) =>
              m.apiMatch?.itemName || m.detectedName || m.name || m.item_name,
          )
          .filter(Boolean),
      });
    } else {
      navigate(-1);
    }

    return () => {
      if (abortRef.current) abortRef.current();
    };
  }, [location.state, location.search, navigate, startStreamingAnalysis]);

  const handleShare = async () => {
    if (!resultRef.current) return;
    try {
      // 동적 import: 공유 시에만 html2canvas 로드
      const { default: html2canvas } = await import("html2canvas");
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
    await shareAnalysisResult(shareCanvas, "약 상세 분석", { notify: setAlertMsg });
    setShowShareModal(false);
  };

  const handleSaveImage = async () => {
    if (!shareCanvas) return;
    await saveAnalysisResult(shareCanvas, "약 상세 분석", { notify: setAlertMsg });
    setShowShareModal(false);
  };

  const aData = analysisResult.analysis || {};
  const isDanger = aData.overallSafety === "danger";
  const isCaution = aData.overallSafety === "caution";
  const radarColor = isDanger ? "#ba1a1a" : isCaution ? "#FF8F00" : "#22c55e";

  const displayExistingMedicines =
    existingMedicines.length > 0
      ? existingMedicines
      : (analysisResult.existingMedicines || []).map((name, idx) => ({
          id: `existing_fallback_${idx}`,
          name,
        }));
  const displayNewMedicines =
    newMedicines.length > 0
      ? newMedicines
      : (analysisResult.newMedicines || []).map((name, idx) => ({
          id: `new_fallback_${idx}`,
          name,
        }));
  const displayMedicines = medicines.length
    ? medicines
    : [...displayExistingMedicines, ...displayNewMedicines];

  const hasAiGeneratedMedicine = displayMedicines.some(
    (med) =>
      med?._isAIGenerated === true || med?.apiMatch?._isAIGenerated === true,
  );
  const hasNonDrugLikeMedicine = displayMedicines.some((med) => {
    const name =
      med?.apiMatch?.itemName ||
      med?.itemName ||
      med?.name ||
      med?.detectedName;
    return (
      med?._isHealthFunctionalFood === true ||
      med?.apiMatch?._isHealthFunctionalFood === true ||
      looksLikeHealthFood(name)
    );
  });

  const newDrugAnalysis = aData.newDrugAnalysis || null;
  const crossInteractions = aData.crossInteractions || [];
  const efficacyTags = toTagList(newDrugAnalysis?.efficacy);
  const sideEffectTags = toTagList(newDrugAnalysis?.sideEffects);
  const precautionTags = toTagList(newDrugAnalysis?.precautions);
  const crossInteractionRiskCounts = crossInteractions.reduce(
    (counts, item) => {
      const tone = normalizeInteractionRiskLevel(item.riskLevel);
      if (tone === "danger" || tone === "caution" || tone === "safe") {
        counts[tone] += 1;
      }
      return counts;
    },
    { danger: 0, caution: 0, safe: 0 },
  );

  return (
    <div className="bg-surface-container-low text-on-surface min-h-screen pb-12 font-body">
      {/* Header */}
      <header className="bg-surface/70 backdrop-blur-md sticky top-0 z-50 flex justify-between items-center px-6 py-4 w-full h-[72px] gap-3">
        <div className="flex items-center gap-2 min-w-[96px]">
          <button
            onClick={() => navigate(-1)}
            className="hover:bg-surface-variant transition-colors active:scale-95 duration-200 p-2 rounded-full flex items-center justify-center"
          >
            <span className="material-symbols-outlined text-primary text-[28px]">
              arrow_back
            </span>
          </button>
          <button
            onClick={() => navigate("/main")}
            className="hover:bg-surface-variant transition-colors active:scale-95 duration-200 p-2 rounded-full flex items-center justify-center"
          >
            <span className="material-symbols-outlined text-primary text-[28px]">
              home
            </span>
          </button>
        </div>
        <h1 className="font-headline text-[24px] font-bold text-on-surface">
          상세 분석
        </h1>
        <div className="flex justify-end min-w-[96px]">
          {unlocked && (
            <button
              onClick={handleShare}
              className="hover:bg-surface-variant transition-colors active:scale-95 duration-200 p-2 rounded-full flex items-center justify-center"
            >
              <span className="material-symbols-outlined text-primary text-[28px]">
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
            onClick={() =>
              startStreamingAnalysis(lastMedicineContextRef.current)
            }
            className="px-6 py-2 bg-error text-on-error rounded-full font-bold"
          >
            다시 시도
          </button>
        </div>
      )}

      {/* 보상형 게이트: 네이티브에서 해금 전까지 상세 본문을 가린다.
          광고 재생은 아래 카드의 버튼 탭에서만 시작된다(자동 재생 없음). */}
      {!isStreaming && aData && !unlocked && <ResultGate />}

      {/* Main Content */}
      {!isStreaming && aData && unlocked && (
        <main className="max-w-md mx-auto px-5 pt-4 space-y-6">
          {(hasAiGeneratedMedicine || hasNonDrugLikeMedicine) && (
            <section className="rounded-2xl border border-error/30 bg-error-container px-4 py-3 text-on-error-container">
              <p className="text-[13px] font-semibold leading-relaxed">
                {hasAiGeneratedMedicine
                  ? "AI 생성 또는 비의약품(일반식품/건강기능식품)이 포함되어 있어 분석은 참고용입니다."
                  : "비의약품(일반식품/건강기능식품)이 포함되어 있어 분석은 참고용입니다."}
                증상이 있거나 병용 복용 전에는 전문가 확인이 필요합니다.
              </p>
            </section>
          )}

          {/* Medicine Pills Chips */}
          <section className="flex flex-wrap gap-2 mb-2">
            {displayMedicines.map((med, idx) => {
              const name =
                med.apiMatch?.itemName ||
                med.itemName ||
                med.item_name ||
                med.name ||
                med.detectedName;
              return (
                <div
                  key={idx}
                  className="flex items-center gap-2 bg-surface-container-lowest px-4 py-3 rounded-full shadow-sm border border-outline-variant/30"
                >
                  <span
                    className="material-symbols-outlined text-secondary"
                    style={{ fontVariationSettings: "'FILL' 1" }}
                  >
                    pill
                  </span>
                  <span className="font-bold text-on-surface text-[16px] max-w-[120px] truncate">
                    {name}
                  </span>
                </div>
              );
            })}
          </section>

          {displayNewMedicines.length > 0 && newDrugAnalysis && (
            <section className="bg-surface rounded-3xl p-6 shadow-sm border border-outline-variant/30">
              <h2 className="text-[20px] font-extrabold mb-5 flex items-center gap-2 text-on-surface font-headline">
                신규약품 분석
              </h2>

              <div className="flex flex-wrap gap-2">
                {efficacyTags.map((tag, idx) => (
                  <span
                    key={`eff-${idx}`}
                    className="px-3 py-1.5 bg-tertiary-fixed text-on-tertiary-fixed rounded-full text-[14px] font-semibold"
                  >
                    #{tag}
                  </span>
                ))}

                {sideEffectTags.map((tag, idx) => (
                  <span
                    key={`se-${idx}`}
                    className="px-3 py-1.5 bg-error-container text-on-error-container rounded-full text-[14px] font-semibold"
                  >
                    #{tag}
                  </span>
                ))}

                {precautionTags.map((tag, idx) => (
                  <span
                    key={`pr-${idx}`}
                    className="px-3 py-1.5 bg-secondary-fixed text-secondary rounded-full text-[14px] font-semibold"
                  >
                    #{tag}
                  </span>
                ))}
              </div>

              {efficacyTags.length === 0 &&
                sideEffectTags.length === 0 &&
                precautionTags.length === 0 && (
                  <p className="text-[14px] text-on-surface-variant mt-2">
                    해당 분석 정보가 없습니다.
                  </p>
                )}
            </section>
          )}

          {(crossInteractions.length > 0 ||
            (displayNewMedicines.length > 0 &&
              displayExistingMedicines.length > 0)) && (
            <section className="bg-surface-container-lowest p-6 rounded-[20px] shadow-sm border border-outline-variant/30">
              <div className="flex items-start justify-between gap-3 mb-4">
                <div className="flex items-center gap-2">
                  <span className="text-2xl">⚠️</span>
                  <h2 className="text-[20px] font-extrabold text-on-surface font-headline">
                    기존 복용약과의 상호작용
                  </h2>
                </div>
                {crossInteractions.length > 0 && (
                  <div className="flex flex-wrap justify-end gap-1.5">
                    {crossInteractionRiskCounts.danger > 0 && (
                      <span className="inline-flex px-2.5 py-1 rounded-full bg-[#d93025] text-white text-[12px] font-bold">
                        위험 {crossInteractionRiskCounts.danger}
                      </span>
                    )}
                    {crossInteractionRiskCounts.caution > 0 && (
                      <span className="inline-flex px-2.5 py-1 rounded-full bg-[#ff9800] text-white text-[12px] font-bold">
                        주의 {crossInteractionRiskCounts.caution}
                      </span>
                    )}
                    {crossInteractionRiskCounts.safe > 0 && (
                      <span className="inline-flex px-2.5 py-1 rounded-full bg-[#0f9d7a] text-white text-[12px] font-bold">
                        안전 {crossInteractionRiskCounts.safe}
                      </span>
                    )}
                  </div>
                )}
              </div>
              <div className="space-y-3">
                {crossInteractions.length > 0 ? (
                  crossInteractions.map((item, idx) => {
                    const riskStyle = getInteractionRiskStyle(item.riskLevel);

                    return (
                      <div
                        key={idx}
                        className={`rounded-2xl border p-4 shadow-[0_6px_18px_rgba(15,23,42,0.05)] ${riskStyle.cardClass}`}
                      >
                        <div className="flex items-start justify-between gap-3 mb-2">
                          <div className="text-[15px] font-bold text-on-surface mb-1">
                            {item.newDrug} ↔ {item.existingDrug}
                          </div>
                          <span
                            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-bold shrink-0 ${riskStyle.badgeClass}`}
                          >
                            <span className="material-symbols-outlined text-[15px]">
                              {riskStyle.icon}
                            </span>
                            {riskStyle.label}
                          </span>
                        </div>
                        <div
                          className={`text-[14px] mb-2 leading-relaxed ${riskStyle.detailClass}`}
                        >
                          {item.note}
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <p className="text-[15px] text-on-surface-variant">
                    신규 약과 기존 약 간 중대한 상호작용은 확인되지 않았습니다.
                  </p>
                )}
              </div>
            </section>
          )}

          {/* 1. Drug Interaction Radar */}
          <section className="bg-surface-container-lowest p-6 rounded-[20px] shadow-sm border border-outline-variant/30 overflow-hidden">
            <div className="flex items-center gap-2 mb-4">
              <span className="text-2xl">💊</span>
              <h2 className="text-[20px] font-extrabold text-on-surface font-headline">
                약물 상호작용 레이더
              </h2>
            </div>

            <div className="relative flex justify-center items-center py-6">
              <svg className="w-full max-w-[220px]" viewBox="0 0 200 200">
                <circle
                  cx="100"
                  cy="100"
                  fill="none"
                  r="80"
                  stroke="#EAE7E7"
                  strokeWidth="1"
                ></circle>
                <circle
                  cx="100"
                  cy="100"
                  fill="none"
                  r="55"
                  stroke="#EAE7E7"
                  strokeWidth="1"
                ></circle>
                <circle
                  cx="100"
                  cy="100"
                  fill="none"
                  r="30"
                  stroke="#EAE7E7"
                  strokeWidth="1"
                ></circle>
                <path
                  d="M100 20 L100 180 M20 100 L180 100 M45 45 L155 155 M45 155 L155 45"
                  stroke="#EAE7E7"
                  strokeWidth="1"
                ></path>
                {/* Dynamic Polygon based on safety */}
                {isDanger ? (
                  <path
                    d="M100 20 L180 80 L140 160 L60 160 L20 80 Z"
                    fill={radarColor}
                    fillOpacity="0.3"
                    stroke={radarColor}
                    strokeWidth="3"
                  ></path>
                ) : isCaution ? (
                  <path
                    d="M100 40 L160 85 L140 150 L60 145 L40 90 Z"
                    fill={radarColor}
                    fillOpacity="0.2"
                    stroke={radarColor}
                    strokeWidth="3"
                  ></path>
                ) : (
                  <path
                    d="M100 60 L140 95 L120 140 L80 135 L60 95 Z"
                    fill={radarColor}
                    fillOpacity="0.2"
                    stroke={radarColor}
                    strokeWidth="3"
                  ></path>
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col justify-between p-1 pointer-events-none">
                <span className="text-center text-[11px] font-bold text-on-surface-variant">
                  독성
                </span>
                <div className="flex justify-between w-full px-2">
                  <span className="text-[11px] font-bold text-on-surface-variant">
                    대사율
                  </span>
                  <span className="text-[11px] font-bold text-on-surface-variant">
                    흡수속도
                  </span>
                </div>
                <span className="text-center text-[11px] font-bold text-on-surface-variant">
                  부작용
                </span>
              </div>
            </div>
            <p className="text-[16px] text-on-surface-variant mt-2 text-center font-medium leading-relaxed">
              {aData.scoreReason ||
                "특별한 위험 상호작용이 감지되지 않았습니다."}
            </p>
          </section>

          {/* 2. Dosage Timing Guide */}
          <section className="bg-surface-container-lowest p-6 rounded-[20px] shadow-sm border border-outline-variant/30">
            <div className="flex items-center gap-2 mb-6">
              <span className="text-2xl">⏰</span>
              <h2 className="text-[20px] font-extrabold text-on-surface font-headline">
                복용 타이밍 건의
              </h2>
            </div>
            <div className="space-y-6">
              {aData.actionGuide && aData.actionGuide.length > 0 ? (
                aData.actionGuide.map((guide, idx) => (
                  <div key={idx} className="flex gap-4">
                    <div className="flex flex-col items-center">
                      <div className="w-12 h-12 rounded-full bg-surface-container flex items-center justify-center mb-1">
                        <span className="material-symbols-outlined text-primary text-[24px]">
                          {getActionGuideMaterialIcon(guide)}
                        </span>
                      </div>
                      {idx !== aData.actionGuide.length - 1 && (
                        <div className="h-full w-1 bg-surface-container rounded-full min-h-[40px]"></div>
                      )}
                    </div>
                    <div className="pt-2 pb-4">
                      <div className="text-[16px] font-bold text-on-surface mb-1">
                        {getActionGuideLabel(guide.type)}
                      </div>
                      <div className="text-[15px] font-medium text-on-surface-variant leading-relaxed">
                        {guide.action || guide.desc}
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-center text-on-surface-variant text-sm py-2">
                  특별한 복용 가이드가 제공되지 않았습니다.
                </p>
              )}
            </div>
          </section>

          {/* 3. Dosage Risk Analysis */}
          <section className="bg-surface-container-lowest p-6 rounded-[20px] shadow-sm border border-outline-variant/30">
            <div className="flex items-center gap-2 mb-4">
              <span className="text-2xl">⚖️</span>
              <h2 className="text-[20px] font-extrabold text-on-surface font-headline">
                최종 요약 판단
              </h2>
            </div>
            <p className="text-[16px] text-on-surface font-medium leading-relaxed break-keep">
              {aData.summary || "분석 결과를 참고하여 안전하게 복용하세요."}
            </p>
          </section>

          {/* 4. Food Correlation (If applicable) */}
          <section className="bg-surface-container-lowest p-6 rounded-[20px] shadow-sm border border-outline-variant/30">
            <div className="flex items-center gap-2 mb-4">
              <span className="text-2xl">🥗</span>
              <h2 className="text-[20px] font-extrabold text-on-surface font-headline">
                권장 / 주의 사항
              </h2>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-tertiary-fixed/30 p-4 rounded-2xl text-center border-2 border-tertiary-fixed flex flex-col items-center justify-center">
                <span
                  className="material-symbols-outlined text-tertiary text-[32px] mb-2"
                  style={{ fontVariationSettings: "'FILL' 1" }}
                >
                  recommend
                </span>
                <div className="font-bold text-on-surface text-[16px] mb-1">
                  권장
                </div>
                <div className="text-[14px] font-medium text-on-surface-variant leading-tight">
                  {aData.foodGuide?.recommend || "충분한 수분 섭취"}
                </div>
              </div>
              <div className="bg-error-container p-4 rounded-2xl text-center border-2 border-[#FFc9c9] flex flex-col items-center justify-center">
                <span
                  className="material-symbols-outlined text-error text-[32px] mb-2"
                  style={{ fontVariationSettings: "'FILL' 1" }}
                >
                  block
                </span>
                <div className="font-bold text-error text-[16px] mb-1">
                  주의
                </div>
                <div className="text-[14px] font-medium text-on-error-container leading-tight">
                  {aData.foodGuide?.caution || "알코올 및 고카페인 자제"}
                </div>
              </div>
            </div>
          </section>

          <footer className="flex flex-col items-center gap-3 pt-2 pb-8 text-center">
            <p className="text-[13px] font-medium text-on-surface-variant opacity-80 px-4 leading-relaxed break-keep">
              AI 분석 결과는 참고용이며 실제와 다를 수 있습니다. 정확한 진단은
              반드시 전문의와 상담하세요.
            </p>
            <ReportContentButton
              targetType="medicine"
              contentSnapshot={aData?.summary || aData?.overallSafety?.message}
            />
          </footer>
        </main>
      )}

      {/* FAB (Floating Action Button) if needed */}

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

export default MedicineAnalysis;
