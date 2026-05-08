import { useState, useRef, useCallback } from "react";

export const TEXT_ANALYSIS_MESSAGES = [
  { name: "입력하신 내용을 확인하고 있습니다.", icon: "📝" },
  { name: "내용을 면밀하게 분석중입니다.", icon: "🔍" },
  { name: "필요한 정보를 매칭하는 중입니다.", icon: "⚙️" },
  { name: "최종 결과를 정리하고 있습니다.", icon: "✨" },
];

export const IMAGE_ANALYSIS_MESSAGES = [
  { name: "이미지의 내용을 확인하기 위해", icon: "📸" },
  { name: "이미지를 면밀하게 분석중입니다.", icon: "🔍" },
  { name: "필요한 정보를 매칭하는 중입니다.", icon: "⚙️" },
  { name: "최종 결과를 정리하고 있습니다.", icon: "✨" },
];

/**
 * 분석 로딩 메시지 사이클링 훅
 * Main, Medicine, MedicineAdd 에서 공통으로 사용
 */
export const useAnalysisMessages = () => {
  const [analysisStages, setAnalysisStages] = useState([]);
  const [analysisProgress, setAnalysisProgress] = useState(0);
  const stageIntervalRef = useRef(null);

  const startMessageCycling = useCallback((isImage = true) => {
    const messages = isImage ? IMAGE_ANALYSIS_MESSAGES : TEXT_ANALYSIS_MESSAGES;
    let currentIndex = 0;
    setAnalysisStages([{ key: 0, ...messages[0], status: "loading" }]);
    setAnalysisProgress(10);
    stageIntervalRef.current = setInterval(() => {
      currentIndex = (currentIndex + 1) % messages.length;
      setAnalysisStages([
        { key: currentIndex, ...messages[currentIndex], status: "loading" },
      ]);
      setAnalysisProgress((prev) => Math.min(prev + 10, 95));
    }, 2000);
  }, []);

  const stopMessageCycling = useCallback(() => {
    if (stageIntervalRef.current) {
      clearInterval(stageIntervalRef.current);
      stageIntervalRef.current = null;
    }
    setAnalysisProgress(100);
    setAnalysisStages([]);
  }, []);

  return {
    analysisStages,
    analysisProgress,
    startMessageCycling,
    stopMessageCycling,
  };
};
