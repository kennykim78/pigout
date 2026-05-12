import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import html2canvas from "html2canvas";
import ShareModal from "../components/ShareModal";

const FoodQuickResult = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const resultRef = useRef(null);
  const [viewState, setViewState] = useState(location.state || null);

  const {
    foodName,
    imageUrl,
    imageBase64,
    score,
    analysis,
    detailedAnalysis,
    analysisId,
    category,
    useStreaming,
  } = viewState || {};

  const [isSharing, setIsSharing] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [sharePreviewUrl, setSharePreviewUrl] = useState(null);
  const [shareBlob, setShareBlob] = useState(null);

  useEffect(() => {
    if (location.state && location.state.foodName) {
      setViewState(location.state);
      sessionStorage.setItem(
        "foodQuickResultState",
        JSON.stringify(location.state),
      );
      return;
    }

    const saved = sessionStorage.getItem("foodQuickResultState");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed?.foodName) {
          setViewState(parsed);
          return;
        }
      } catch (e) {
        console.warn("quick-result state restore failed:", e);
      }
    }

    navigate(-1);
  }, [location.state, navigate]);

  const handleDetailClick = () => {
    navigate("/result2", {
      state: {
        foodName,
        imageUrl,
        imageBase64,
        score,
        analysis,
        detailedAnalysis,
        analysisId,
        useStreaming: true, // 상세 분석은 항상 스트리밍으로 최신 분석 수행
      },
    });
  };

  const handleShareClick = async () => {
    if (!resultRef.current) return;
    setIsSharing(true);
    try {
      await new Promise((r) => setTimeout(r, 100));
      const canvas = await html2canvas(resultRef.current, {
        scale: 2,
        useCORS: true,
        backgroundColor: "#f6f3f2",
      });
      const blob = await new Promise((resolve) =>
        canvas.toBlob(resolve, "image/png"),
      );
      const previewUrl = URL.createObjectURL(blob);
      setShareBlob(blob);
      setSharePreviewUrl(previewUrl);
      setShowShareModal(true);
    } catch (error) {
      console.error("캡처 실패:", error);
      alert("이미지 생성 중 오류가 발생했습니다.");
    } finally {
      setIsSharing(false);
    }
  };

  const handleShareOther = async () => {
    if (!shareBlob) return;
    const file = new File([shareBlob], "food_analysis.png", {
      type: "image/png",
    });
    try {
      if (
        navigator.share &&
        navigator.canShare &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          title: `[체체크] ${foodName} 분석 결과`,
          files: [file],
        });
      } else {
        handleSaveImage();
      }
    } catch (e) {
      console.error(e);
    }
    setShowShareModal(false);
  };

  const handleSaveImage = () => {
    if (!shareBlob) return;
    const url = URL.createObjectURL(shareBlob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `체체크_${foodName}_분석.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setShowShareModal(false);
  };

  // UI decisions based on analysis
  const determineStatus = () => {
    if (!analysis)
      return {
        bgColor: "bg-surface-container",
        icon: "info",
        title: "분석 완료",
        message: "결과를 확인하세요.",
      };

    const analysisText = analysis.toLowerCase();
    if (
      analysisText.includes("주의") ||
      analysisText.includes("위험") ||
      analysisText.includes("나쁨") ||
      score < 50
    ) {
      return {
        bgColor: "bg-error",
        icon: "error",
        title: "주의가 필요해요",
        message: analysis,
      };
    } else if (analysisText.includes("경고") || score < 70) {
      return {
        bgColor: "bg-[#FF8F00]", // caution
        icon: "warning",
        title: "조금 아쉬워요",
        message: analysis,
      };
    } else {
      return {
        bgColor: "bg-tertiary",
        icon: "check_circle",
        title: "좋은 선택이에요!",
        message: analysis,
      };
    }
  };

  const statusInfo = determineStatus();

  return (
    <div className="bg-surface-container-low text-on-surface min-h-screen flex flex-col font-body">
      {/* Top AppBar */}
      <header className="bg-surface/70 backdrop-blur-md sticky top-0 z-50 w-full flex items-center justify-between px-6 h-[64px]">
        <button
          onClick={() => navigate(-1)}
          className="flex items-center justify-center w-10 h-10 hover:opacity-80 transition-opacity active:scale-95 duration-150"
        >
          <span className="material-symbols-outlined text-primary">
            arrow_back
          </span>
        </button>
        <h1 className="font-headline text-[24px] font-bold tracking-tight text-on-surface">
          음식 분석 결과
        </h1>
        <div className="w-10"></div>
          상세 분석하기

      {/* Wrapping the content that will be screenshotted */}
      <div
        ref={resultRef}
        className="flex-1 flex flex-col p-6 gap-8 bg-surface-container-low pb-24"
      >
        {/* Header Section: Food Profile */}
        <section className="flex flex-col items-center gap-4">
          <div className="relative w-32 h-32 rounded-full overflow-hidden shadow-lg bg-surface-container-lowest border-4 border-surface-container-lowest">
            {imageUrl || imageBase64 ? (
              <img
                src={imageUrl || `data:image/jpeg;base64,${imageBase64}`}
                alt={foodName}
                className="w-full h-full object-cover"
                crossOrigin="anonymous"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-surface-variant">
                <span className="material-symbols-outlined text-[48px] text-on-surface-variant">
                  restaurant
                </span>
              </div>
            )}
          </div>
          <h2 className="text-[32px] font-extrabold tracking-tight text-on-surface text-center">
            {foodName}
          </h2>
        </section>

        {/* Main Result Card */}
        <section className="w-full">
          <div
            className={`${statusInfo.bgColor} rounded-3xl p-8 shadow-xl flex flex-col gap-6`}
          >
            <div className="flex items-center gap-3">
              <span
                className="material-symbols-outlined text-white text-[32px]"
                style={{ fontVariationSettings: "'FILL' 1" }}
              >
                {statusInfo.icon}
              </span>
              <span className="text-white text-[28px] font-bold tracking-tight leading-tight">
                {statusInfo.title}
              </span>
            </div>
            <p className="text-white text-[20px] font-bold leading-[1.5] tracking-tight whitespace-pre-line">
              {statusInfo.message || "분석 결과가 여기에 표시됩니다."}
            </p>
          </div>
        </section>

        {/* Insights / Details Bento Grid */}
        <section className="grid grid-cols-2 gap-4">
          <div className="bg-surface-container-lowest p-6 rounded-3xl flex flex-col gap-2 shadow-sm border border-outline-variant/10">
            <span className="material-symbols-outlined text-secondary">
              local_fire_department
            </span>
            <span className="text-on-surface-variant text-[14px] font-medium">
              건강 점수
            </span>
            <span className="text-on-surface text-[24px] font-bold">
              {score || "?"}{" "}
              <span className="text-lg text-on-surface-variant">점</span>
            </span>
          </div>
          <div className="bg-surface-container-lowest p-6 rounded-3xl flex flex-col gap-2 shadow-sm border border-outline-variant/10">
            <span className="material-symbols-outlined text-secondary">
              category
            </span>
            <span className="text-on-surface-variant text-[14px] font-medium">
              카테고리
            </span>
            <span className="text-on-surface text-[18px] font-bold break-keep">
              {category || "기타"}
            </span>
          </div>
        </section>
      </div>

      {/* Action Buttons (Excluded from screenshot ideally, but keeping it simple) */}
      <section className="fixed bottom-0 left-0 right-0 p-6 bg-gradient-to-t from-surface-container-low via-surface-container-low/90 to-transparent flex flex-col gap-4 z-40 max-w-md mx-auto w-full pb-safe">
        <button
          onClick={handleShareClick}
          disabled={isSharing}
          className="w-full h-[52px] bg-white border-2 border-secondary text-secondary rounded-[12px] flex items-center justify-center gap-2 font-bold text-[18px] active:scale-[0.98] transition-all hover:bg-secondary/5 disabled:opacity-70"
        >
          {isSharing ? (
            <span className="animate-pulse">이미지 생성 중...</span>
          ) : (
            <>
              <span className="material-symbols-outlined text-[20px]">
                ios_share
              </span>
              결과 이미지로 공유하기
            </>
          )}
        </button>
        <button
          onClick={handleDetailClick}
          className="w-full h-[56px] bg-gradient-to-r from-[#1A1A1A] to-[#333333] text-white rounded-[16px] flex items-center justify-center gap-2 font-bold text-[18px] shadow-lg active:scale-[0.98] transition-transform"
        >
          <span className="material-symbols-outlined text-[20px]">search</span>
          자세히 분석하기
        </button>
      </section>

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

export default FoodQuickResult;
