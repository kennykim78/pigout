import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import html2canvas from "html2canvas";
import { addMedicine as addMedicineAPI } from "../services/api";
import ShareModal from "../components/ShareModal";
import MedicineRegistrationModal from "../components/MedicineRegistrationModal";

const MedicineQuickResult = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const resultRef = useRef(null);
  
  // state: { analysisData, inputImage, medicines }
  const { analysisData, inputImage, medicines: currentMedicines } = location.state || {};
  
  const [isSharing, setIsSharing] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [sharePreviewUrl, setSharePreviewUrl] = useState(null);
  const [shareBlob, setShareBlob] = useState(null);
  const [showRegisterModal, setShowRegisterModal] = useState(false);

  useEffect(() => {
    if (!analysisData || !analysisData.verifiedMedicines) {
      navigate(-1);
      return;
    }
    // #9: 약 분석 이력을 localStorage에 저장
    try {
      const historyKey = "checkyak-medicine-history";
      const existing = JSON.parse(localStorage.getItem(historyKey) || "[]");
      const medicineNames = (analysisData.verifiedMedicines || [])
        .map(m => m.apiMatch?.itemName || m.detectedName)
        .filter(Boolean);
      
      if (medicineNames.length > 0) {
        const newEntry = {
          id: Date.now().toString(),
          medicines: medicineNames,
          analysis: analysisData.analysis || "",
          createdAt: new Date().toISOString(),
        };
        // 중복 제거 후 최근 10개 유지
        const filtered = existing.filter(e => e.medicines.join(",") !== medicineNames.join(","));
        const updated = [newEntry, ...filtered].slice(0, 10);
        localStorage.setItem(historyKey, JSON.stringify(updated));
      }
    } catch (e) {
      console.warn("[MedicineHistory] 저장 실패:", e);
    }
  }, [analysisData, navigate]);

  const verifiedList = analysisData?.verifiedMedicines || [];
  
  // Try to find the interaction text. Fallback to generic text or success text.
  const interactionText = analysisData?.analysis || analysisData?.message || 
    (verifiedList.length > 0 ? "인식된 약물의 상호작용 및 세부 분석을 확인하세요." : "분석된 약물이 없습니다.");
  
  const isWarning = interactionText.includes("주의") || interactionText.includes("위험") || interactionText.includes("경고") || interactionText.includes("금기");

  const handleDetailClick = () => {
    // MedicineAnalysis가 기대하는 형식으로 state 전달
    // location.state.analysisResult OR location.state.medicines (배열)
    navigate("/medicine/analysis", {
      state: {
        analysisResult: analysisData?.detailedAnalysis || null,
        medicines: verifiedList, // verifiedMedicines 배열을 medicines로 전달
        inputImage,
        useStreaming: !analysisData?.detailedAnalysis, // 상세 분석 데이터가 없으면 스트리밍
      }
    });
  };

  const handleSaveToMyMedicines = async () => {
    setIsAdding(true);
    let successCount = 0;
    const medicineNames = verifiedList.map(med => med.apiMatch?.itemName || med.detectedName);

    for (const med of verifiedList) {
      try {
        const itemName = med.apiMatch?.itemName || med.detectedName;
        const entpName = med.apiMatch?.entpName || med.manufacturer || "(정보 없음)";
        const itemSeq = med.apiMatch?.itemSeq || "";
        await addMedicineAPI({ itemName, entpName, itemSeq, isHealthFood: false });
        successCount++;
      } catch (err) { console.error(err); }
    }
    setIsAdding(false);
    if (successCount > 0) {
      setShowRegisterModal(false);
      navigate("/medicine");
    }
  };

  const handleShareClick = async () => {
    if (!resultRef.current) return;
    setIsSharing(true);
    try {
      await new Promise(r => setTimeout(r, 100));
      const canvas = await html2canvas(resultRef.current, { scale: 2, useCORS: true, backgroundColor: "#fcf9f8" });
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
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
    if (!shareBlob) return;
    const file = new File([shareBlob], 'medicine_analysis.png', { type: 'image/png' });
    try {
      if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ title: `[체체크] 내 약 분석 결과`, files: [file] });
      } else handleSaveImage();
    } catch (e) { console.error(e); }
    setShowShareModal(false);
  };

  const handleSaveImage = () => {
    if (!shareBlob) return;
    const url = URL.createObjectURL(shareBlob);
    const a = document.createElement("a");
    a.href = url; a.download = `체체크_약분석.png`;
    document.body.appendChild(a); a.click();
    document.body.removeChild(a); URL.revokeObjectURL(url);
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
          <span className="material-symbols-outlined text-primary">arrow_back</span>
        </button>
        <h1 className="text-2xl font-bold text-on-surface font-headline tracking-tight">💊 분석 결과</h1>
        <div className="w-10"></div>
      </header>

      {/* Wrapping content for Share screenshot */}
      <div ref={resultRef} className="flex-1 max-w-md mx-auto w-full px-6 pt-8 pb-32 flex flex-col gap-8 bg-surface">
        
        {/* Primary Warning Card */}
        <section>
          {isWarning ? (
            <div className="bg-[#FFF9C4] rounded-3xl p-8 shadow-sm border-l-8 border-[#FFD600]">
              <div className="flex items-center gap-2 mb-4">
                <span className="text-3xl">⚠️</span>
                <h2 className="text-2xl font-extrabold text-on-surface font-headline tracking-tight">상호작용 주의사항</h2>
              </div>
              <p className="text-[18px] leading-[1.6] font-semibold text-on-surface whitespace-pre-line">
                {interactionText}
              </p>
            </div>
          ) : (
            <div className="bg-tertiary-fixed/30 rounded-3xl p-8 shadow-sm border-l-8 border-tertiary">
              <div className="flex items-center gap-2 mb-4">
                <span className="text-3xl">✅</span>
                <h2 className="text-2xl font-extrabold text-on-surface font-headline tracking-tight">안전한 복용</h2>
              </div>
              <p className="text-[18px] leading-[1.6] font-semibold text-on-surface whitespace-pre-line">
                특별히 주의해야 할 위험한 상호작용이 발견되지 않았습니다.
              </p>
            </div>
          )}
        </section>

        {/* Recognized Medicines Section */}
        <section>
          <h3 className="text-sm font-bold text-on-surface-variant uppercase tracking-widest mb-4 px-1">인식된 약물 정보</h3>
          <div className="flex flex-wrap gap-3">
            {verifiedList.map((med, idx) => {
               const name = med.apiMatch?.itemName || med.detectedName;
               return (
                  <div key={idx} className="bg-surface-container-lowest border border-outline-variant/30 px-5 py-3 rounded-full flex items-center gap-2 shadow-sm">
                    <span className="w-3 h-3 rounded-full bg-secondary-fixed"></span>
                    <span className="text-[16px] font-bold text-on-surface">{name}</span>
                  </div>
               );
            })}
          </div>
        </section>
      </div>

      {/* Action Button Stack (Outside of screenshot ref ideally, but we placed it absolute at bottom) */}
      <div className="fixed bottom-0 left-0 right-0 p-6 bg-gradient-to-t from-surface via-surface/90 to-transparent flex flex-col gap-3 z-40 max-w-md mx-auto w-full pb-safe">
        <button
          onClick={() => setShowRegisterModal(true)}
          disabled={isAdding || verifiedList.length === 0}
          className="w-full h-[52px] border-2 border-secondary bg-white text-secondary font-bold text-lg rounded-xl flex items-center justify-center gap-2 active:scale-95 transition-all hover:bg-secondary/5 disabled:opacity-50"
        >
          <span className="text-xl">💾</span>
          내 복용약에 추가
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
          <span className="material-symbols-outlined text-2xl" style={{ fontVariationSettings: "'FILL' 1" }}>search</span>
          자세히 보기
        </button>
      </div>

      <ShareModal
        isOpen={showShareModal}
        previewImageUrl={sharePreviewUrl}
        onShareOther={handleShareOther}
        onSaveImage={handleSaveImage}
        onClose={() => setShowShareModal(false)}
      />

      <MedicineRegistrationModal
        isOpen={showRegisterModal}
        medicines={verifiedList.map(m => m.apiMatch?.itemName || m.detectedName)}
        onConfirm={handleSaveToMyMedicines}
        onCancel={() => setShowRegisterModal(false)}
      />
    </div>
  );
};

export default MedicineQuickResult;
