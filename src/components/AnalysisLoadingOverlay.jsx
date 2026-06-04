import React, { useEffect } from "react";
import { useAdMob } from "../hooks/useAdMob";

/**
 * AnalysisLoadingOverlay - AI 분석 로딩 오버레이
 * Stitch Modal6 디자인 기반 Tailwind CSS 구현
 * 사용처: Main.jsx, Medicine.jsx (분석 진행 중 표시)
 * 
 * Props:
 *   isOpen: boolean
 *   stages: Array<{ key: number, name: string, icon: string, status: 'done'|'loading'|'pending' }>
 *   progress: number (0-100)
 */

const AnalysisLoadingOverlay = ({ isOpen, stages = [], progress = 0 }) => {
  const { showBannerAd, removeBannerAd } = useAdMob();

  useEffect(() => {
    let timeoutId;
    if (isOpen) {
      // 전면 광고 노출 후 딤 레이어가 켜질 때의 네이티브 충돌 방지를 위해 미세한 딜레이(200ms) 추가
      timeoutId = setTimeout(() => {
        showBannerAd();
      }, 200);
    } else {
      removeBannerAd();
    }
    return () => {
      clearTimeout(timeoutId);
      removeBannerAd();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const currentStage = stages[0];

  return (
    <div className="fixed inset-0 z-[500] flex items-center justify-center bg-black/60 backdrop-blur-sm p-6">
      {/* 로딩 카드 */}
      <section className="w-full max-w-sm bg-surface-container-lowest rounded-[16px] shadow-2xl p-8 flex flex-col items-center">
        {/* 헤더 */}
        <div className="text-center mb-8">
          <h1 className="text-[22px] font-bold text-on-surface mb-2 leading-tight">
            AI가 분석 중이에요...
          </h1>
          <p className="text-on-surface-variant text-sm">
            정확한 결과를 위해 데이터를 검토하고 있습니다
          </p>
        </div>

        {/* 현재 단계 표시 */}
        {currentStage && (
          <div className="w-full mb-8">
            {/* 진행 표시 아이콘 + 텍스트 */}
            <div className="flex items-center gap-4 justify-center mb-6">
              <div className="text-3xl animate-bounce">{currentStage.icon}</div>
              <span className="text-on-surface font-bold text-lg">{currentStage.name}</span>
            </div>

            {/* 진행률 바 */}
            <div className="w-full h-2 bg-surface-container rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-secondary to-secondary-fixed-dim rounded-full transition-all duration-500"
                style={{ width: `${progress}%` }}
              />
            </div>
            <p className="text-right text-xs text-on-surface-variant mt-1">{progress}%</p>
          </div>
        )}

        {/* 단계 없을 때 기본 스피너 */}
        {stages.length === 0 && (
          <div className="mb-8">
            <div className="w-12 h-12 rounded-full border-4 border-surface-container border-t-secondary animate-spin mx-auto" />
          </div>
        )}

        {/* 하단 도움말 */}
        <footer className="w-full text-center">
          <div className="inline-block px-4 py-2 bg-surface-container-low rounded-full">
            <p className="text-on-surface-variant text-sm font-medium">
              잠시만 기다려주세요
            </p>
          </div>
        </footer>
      </section>
    </div>
  );
};

export default AnalysisLoadingOverlay;
