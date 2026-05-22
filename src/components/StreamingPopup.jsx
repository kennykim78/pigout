import { useEffect, useState } from "react";
import { useAdMob } from "../hooks/useAdMob";

/**
 * StreamingPopup - AI 분석 스트리밍 진행 팝업
 * SCSS 제거, Tailwind CSS v3 적용
 */
const StreamingPopup = ({
  isOpen,
  title = "AI가 분석 중이에요",
  stages = [],
  progress = 0,
  onComplete,
}) => {
  const [currentStage, setCurrentStage] = useState(null);
  const [visible, setVisible] = useState(true);
  const { showBannerAd, removeBannerAd } = useAdMob();

  useEffect(() => {
    if (isOpen) {
      showBannerAd();
    } else {
      removeBannerAd();
    }
    return () => {
      removeBannerAd();
    };
  }, [isOpen, showBannerAd, removeBannerAd]);

  useEffect(() => {
    const loadingStage = stages.find((s) => s.status === "loading");
    const lastComplete = [...stages].reverse().find((s) => s.status === "complete");
    const activeStage = loadingStage || lastComplete;

    if (activeStage && activeStage !== currentStage) {
      setVisible(false);
      setTimeout(() => {
        setCurrentStage(activeStage);
        setVisible(true);
      }, 200);
    }
  }, [stages]);

  useEffect(() => {
    if (progress >= 100 && isOpen) {
      setTimeout(() => {
        if (onComplete) onComplete();
        window.scrollTo({ top: 0, behavior: "smooth" });
      }, 800);
    }
  }, [progress, isOpen, onComplete]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="bg-surface rounded-3xl shadow-2xl p-8 w-[85vw] max-w-sm flex flex-col items-center gap-6">
        {/* 스피너 */}
        <div className="w-14 h-14 rounded-full border-4 border-secondary/20 border-t-secondary animate-spin" />

        {/* 타이틀 */}
        <h3 className="text-[20px] font-extrabold text-on-surface font-headline tracking-tight text-center">
          {title}
        </h3>

        {/* 현재 단계 */}
        <div
          className={`min-h-[40px] flex flex-col items-center gap-1 transition-opacity duration-200 ${
            visible ? "opacity-100" : "opacity-0"
          }`}
        >
          {currentStage && (
            <>
              <div className="flex items-center gap-2">
                <span className="text-xl">
                  {currentStage.status === "complete" ? "✅" : "🔄"}
                </span>
                <span className="text-[16px] font-bold text-on-surface">
                  {currentStage.name}
                </span>
              </div>
              {currentStage.message && (
                <p className="text-[13px] text-on-surface-variant text-center">
                  {currentStage.message}
                </p>
              )}
            </>
          )}
        </div>

        {/* 진행 바 */}
        <div className="w-full flex flex-col gap-2">
          <div className="w-full bg-surface-container rounded-full h-2 overflow-hidden">
            <div
              className="bg-secondary h-2 rounded-full transition-all duration-500 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
          <span className="text-center text-[13px] font-bold text-on-surface-variant">
            {Math.round(progress)}%
          </span>
        </div>
      </div>
    </div>
  );
};

export default StreamingPopup;
