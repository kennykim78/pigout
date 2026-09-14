import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  addMedicine as addMedicineAPI,
  analyzeQuickMedicineCompatibility,
  saveMedicineAnalysisHistory,
} from "../services/api";
import { useAdMob } from "../hooks/useAdMob";
import {
  looksLikeHealthFood,
  resolveIsHealthFood,
} from "../utils/medicineUtils";
import ShareModal from "../components/ShareModal";
import MedicineRegistrationModal from "../components/MedicineRegistrationModal";
import { shareAnalysisResult, saveAnalysisResult } from "../utils/shareHelper";
import ReportContentButton from "../components/ReportContentButton";
import AppAlertModal from "../components/AppAlertModal";

const MedicineQuickResult = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const resultRef = useRef(null);
  const { showBanner, removeBanner } = useAdMob();

  useEffect(() => {
    showBanner();
    return () => {
      removeBanner();
    };
  }, []);

  // state: { analysisData, inputImage, medicines }
  const {
    analysisData,
    inputImage,
    medicines: currentMedicines,
    existingMedicines,
    newMedicines,
  } = location.state || {};

  const [isSharing, setIsSharing] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  // 공유/저장 결과 알림 (원시 브라우저 alert 대체)
  const [alertMsg, setAlertMsg] = useState(null);
  const [sharePreviewUrl, setSharePreviewUrl] = useState(null);
  const [shareBlob, setShareBlob] = useState(null);
  const [shareCanvas, setShareCanvas] = useState(null);
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [quickCheck, setQuickCheck] = useState({
    loading: false,
    status: analysisData?.quickCheck?.status || null,
    message: analysisData?.quickCheck?.message || "",
  });

  const saveMedicineHistory = useCallback(
    async (quickCheckResult = null) => {
      if (!analysisData || !analysisData.verifiedMedicines) {
        return;
      }

      try {
        const medicineNames = (analysisData.verifiedMedicines || [])
          .map((m) => m.apiMatch?.itemName || m.detectedName)
          .filter(Boolean);

        if (medicineNames.length > 0) {
          const quickCheckData =
            quickCheckResult ||
            (analysisData?.quickCheck?.status
              ? {
                  status: analysisData.quickCheck.status,
                  message: analysisData.quickCheck.message || "",
                }
              : null);

          // DB에 저장 (await 없음 - 백그라운드 저장)
          try {
            await saveMedicineAnalysisHistory({
              medicineNames,
              verifiedMedicines: analysisData.verifiedMedicines || [],
              existingMedicineNames:
                (existingMedicines || []).map((m) => m.name || m.itemName) ||
                [],
              newMedicineNames:
                (newMedicines || []).map((m) => m.name || m.itemName) || [],
              quickCheck: quickCheckData,
              detailedAnalysis: analysisData.detailedAnalysis || null,
              overallScore: analysisData.overallScore,
              overallSafety: analysisData.overallSafety,
            });
          } catch (dbError) {
            console.warn("[MedicineHistory] DB 저장 실패:", dbError);
            // DB 저장 실패해도 계속 진행
          }

          // localStorage에도 저장 (기존 방식 유지)
          try {
            const historyKey = "checkyak-medicine-history";
            const existing = JSON.parse(
              localStorage.getItem(historyKey) || "[]",
            );

            const currentMedicineSnapshot = (currentMedicines || []).map(
              (med) => ({
                id: med?.id,
                name: med?.name || med?.itemName || med?.detectedName,
                itemName: med?.itemName || med?.name || med?.detectedName,
              }),
            );

            const newEntry = {
              id: Date.now().toString(),
              medicines: medicineNames,
              analysis: analysisData.analysis || "",
              verifiedMedicines: analysisData.verifiedMedicines || [],
              detailedAnalysis: analysisData.detailedAnalysis || null,
              quickCheck: quickCheckData,
              inputImage: inputImage || null,
              currentMedicines: currentMedicineSnapshot,
              createdAt: new Date().toISOString(),
            };

            const filtered = existing.filter(
              (e) => e.medicines.join(",") !== medicineNames.join(","),
            );
            const updated = [newEntry, ...filtered].slice(0, 10);
            localStorage.setItem(historyKey, JSON.stringify(updated));
          } catch (localError) {
            console.warn(
              "[MedicineHistory] localStorage 저장 실패:",
              localError,
            );
          }
        }
      } catch (e) {
        console.warn("[MedicineHistory] 일반 오류:", e);
      }
    },
    [
      analysisData,
      currentMedicines,
      inputImage,
      existingMedicines,
      newMedicines,
    ],
  );

  // 건강식품 유틸은 상단에서 import

  useEffect(() => {
    if (!analysisData || !analysisData.verifiedMedicines) {
      navigate(-1);
      return;
    }
    // #9: 약 분석 이력을 localStorage에 저장
    saveMedicineHistory();
  }, [analysisData, navigate, saveMedicineHistory]);

  const verifiedList =
    (newMedicines && newMedicines.length > 0
      ? newMedicines
      : analysisData?.verifiedMedicines) || [];
  const existingList =
    (existingMedicines && existingMedicines.length > 0
      ? existingMedicines
      : currentMedicines) || [];

  const quickCheckNames = verifiedList
    .map((med) => med.apiMatch?.itemName || med.detectedName)
    .filter(Boolean);
  const quickCheckKey = quickCheckNames.join("|");

  useEffect(() => {
    if (quickCheckNames.length === 0) {
      setQuickCheck({
        loading: false,
        status: null,
        message: "분석된 신규 약이 없습니다.",
      });
      return;
    }

    if (analysisData?.quickCheck?.status) {
      setQuickCheck({
        loading: false,
        status: analysisData.quickCheck.status,
        message: analysisData.quickCheck.message || "",
      });
      return;
    }

    let cancelled = false;

    const runQuickCheck = async () => {
      try {
        setQuickCheck({ loading: true, status: null, message: "" });
        const result = await analyzeQuickMedicineCompatibility(quickCheckNames);
        if (cancelled) return;

        const resolvedQuickCheck = {
          status: result?.status || "good",
          message:
            result?.message ||
            "현재 복용약과 신규 약 사이에서 확인된 병용주의 정보가 없습니다.",
        };

        setQuickCheck({
          loading: false,
          status: resolvedQuickCheck.status,
          message: resolvedQuickCheck.message,
        });
        saveMedicineHistory(resolvedQuickCheck);
      } catch (error) {
        if (cancelled) return;
        const failedQuickCheck = {
          status: "unknown",
          message:
            "간단 분석에 실패했습니다. 자세히 보기에서 다시 확인해주세요.",
        };
        setQuickCheck({
          loading: false,
          status: failedQuickCheck.status,
          message: failedQuickCheck.message,
        });
        saveMedicineHistory(failedQuickCheck);
      }
    };

    runQuickCheck();

    return () => {
      cancelled = true;
    };
  }, [quickCheckKey, analysisData?.quickCheck?.status, saveMedicineHistory]);

  const isWarning = quickCheck.status === "bad";
  const quickText =
    quickCheck.message ||
    (quickCheck.loading
      ? "현재 복용약과 신규 약을 빠르게 확인 중입니다..."
      : "간단 상호작용 결과를 불러오지 못했습니다.");

  const handleDetailClick = () => {
    navigate("/medicine/analysis", {
      state: {
        analysisResult: analysisData?.detailedAnalysis || null,
        existingMedicines: existingList,
        newMedicines: verifiedList,
        inputImage,
        useStreaming: !analysisData?.detailedAnalysis, // 상세 분석 데이터가 없으면 스트리밍
      },
    });
  };

  const handleSaveToMyMedicines = async () => {
    setIsAdding(true);
    let successCount = 0;
    const medicineNames = verifiedList.map(
      (med) => med.apiMatch?.itemName || med.detectedName,
    );

    for (const med of verifiedList) {
      try {
        const itemName = med.apiMatch?.itemName || med.detectedName;
        const entpName =
          med.apiMatch?.entpName || med.manufacturer || "(정보 없음)";
        const itemSeq = med.apiMatch?.itemSeq || "";
        await addMedicineAPI({
          itemName,
          entpName,
          itemSeq,
          isHealthFood: resolveIsHealthFood(med, itemName),
          _isAIGenerated:
            med._isAIGenerated === true ||
            med?.apiMatch?._isAIGenerated === true,
          _source: med._source || med?.apiMatch?._source,
        });
        successCount++;
      } catch (err) {
        console.error(err);
      }
    }
    setIsAdding(false);
    if (successCount > 0) {
      setShowRegisterModal(false);
      // 약 체크 탭이 아니라 약 검색·등록으로 복귀 — 이어서 다른 약을 더 등록할 수 있게.
      // (MedicineConfirm 의 추가 경로와 동일한 이유)
      navigate("/medicine/add");
    }
  };

  const handleShareClick = async () => {
    if (!resultRef.current) return;
    setIsSharing(true);
    try {
      // 동적 import: 공유 시에만 html2canvas 로드
      const { default: html2canvas } = await import("html2canvas");
      await new Promise((r) => setTimeout(r, 100));
      const canvas = await html2canvas(resultRef.current, {
        scale: 2,
        useCORS: true,
        backgroundColor: "#fcf9f8",
      });
      setShareCanvas(canvas);
      const blob = await new Promise((resolve) =>
        canvas.toBlob(resolve, "image/png"),
      );
      setShareBlob(blob);
      setSharePreviewUrl(URL.createObjectURL(blob));
      setShowShareModal(true);
    } catch (error) {
      console.error("이미지 생성 실패:", error);
    } finally {
      setIsSharing(false);
    }
  };

  const handleShareOther = async () => {
    if (!shareCanvas) return;
    await shareAnalysisResult(shareCanvas, "약물 분석 결과", { notify: setAlertMsg });
    setShowShareModal(false);
  };

  const handleSaveImage = async () => {
    if (!shareCanvas) return;
    await saveAnalysisResult(shareCanvas, "약물 분석 결과", { notify: setAlertMsg });
    setShowShareModal(false);
  };

  return (
    <div className="bg-surface text-on-surface min-h-screen flex flex-col font-body">
      {/* TopAppBar */}
      <header className="bg-surface/70 backdrop-blur-md sticky top-0 z-50 flex items-center justify-between w-full px-6 h-[72px]">
        <button
          onClick={() => navigate(-1)}
          className="flex items-center justify-center w-10 h-10 hover:bg-surface-container transition-colors duration-200 active:scale-95 rounded-full"
        >
          <span className="material-symbols-outlined text-primary">
            arrow_back
          </span>
        </button>
        <h1 className="text-2xl font-bold text-on-surface font-headline tracking-tight">
          💊 분석 결과
        </h1>
        <div className="w-10"></div>
      </header>

      {/* Wrapping content for Share screenshot */}
      <div
        ref={resultRef}
        className="flex-1 max-w-md mx-auto w-full px-6 pt-8 pb-6 flex flex-col gap-8 bg-surface"
      >
        {/* Primary Warning Card */}
        <section>
          {isWarning ? (
            <div className="bg-[#FFF9C4] rounded-3xl p-8 shadow-sm border-l-8 border-[#FFD600]">
              <div className="flex items-center gap-2 mb-4">
                <span className="text-3xl">⚠️</span>
                <h2 className="text-2xl font-extrabold text-on-surface font-headline tracking-tight">
                  간단 체크: 주의 필요
                </h2>
              </div>
              <p className="text-[18px] leading-[1.6] font-semibold text-on-surface whitespace-pre-line">
                {quickText}
              </p>
            </div>
          ) : (
            <div className="bg-tertiary-fixed/30 rounded-3xl p-8 shadow-sm border-l-8 border-tertiary">
              <div className="flex items-center gap-2 mb-4">
                <span className="text-3xl">
                  {quickCheck.loading ? "⏳" : "✅"}
                </span>
                <h2 className="text-2xl font-extrabold text-on-surface font-headline tracking-tight">
                  {quickCheck.loading
                    ? "간단 체크: 확인 중"
                    : "간단 체크: 이상 없음"}
                </h2>
              </div>
              <p className="text-[18px] leading-[1.6] font-semibold text-on-surface whitespace-pre-line">
                {quickText}
              </p>
            </div>
          )}
        </section>

        {/* Recognized Medicines Section */}
        <section>
          <h3 className="text-sm font-bold text-on-surface-variant uppercase tracking-widest mb-4 px-1">
            인식된 약물 정보
          </h3>
          <div className="flex flex-wrap gap-3">
            {verifiedList.map((med, idx) => {
              const name = med.apiMatch?.itemName || med.detectedName;
              return (
                <div
                  key={idx}
                  className="bg-surface-container-lowest border border-outline-variant/30 px-5 py-3 rounded-full flex items-center gap-2 shadow-sm"
                >
                  <span className="w-3 h-3 rounded-full bg-secondary-fixed"></span>
                  <span className="text-[16px] font-bold text-on-surface">
                    {name}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Action Button Stack (Now in general flow, below the main content) */}
      <div className="p-6 pb-24 bg-surface flex flex-col gap-3 w-full max-w-md mx-auto">
        <button
          onClick={() => setShowRegisterModal(true)}
          disabled={isAdding || verifiedList.length === 0}
          className="w-full h-[52px] border-2 border-secondary bg-white text-secondary font-bold text-lg rounded-xl flex items-center justify-center gap-2 active:scale-95 transition-all hover:bg-secondary/5 disabled:opacity-50"
        >
          <span className="text-xl">💾</span>내 복용약에 추가
        </button>
        <button
          onClick={handleShareClick}
          disabled={isSharing}
          className="w-full h-[52px] border-2 border-outline-variant/40 bg-white text-on-surface-variant font-bold text-lg rounded-xl flex items-center justify-center gap-2 active:scale-95 transition-all hover:bg-surface-container disabled:opacity-50"
        >
          <span className="text-xl">📤</span>
          {isSharing ? "이미지 생성 중..." : "결과 이미지로 공유"}
        </button>
        <button
          className="w-full h-[60px] bg-gradient-to-r from-[#1C1B1B] to-[#4F4E4E] text-surface-container-lowest font-extrabold text-[20px] rounded-2xl flex items-center justify-center gap-3 shadow-lg active:scale-95 transition-all mt-1"
          onClick={handleDetailClick}
        >
          <span
            className="material-symbols-outlined text-2xl"
            style={{ fontVariationSettings: "'FILL' 1" }}
          >
            search
          </span>
          상세분석하기
        </button>
        <footer className="flex flex-col items-center gap-2 pt-2 pb-2 text-center">
          <p className="text-[12px] font-medium text-on-surface-variant opacity-60">
            AI 분석 결과는 참고용이며 의학적 판단 및 처방을 대체하지 않습니다.
          </p>
          <ReportContentButton
            targetType="medicine"
            contentSnapshot={quickText}
          />
        </footer>
      </div>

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

      <MedicineRegistrationModal
        isOpen={showRegisterModal}
        medicines={verifiedList.map(
          (m) => m.apiMatch?.itemName || m.detectedName,
        )}
        onConfirm={handleSaveToMyMedicines}
        onCancel={() => setShowRegisterModal(false)}
      />
    </div>
  );
};

export default MedicineQuickResult;
