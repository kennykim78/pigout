import { useState, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { motion, useScroll, useTransform } from "framer-motion";
import "./MedicineAnalysis.scss";

// 🆕 Framer Stacking Card 래퍼 컴포넌트 (순차적 등장 애니메이션 적용)
const StackingCard = ({
  index,
  totalCards = 5,
  children,
  progress,
  range,
  targetScale,
}) => {
  const scale = useTransform(progress, range, [1, targetScale]);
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

const MedicineAnalysis = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [analysisResult, setAnalysisResult] = useState(null);
  const [medicines, setMedicines] = useState([]);
  const [activeCardIndex, setActiveCardIndex] = useState(-1);
  const containerRef = useRef(null);
  const stackRef = useRef(null);

  const { scrollYProgress } = useScroll({
    target: stackRef,
    container: containerRef,
    offset: ["start start", "end end"],
  });

  useEffect(() => {
    if (location.state?.analysisResult) {
      setAnalysisResult(location.state.analysisResult);
      setMedicines(location.state.medicines || []);
    } else {
      navigate(-1);
    }
  }, [location.state, navigate]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleScroll = () => {
      const scrollTop = container.scrollTop;
      const viewportHeight = container.clientHeight;

      if (scrollTop < viewportHeight * 0.5) {
        setActiveCardIndex(-1);
        return;
      }

      const relativeScroll = scrollTop - viewportHeight;
      const currentIndex = Math.floor(
        (relativeScroll + viewportHeight * 0.5) / viewportHeight
      );

      setActiveCardIndex(Math.max(0, Math.min(currentIndex, 4)));
    };

    container.addEventListener("scroll", handleScroll);
    handleScroll();
    return () => container.removeEventListener("scroll", handleScroll);
  }, [analysisResult]);

  if (!analysisResult) {
    return (
      <div className="medicine-analysis">
        <div className="medicine-analysis__loading">
          <p>분석 결과를 불러오는 중...</p>
        </div>
      </div>
    );
  }

  const { analysis, dataSources } = analysisResult;
  const totalCards = 5;

  // 안전도에 따른 색상 및 텍스트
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

  const getSafetyText = (safety) => {
    switch (safety) {
      case "safe":
        return "안전";
      case "caution":
        return "주의 필요";
      case "danger":
        return "위험";
      default:
        return "분석 중";
    }
  };

  const getSafetyEmoji = (safety) => {
    switch (safety) {
      case "safe":
        return "✅";
      case "caution":
        return "⚠️";
      case "danger":
        return "🚨";
      default:
        return "💊";
    }
  };

  // 카드 정의 (새로운 구조)
  const cards = [
    // ① 복용 요약 (태그형 - 인트로에 통합)
    // ② 종합 안전도 스코어
    {
      id: "safety",
      content: (
        <div
          className="analysis-card analysis-card--safety"
          style={{ background: getSafetyGradient(analysis.overallSafety) }}
        >
          <h2 className="analysis-card__title">🎯 종합 안전도</h2>
          <div className="safety-score">
            <div className="safety-score__circle">
              <span className="safety-score__number">
                {analysis.overallScore || 75}
              </span>
              <span className="safety-score__unit">/ 100</span>
            </div>
            <div
              className="safety-score__badge"
              style={{
                background: getSafetyColor(analysis.overallSafety),
                color: "#fff",
              }}
            >
              {getSafetyEmoji(analysis.overallSafety)}{" "}
              {getSafetyText(analysis.overallSafety)}
            </div>
          </div>
          <p className="safety-score__reason">
            {analysis.scoreReason || analysis.summary}
          </p>
        </div>
      ),
    },
    // ③ 핵심 상호작용 포인트
    {
      id: "interactions",
      content: (
        <div className="analysis-card analysis-card--interactions">
          <h2 className="analysis-card__title">⚡ 핵심 상호작용</h2>
          {analysis.keyInteractions?.length > 0 ? (
            <div className="interaction-list">
              {analysis.keyInteractions.map((item, idx) => (
                <div
                  key={idx}
                  className={`interaction-item interaction-item--${item.type}`}
                >
                  <span className="interaction-item__icon">
                    {item.icon || "⚠️"}
                  </span>
                  <div className="interaction-item__content">
                    <div className="interaction-item__drugs">
                      {item.drugs?.join(" + ") || "약물 조합"}
                    </div>
                    <p className="interaction-item__desc">{item.description}</p>
                  </div>
                </div>
              ))}
            </div>
          ) : analysis.dangerousCombinations?.length > 0 ||
            analysis.cautionCombinations?.length > 0 ? (
            // 기존 데이터 형식 지원
            <div className="interaction-list">
              {analysis.dangerousCombinations?.map((combo, idx) => (
                <div
                  key={`danger-${idx}`}
                  className="interaction-item interaction-item--danger"
                >
                  <span className="interaction-item__icon">❗</span>
                  <div className="interaction-item__content">
                    <div className="interaction-item__drugs">
                      {combo.drug1} + {combo.drug2}
                    </div>
                    <p className="interaction-item__desc">
                      {combo.interaction}
                    </p>
                  </div>
                </div>
              ))}
              {analysis.cautionCombinations?.map((combo, idx) => (
                <div
                  key={`caution-${idx}`}
                  className="interaction-item interaction-item--caution"
                >
                  <span className="interaction-item__icon">⚠️</span>
                  <div className="interaction-item__content">
                    <div className="interaction-item__drugs">
                      {combo.drug1} + {combo.drug2}
                    </div>
                    <p className="interaction-item__desc">
                      {combo.interaction}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-state">
              <span className="empty-state__icon">✅</span>
              <p className="empty-state__text">
                특별한 상호작용이 발견되지 않았습니다
              </p>
            </div>
          )}
        </div>
      ),
    },
    // ④ 복용 조정 가이드
    {
      id: "guide",
      content: (
        <div className="analysis-card analysis-card--guide">
          <h2 className="analysis-card__title">📌 복용 조정 가이드</h2>
          {analysis.actionGuide?.length > 0 ? (
            <div className="guide-list">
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
          ) : analysis.recommendations?.length > 0 ? (
            // 기존 데이터 형식 지원
            <ul className="guide-list guide-list--legacy">
              {analysis.recommendations.map((rec, idx) => (
                <li key={idx} className="guide-list__item">
                  <span className="guide-list__icon">✓</span>
                  <span className="guide-list__text">{rec}</span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="empty-state">
              <span className="empty-state__icon">👍</span>
              <p className="empty-state__text">특별한 조정이 필요 없습니다</p>
            </div>
          )}
        </div>
      ),
    },
    // ⑤ 대안 & 보완 옵션
    {
      id: "alternatives",
      content: (
        <div className="analysis-card analysis-card--alternatives">
          <h2 className="analysis-card__title">🔄 대안 & 보완 옵션</h2>
          {analysis.alternatives?.length > 0 ? (
            <div className="alternatives-list">
              {analysis.alternatives.map((alt, idx) => (
                <div
                  key={idx}
                  className={`alternative-item alternative-item--${alt.alternativeType}`}
                >
                  <span className="alternative-item__icon">{alt.icon}</span>
                  <div className="alternative-item__content">
                    <div className="alternative-item__swap">
                      <span className="alternative-item__current">
                        {alt.currentItem}
                      </span>
                      <span className="alternative-item__arrow">→</span>
                      <span className="alternative-item__new">
                        {alt.alternative}
                      </span>
                    </div>
                    <p className="alternative-item__reason">{alt.reason}</p>
                  </div>
                </div>
              ))}
            </div>
          ) : analysis.synergisticEffects?.length > 0 ? (
            // 기존 시너지 효과 데이터 표시
            <div className="alternatives-list">
              {analysis.synergisticEffects.map((effect, idx) => (
                <div
                  key={idx}
                  className="alternative-item alternative-item--synergy"
                >
                  <span className="alternative-item__icon">✨</span>
                  <div className="alternative-item__content">
                    <div className="alternative-item__drugs">
                      {effect.drugs?.join(" + ")}
                    </div>
                    <p className="alternative-item__reason">
                      💚 {effect.benefit}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-state">
              <span className="empty-state__icon">💊</span>
              <p className="empty-state__text">
                현재 복용 중인 조합이 적절합니다
              </p>
            </div>
          )}
        </div>
      ),
    },
    // ⑥ 한 줄 행동 요약
    {
      id: "summary",
      content: (
        <div className="analysis-card analysis-card--summary">
          <h2 className="analysis-card__title">💡 한 줄 요약</h2>
          <div className="action-summary">
            <p className="action-summary__text">
              {analysis.actionSummary || analysis.summary}
            </p>
          </div>
        </div>
      ),
    },
  ];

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
          onClick={() => {
            if (navigator.share) {
              navigator
                .share({
                  title: `[먹어도돼지] 약물 상호작용 분석`,
                  text: `내 약물 (${medicines.length}개) 상호작용 분석 결과입니다.`,
                  url: `${window.location.origin}/share/medicine/shared-id`,
                })
                .catch(console.error);
            } else {
              navigator.clipboard.writeText(
                `${window.location.origin}/share/medicine/shared-id`
              );
              alert("링크가 복사되었습니다!");
            }
          }}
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

      {/* 메인 컨텐츠 - 스크롤 영역 */}
      <div className="medicine-analysis__content" ref={containerRef}>
        {/* 인트로 섹션 - ① 복용 요약 (태그형) */}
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

        {/* 인디케이터 */}
        <div
          className="medicine-analysis__indicator"
          style={{
            opacity: activeCardIndex >= 0 ? 1 : 0,
            transition: "opacity 0.3s",
          }}
        >
          {Array.from({ length: totalCards }).map((_, idx) => (
            <span
              key={idx}
              className={`dot ${activeCardIndex === idx ? "active" : ""}`}
            />
          ))}
        </div>

        {/* 카드 스택 */}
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
        </div>

        {/* 스크롤 섹션 - 데이터 출처 */}
        <motion.div
          className="medicine-analysis__scroll-section"
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.8 }}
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
                대체할 수 없습니다. 정확한 정보는 의사 또는 약사와 상담하세요.
              </p>
            </div>
          </div>
        </motion.div>

        {/* 하단 스크롤 공간 */}
        <div className="medicine-analysis__scroll-space" />
      </div>

      {/* 하단 버튼 */}
      <div className="medicine-analysis__footer">
        <button
          className="medicine-analysis__footer-btn"
          onClick={() => navigate(-1)}
        >
          돌아가기
        </button>
      </div>
    </div>
  );
};

export default MedicineAnalysis;
