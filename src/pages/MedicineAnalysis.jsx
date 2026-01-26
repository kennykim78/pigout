import { useState, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { motion, useScroll, useTransform } from "framer-motion";
import {
  getMyMedicines,
  analyzeAllMedicinesStream,
  logActivity,
} from "../services/api";
import StreamingPopup from "../components/StreamingPopup";
import "./MedicineAnalysis.scss";

// 🆕 로컬 개발 및 테스트용 Mock 데이터
const MOCK_MEDICINE_ANALYSIS_DATA = {
  medicines: [
    { item_name: "리피토정 10mg" },
    { item_name: "아스피린 100mg" },
    { item_name: "메트포르민 500mg" },
  ],
  analysis: {
    overallSafety: "caution",
    overallScore: 72,
    scoreReason: "일부 약물 간 상호작용 주의가 필요합니다.",
    // 🆕 시각화: 부작용 위험도 (0-100)
    sideEffectRisk: {
      level: 35,
      label: "주의",
      description: "위장 장애 및 근육통 발생 가능성이 있습니다.",
    },
    // 🆕 시각화: 상호작용 통계
    interactionStats: {
      danger: 0,
      caution: 2,
      safe: 1,
    },
    keyInteractions: [
      {
        type: "caution",
        icon: "⚠️",
        drugs: ["리피토정", "아스피린"],
        description: "함께 복용 시 근육 손상 위험이 증가할 수 있습니다.",
        solution: "의심 증상(근육통) 발생 시 즉시 상담하세요.",
      },
      {
        type: "caution",
        icon: "⚠️",
        drugs: ["아스피린", "오메가3"],
        description: "과도한 출혈 위험이 있어 주의가 필요합니다.",
        solution: "멍이 자주 들거나 코피가 날 경우 용량 조절이 필요합니다.",
      },
    ],
    dangerousCombinations: [],
    cautionCombinations: [
      {
        drug1: "리피토정",
        drug2: "아스피린",
        interaction: "근육 손상 위험 증가",
      },
    ],
    // 🆕 시각화: 24시간 복용 타임라인
    intakeSchedule: [
      { time: "08:00", type: "meal", label: "아침 식사", icon: "☀️" },
      {
        time: "08:30",
        type: "med",
        label: "아스피린",
        desc: "식후 즉시",
        icon: "💊",
      },
      { time: "12:30", type: "meal", label: "점심 식사", icon: "🌤️" },
      {
        time: "13:00",
        type: "med",
        label: "메트포르민",
        desc: "식사 직후",
        icon: "💊",
      },
      { time: "19:00", type: "meal", label: "저녁 식사", icon: "🌙" },
      {
        time: "19:30",
        type: "med",
        label: "리피토정",
        desc: "저녁 식후 권장",
        icon: "💊",
      },
    ],
    // 🆕 시각화: 영양소 고갈 (드럭 머거)
    nutrientDepletion: [
      {
        nutrient: "CoQ10",
        amount: "심각",
        level: 80, // 0-100 chart gauge
        reason: "스타틴(리피토) 계열 약물 복용 시 체내 합성 저해",
        foods: ["소고기", "브로콜리"],
      },
      {
        nutrient: "Vitamin B12",
        amount: "주의",
        level: 50,
        reason: "메트포르민 장기 복용 시 흡수율 감소",
        foods: ["계란", "치즈", "우유"],
      },
    ],
    actionGuide: [
      {
        type: "timing",
        icon: "🕐",
        action: "리피토정은 저녁 식사 후 복용을 권장합니다.",
      },
      {
        type: "avoid",
        icon: "🚫",
        action: "자몽 주스와 함께 복용을 피해주세요.",
      },
      {
        type: "dosage",
        icon: "💊",
        action: "아스피린과 오메가3는 2시간 이상 간격을 두세요.",
      },
    ],
    alternatives: [
      {
        name: "코엔자임Q10",
        type: "supplement",
        reason: "스타틴 복용 시 감소하는 CoQ10 보충",
      },
      { name: "마그네슘", type: "supplement", reason: "근육 경련 예방에 도움" },
    ],
    actionSummary:
      "규칙적인 복용과 정기 검진을 권장합니다. 이상 증상 시 의사와 상담하세요.",
    summary: "전반적으로 안전하나 일부 조합에 주의가 필요합니다.",
  },
  dataSources: ["식약처 의약품안전정보", "약학정보원 KPIC", "DrugBank"],
};

// 🆕 Framer Stacking Card 래퍼 컴포넌트 (Result2와 동일)
const StackingCard = ({
  index,
  totalCards = 5,
  children,
  progress,
  range,
  targetScale,
}) => {
  const cardRef = useRef(null);
  const scale = useTransform(progress, range, [1, targetScale]);
  // 상단 -5vh에서 시작하여 카드당 25px씩 내려감
  const topStyle = `calc(-5vh + ${index * 25}px)`;

  // 순차적 등장 애니메이션
  const cardVariants = {
    hidden: { opacity: 0, y: 50 },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.6,
        delay: index * 0.15,
        ease: [0.22, 1, 0.36, 1],
      },
    },
  };

  return (
    <div
      ref={cardRef}
      className="medicine-analysis__card-wrapper"
      style={{
        height: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        position: "sticky",
        top: 0,
      }}
    >
      <motion.div
        className="medicine-analysis__card"
        initial="hidden"
        animate="visible"
        variants={cardVariants}
        style={{
          scale,
          top: topStyle,
          transformOrigin: "top center",
        }}
      >
        {children}
      </motion.div>
    </div>
  );
};

// 🆕 StackingCardsSection 컴포넌트 (Result2와 동일 구조)
const StackingCardsSection = ({
  analysis,
  dataSources,
  containerRef,
  isStreaming,
}) => {
  const stackRef = useRef(null);
  // 카드 구성: 안전도, 상호작용, 가이드, 대안, 요약 (총 5개)
  // 카드 구성: 1.종합분석 2.상호작용 3.생활가이드 4.맞춤솔루션 (총 4개)
  const totalCards = 4;

  // useScroll: containerRef(전체 스크롤 컨테이너) 내에서 stackRef(카드 스택 영역)의 스크롤 진행률 감지
  const { scrollYProgress } = useScroll({
    target: stackRef,
    container: containerRef,
    offset: ["start start", "end end"],
  });

  // 안전도 관련 유틸리티
  const getSafetyColor = (safety) => {
    switch (safety) {
      case "safe":
        return "#22c55e";
      case "caution":
        return "#f59e0b";
      case "danger":
        return "#ef4444";
      default:
        return "#6b7280";
    }
  };

  const getSafetyGradient = (safety) => {
    switch (safety) {
      case "safe":
        return "linear-gradient(135deg, #dcfce7 0%, #bbf7d0 100%)";
      case "caution":
        return "linear-gradient(135deg, #fef3c7 0%, #fde68a 100%)";
      case "danger":
        return "linear-gradient(135deg, #fee2e2 0%, #fecaca 100%)";
      default:
        return "linear-gradient(135deg, #f3f4f6 0%, #e5e7eb 100%)";
    }
  };

  // 🆕 시각화 도넛 차트 (CSS Conic Gradient)
  const renderDonutChart = (score, safety) => {
    const color = getSafetyColor(safety);
    const bg = "#e5e7eb";
    return (
      <div
        className="donut-chart"
        style={{
          background: `conic-gradient(${color} 0% ${score}%, ${bg} ${score}% 100%)`,
        }}
      >
        <div className="donut-chart__inner">
          <span className="donut-chart__score">{score}</span>
          <span className="donut-chart__label">점</span>
        </div>
      </div>
    );
  };

  // 🆕 부작용 위험도 게이지 (Needle Animation)
  const renderRiskGauge = (risk) => {
    if (!risk) return null;
    const rotation = (risk.level / 100) * 180 - 90; // -90deg ~ 90deg
    return (
      <div className="risk-gauge">
        <div className="risk-gauge__title">부작용 위험도</div>
        <div className="risk-gauge__body">
          <div className="risk-gauge__arc"></div>
          <div
            className="risk-gauge__needle"
            style={{ transform: `rotate(${rotation}deg)` }}
          ></div>
          <div className="risk-gauge__labels">
            <span>안전</span>
            <span>주의</span>
            <span>위험</span>
          </div>
        </div>
        <div className="risk-gauge__status">
          <span className="risk-gauge__value">{risk.label}</span>
          <p className="risk-gauge__desc">{risk.description}</p>
        </div>
      </div>
    );
  };

  // 🆕 24시간 타임라인 (가로 스크롤)
  const renderTimeline = (schedule) => {
    if (!schedule) return null;
    // 시간순 정렬
    const sorted = [...schedule].sort((a, b) => a.time.localeCompare(b.time));
    return (
      <div className="timeline-container">
        <h3 className="section-title">🕒 24시간 복용 스케줄</h3>
        <div className="timeline-scroll">
          <div className="timeline">
            <div className="timeline__line"></div>
            {sorted.map((item, idx) => (
              <div
                key={idx}
                className={`timeline__item timeline__item--${item.type}`}
              >
                <div className="timeline__time">{item.time}</div>
                <div className="timeline__dot"></div>
                <div className="timeline__content">
                  <span className="timeline__icon">{item.icon}</span>
                  <span className="timeline__label">{item.label}</span>
                  {item.desc && (
                    <span className="timeline__desc">{item.desc}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  };

  // 🆕 영양소 고갈 차트 (Bar Graph)
  const renderNutrientChart = (nutrients) => {
    if (!nutrients?.length) return null;
    return (
      <div className="nutrient-chart">
        <h3 className="section-title">💊 영양소 고갈 주의 (드럭 머거)</h3>
        <div className="nutrient-list">
          {nutrients.map((nut, idx) => (
            <div key={idx} className="nutrient-item">
              <div className="nutrient-item__header">
                <span className="nutrient-item__name">{nut.nutrient}</span>
                <span
                  className={`nutrient-item__badge nutrient-item__badge--${
                    nut.amount === "심각" ? "danger" : "caution"
                  }`}
                >
                  {nut.amount}
                </span>
              </div>
              <div className="nutrient-item__bar-bg">
                <div
                  className={`nutrient-item__bar-fill ${
                    nut.amount === "심각" ? "danger" : "caution"
                  }`}
                  style={{ width: `${nut.level}%` }}
                ></div>
              </div>
              <p className="nutrient-item__reason">{nut.reason}</p>
            </div>
          ))}
        </div>
      </div>
    );
  };

  // 카드 내용 정의
  const cards = [
    // 1. 종합 분석 (Overview) - 도넛 차트 + 게이지
    {
      id: "overview",
      content: (
        <div className="analysis-card analysis-card--overview">
          <h2 className="analysis-card__title">📊 종합 안전도 분석</h2>
          <div className="overview-container">
            <div className="overview-top">
              {renderDonutChart(
                analysis.overallScore || 0,
                analysis.overallSafety,
              )}
              <div className="overview-text">
                <div
                  className={`safety-badge safety-badge--${analysis.overallSafety}`}
                >
                  {analysis.overallSafety === "safe"
                    ? "안심 복용"
                    : analysis.overallSafety === "caution"
                      ? "주의 필요"
                      : "위험 감지"}
                </div>
                <p className="overview-reason">{analysis.scoreReason}</p>
              </div>
            </div>
            <div className="overview-divider"></div>
            {renderRiskGauge(analysis.sideEffectRisk)}
          </div>
        </div>
      ),
    },
    // 2. 상호작용 & 주의사항 (Interactions) - 가로 스크롤 리스트
    {
      id: "interactions",
      content: (
        <div className="analysis-card analysis-card--interactions">
          <h2 className="analysis-card__title">⚡ 상호작용 & 주의사항</h2>

          {analysis.interactionStats && (
            <div className="interaction-stats">
              <div className="stat-item danger">
                <span className="label">위험</span>
                <span className="value">
                  {analysis.interactionStats.danger}
                </span>
              </div>
              <div className="stat-item caution">
                <span className="label">주의</span>
                <span className="value">
                  {analysis.interactionStats.caution}
                </span>
              </div>
              <div className="stat-item safe">
                <span className="label">안전</span>
                <span className="value">{analysis.interactionStats.safe}</span>
              </div>
            </div>
          )}

          <div className="horizontal-scroll-wrapper">
            <div className="interaction-list horizontal">
              {/* 상호작용이 없고 wellnessGuide가 있는 경우 */}
              {(!analysis.keyInteractions ||
                analysis.keyInteractions.length === 0) &&
                analysis.wellnessGuide?.map((guide, idx) => (
                  <div key={`guide-${idx}`} className="wellness-card">
                    <div className="wellness-card__header">
                      <span className="wellness-card__icon">
                        {guide.icon === "daily" ? "🌞" : "🥗"}
                      </span>
                      <span className="wellness-card__title">
                        {guide.title}
                      </span>
                    </div>
                    <p className="wellness-card__content">{guide.content}</p>
                  </div>
                ))}

              {/* 기존 상호작용 리스트 */}
              {analysis.keyInteractions?.map((item, idx) => (
                <div
                  key={idx}
                  className={`interaction-card interaction-card--${item.type}`}
                >
                  <div className="interaction-card__header">
                    <span className="interaction-card__icon">{item.icon}</span>
                    <span className="interaction-card__type">
                      {item.type === "danger" ? "병용 금기" : "주의 요망"}
                    </span>
                  </div>
                  <div className="interaction-card__drugs">
                    {item.drugs?.join(" + ")}
                  </div>
                  <p className="interaction-card__desc">{item.description}</p>
                  {item.solution && (
                    <div className="interaction-card__solution">
                      <span className="icon">💡</span> {item.solution}
                    </div>
                  )}
                </div>
              ))}

              {(!analysis.keyInteractions ||
                analysis.keyInteractions.length === 0) &&
                (!analysis.wellnessGuide ||
                  analysis.wellnessGuide.length === 0) && (
                  <div className="empty-state">
                    <span>✨ 발견된 상호작용이 없습니다.</span>
                  </div>
                )}
            </div>
          </div>
        </div>
      ),
    },
    // 3. 생활 가이드 (Lifestyle) - 영양소 차트 + 복용 가이드
    {
      id: "guide",
      content: (
        <div className="analysis-card analysis-card--guide">
          <h2 className="analysis-card__title">💡 복용 가이드</h2>
          <div className="guide-content">
            {renderNutrientChart(analysis.nutrientDepletion)}

            {/* 복용 주의사항 리스트 */}
            {analysis.actionGuide?.length > 0 && (
              <div className="action-guide-list">
                <h3 className="section-title">📌 복용 시 주의사항</h3>
                {analysis.actionGuide.map((guide, idx) => (
                  <div
                    key={idx}
                    className={`guide-item guide-item--${guide.type}`}
                  >
                    <span className="guide-item__icon">{guide.icon}</span>
                    <span className="guide-item__text">{guide.action}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ),
    },
    // 4. 맞춤 솔루션 (Solutions) - 대안 + 요약
    {
      id: "solutions",
      content: (
        <div className="analysis-card analysis-card--solutions">
          <h2 className="analysis-card__title">✨ 맞춤 솔루션 & 요약</h2>

          <div className="solutions-container">
            <h3 className="section-title">🔄 추천 대안/영양제</h3>
            <div className="horizontal-scroll-wrapper">
              <div className="alternative-list horizontal">
                {analysis.alternatives?.map((alt, idx) => (
                  <div key={idx} className="alternative-card">
                    <div className="alternative-card__header">
                      <div className="header-top">
                        <span className="type-badge">
                          {(alt.recommendationType || alt.type) === "supplement"
                            ? "💊 영양제"
                            : "🥗 식품"}
                        </span>
                        {alt.dailyDose && (
                          <span className="dose-badge">{alt.dailyDose}</span>
                        )}
                      </div>
                      <h3 className="name">
                        {alt.alternative || alt.name || alt.currentItem}
                      </h3>
                      {alt.chemName && (
                        <span className="chem-name">{alt.chemName}</span>
                      )}
                    </div>
                    <p className="alternative-card__reason">{alt.reason}</p>
                    {alt.tags && alt.tags.length > 0 && (
                      <div className="alternative-card__tags">
                        {alt.tags.map((tag, tIdx) => (
                          <span key={tIdx} className="tag">
                            #{tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
                {(!analysis.alternatives ||
                  analysis.alternatives.length === 0) && (
                  <div className="empty-state">
                    <span>추천할 대안이 없습니다.</span>
                  </div>
                )}
              </div>
            </div>

            <div className="final-summary">
              <span className="quote-icon">❝</span>
              <p className="text">{analysis.actionSummary}</p>
              <span className="quote-icon right">❞</span>
            </div>
          </div>
        </div>
      ),
    },
  ];

  return (
    <div className="medicine-analysis__stack" ref={stackRef}>
      {cards.map((card, i) => {
        const targetScale = 1 - (totalCards - i) * 0.05;
        const range = [i * (1 / totalCards), 1];
        return (
          <StackingCard
            key={card.id}
            index={i}
            totalCards={totalCards}
            progress={scrollYProgress}
            range={range}
            targetScale={targetScale}
          >
            {card.content}
          </StackingCard>
        );
      })}

      {/* 데이터 출처 섹션은 여기서 제거하고 메인 컴포넌트로 이동함 */}
    </div>
  );
};

const MedicineAnalysis = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [analysisResult, setAnalysisResult] = useState({
    analysis: {},
    dataSources: [],
  });
  const [medicines, setMedicines] = useState([]);

  // 스트리밍 관련 상태
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingStages, setStreamingStages] = useState([]);
  const [streamProgress, setStreamProgress] = useState(0);
  const [streamError, setStreamError] = useState(null);
  const abortRef = useRef(null);

  // containerRef는 전체 스크롤 영역을 감쌉니다.
  const containerRef = useRef(null);

  // 🆕 현재 활성 카드 인덱스 (Result2와 동일한 도트 네비게이션용)
  const [activeCardIndex, setActiveCardIndex] = useState(-1);

  useEffect(() => {
    // 🆕 URL 파라미터에서 mock 모드 확인
    const queryParams = new URLSearchParams(location.search);
    const isMockMode = queryParams.get("mock") === "true";

    if (isMockMode) {
      console.log("[MedicineAnalysis] 🛠 Mock 테스트 모드 활성화");
      setMedicines(MOCK_MEDICINE_ANALYSIS_DATA.medicines);
      setAnalysisResult({
        analysis: MOCK_MEDICINE_ANALYSIS_DATA.analysis,
        dataSources: MOCK_MEDICINE_ANALYSIS_DATA.dataSources,
      });
      setIsStreaming(false);
      return;
    }

    const startAnalysis = async () => {
      // 1. 이미 분석 결과가 있는 경우 (History 등에서 진입)
      if (location.state?.analysisResult) {
        setAnalysisResult(location.state.analysisResult);
        setMedicines(location.state.medicines || []);
        return;
      }

      // 2. 분석 결과가 없는 경우 스트리밍 분석 시작
      const savedMedicines = location.state?.medicines;
      if (savedMedicines) {
        setMedicines(savedMedicines);
        await startStreamingAnalysis();
      } else {
        // 둘 다 없으면 돌아가기
        navigate(-1);
      }
    };

    startAnalysis();

    return () => {
      if (abortRef.current) abortRef.current();
    };
  }, [location.state, location.search, navigate]);

  // 스트리밍 분석 시작 함수
  const startStreamingAnalysis = async () => {
    setIsStreaming(true);
    setStreamError(null);
    setStreamingStages([]);

    const { abort } = analyzeAllMedicinesStream({
      onStart: (data) => {
        setStreamingStages(
          data.stages.map((name, idx) => ({
            stage: idx + 1,
            name,
            status: idx === 0 ? "loading" : "waiting",
            message:
              idx === 0 ? data.message || "분석을 준비하고 있어요..." : "",
          })),
        );
        // 초기화
        setAnalysisResult({
          analysis: {},
          dataSources: [],
        });
      },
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
        const totalStages = 5;
        const progressPerStage = 100 / totalStages;
        const baseProgress = (data.stage - 1) * progressPerStage;
        const stageProgress =
          data.status === "complete"
            ? progressPerStage
            : progressPerStage * 0.5;
        setStreamProgress(Math.min(baseProgress + stageProgress, 100));
      },
      onPartial: (data) => {
        console.log("[MedicineAnalysis] onPartial 수신:", data.type, data.data);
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

              // 🆕 부작용 위험도 매핑 (없으면 점수 기반 자동 계산)
              if (data.data.sideEffectRisk) {
                analysis.sideEffectRisk = data.data.sideEffectRisk;
              } else if (analysis.overallScore) {
                const score = analysis.overallScore;
                const safety = analysis.overallSafety;
                analysis.sideEffectRisk = {
                  level: Math.max(10, 100 - score),
                  label:
                    safety === "safe"
                      ? "안전"
                      : safety === "danger"
                        ? "위험"
                        : "주의",
                  description:
                    safety === "safe"
                      ? "특별히 우려되는 부작용이 없습니다."
                      : safety === "danger"
                        ? "심각한 부작용 위험이 감지되었습니다."
                        : "일부 부작용 가능성에 주의하세요.",
                };
              }
              break;
            case "interactions":
              analysis.keyInteractions =
                data.data.keyInteractions || analysis.keyInteractions;
              analysis.dangerousCombinations =
                data.data.dangerousCombinations ||
                analysis.dangerousCombinations;
              analysis.cautionCombinations =
                data.data.cautionCombinations || analysis.cautionCombinations;
              // 🆕 Wellness Guide 추가
              analysis.wellnessGuide =
                data.data.wellnessGuide || analysis.wellnessGuide;
              break;
            case "guide":
              analysis.actionGuide =
                data.data.actionGuide || analysis.actionGuide;
              break;
            case "alternatives":
              analysis.alternatives =
                data.data.alternatives || analysis.alternatives;
              break;
            case "summary":
              analysis.actionSummary =
                data.data.actionSummary || analysis.actionSummary;
              analysis.summary = data.data.summary || analysis.summary;
              break;
            case "sources":
              updated.dataSources = data.data.sources || updated.dataSources;
              break;
          }

          updated.analysis = analysis;
          return updated;
        });
      },
      onResult: (data) => {
        if (data.success && data.data) {
          const finalData = data.data;

          // 🆕 최종 결과에도 부작용 위험도(sideEffectRisk) 누락 시 안전장치
          if (
            finalData.analysis &&
            !finalData.analysis.sideEffectRisk &&
            finalData.analysis.overallScore
          ) {
            const score = finalData.analysis.overallScore;
            const safety = finalData.analysis.overallSafety;
            finalData.analysis.sideEffectRisk = {
              level: Math.max(10, 100 - score),
              label:
                safety === "safe"
                  ? "안전"
                  : safety === "danger"
                    ? "위험"
                    : "주의",
              description:
                safety === "safe"
                  ? "특별히 우려되는 부작용이 없습니다."
                  : safety === "danger"
                    ? "심각한 부작용 위험이 감지되었습니다."
                    : "일부 부작용 가능성에 주의하세요.",
            };
          }

          setAnalysisResult(finalData);

          // 활동 로그 기록 (약물 상호작용 분석 +20일)
          try {
            logActivity("medicine_analysis", null, "약물 상호작용 분석");
          } catch (e) {
            console.log("[MedicineAnalysis] 활동 로그 기록 실패:", e);
          }
        }
      },
      onError: (error) => {
        console.error("[MedicineAnalysis] 스트리밍 에러:", error);
        setStreamError(error.message);
        setIsStreaming(false);
      },
      onComplete: () => {
        setIsStreaming(false);
      },
    });

    abortRef.current = abort;
  };

  // 🆕 공유하기 핸들러 (Result2 스타일)
  const handleShare = async () => {
    // ID가 있으면 ID 기반 공유, 없으면 현재 URL 공유
    const shareUrl = window.location.href;

    if (navigator.share) {
      try {
        await navigator.share({
          title: "[먹어도돼지] 약물 상호작용 분석",
          text: `내 약물 (${medicines.length}개) 상호작용 분석 결과입니다.`,
          url: shareUrl,
        });
      } catch (err) {
        console.log("Error sharing:", err);
      }
    } else {
      navigator.clipboard.writeText(shareUrl);
      alert("링크가 복사되었습니다!");
    }
  };

  const { analysis, dataSources } = analysisResult;

  // 🆕 스크롤 이벤트 핸들러 (Sticky Card Stack용 - Result2와 동일)
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleScroll = () => {
      const scrollTop = container.scrollTop;
      const viewportHeight = container.clientHeight;

      // 인트로 섹션 체크
      if (scrollTop < viewportHeight * 0.5) {
        setActiveCardIndex(-1);
        return;
      }

      // 카드 섹션 인덱스 계산
      const relativeScroll = scrollTop - viewportHeight;
      const currentIndex = Math.floor(
        (relativeScroll + viewportHeight * 0.5) / viewportHeight,
      );

      setActiveCardIndex(Math.max(0, Math.min(currentIndex, 4)));
    };

    container.addEventListener("scroll", handleScroll);
    handleScroll(); // 초기 상태 설정
    return () => container.removeEventListener("scroll", handleScroll);
  }, [analysisResult]);

  return (
    <div className="medicine-analysis">
      {/* 헤더 */}
      <header className="medicine-analysis__header">
        <button
          className="medicine-analysis__back-btn"
          onClick={() => navigate(-1)}
        >
          <span className="material-symbols-rounded">arrow_back</span>
        </button>
        <button
          className="medicine-analysis__share-btn"
          onClick={handleShare}
          style={{
            width: "44px",
            height: "44px",
            borderRadius: "50%",
            background: "#000",
            border: "none",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
            color: "white",
          }}
        >
          <span className="material-symbols-rounded">share</span>
        </button>
      </header>

      {/* 
        메인 컨텐츠 영역 (Result2의 result2__content와 동일한 역할) 
        여기가 scroll container가 됩니다.
      */}
      <div className="medicine-analysis__content" ref={containerRef}>
        {/* 인트로 섹션 */}
        <div className="medicine-intro">
          <div className="medicine-intro__wordcloud-wrapper">
            <div className="wordcloud wordcloud--animated">
              {medicines.map((med, idx) => (
                <span
                  key={idx}
                  className={`wordcloud__tag wordcloud__tag--${
                    ["md", "lg", "xl"][idx % 3]
                  }`}
                >
                  {typeof med === "string"
                    ? med
                    : med.item_name || med.itemName || "약물"}
                </span>
              ))}
            </div>
          </div>

          <p className="medicine-intro__text">
            <span className="highlight">모두모두 모아서</span>
            <br />
            분석한것을 볼까요?
          </p>

          <div className="medicine-intro__line"></div>

          <div className="medicine-intro__scroll-down">
            <span>Scroll Down</span>
            <span className="material-symbols-rounded">
              keyboard_double_arrow_down
            </span>
          </div>
        </div>

        {/* 카드 스택 섹션 */}
        <StackingCardsSection
          analysis={analysis}
          dataSources={dataSources}
          containerRef={containerRef}
          isStreaming={isStreaming}
        />

        {/* 🆕 데이터 출처 (스택 외부 일반 스크롤 섹션) */}
        {!isStreaming && (
          <div className="medicine-analysis__scroll-section">
            <motion.div
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5 }}
            >
              <div className="data-sources">
                <h3 className="data-sources__title">📊 데이터 출처</h3>
                {dataSources?.length > 0 ? (
                  <ul className="data-sources__list">
                    {dataSources.map((source, idx) => (
                      <li key={idx} className="data-sources__item">
                        <span className="data-sources__icon">📁</span>
                        <span className="data-sources__text">{source}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="data-sources__fallback">AI 분석 기반</p>
                )}
                <div className="disclaimer">
                  <p>
                    ※ 본 분석은 AI 및 공공데이터를 기반으로 하며, 의학적 진단을
                    대체할 수 없습니다. 정확한 정보는 의사 또는 약사와
                    상담하세요.
                  </p>
                </div>
              </div>
            </motion.div>
          </div>
        )}

        {/* 하단 여백 */}
        <div style={{ height: "100px" }} />
      </div>

      {/* 🆕 인디케이터 (Result2와 동일 - content 외부에 위치, fixed position) */}
      <div
        className="medicine-analysis__indicator"
        style={{
          opacity: activeCardIndex >= 0 ? 1 : 0,
          transition: "opacity 0.3s",
        }}
      >
        {Array.from({ length: 5 }).map((_, idx) => (
          <span
            key={idx}
            className={`dot ${activeCardIndex === idx ? "active" : ""}`}
          />
        ))}
      </div>

      {/* 스트리밍 전용 팝업 (하단 플로팅 바) */}
      <StreamingPopup
        isOpen={isStreaming}
        title="약물 상호작용 분석 중"
        stages={streamingStages}
        progress={streamProgress}
        onComplete={() => setIsStreaming(false)}
      />

      {/* 하단 버튼 삭제됨 - Result2와 동일하게 footer 없음 */}
    </div>
  );
};

export default MedicineAnalysis;
