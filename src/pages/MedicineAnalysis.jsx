import { useState, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { motion, useScroll, useTransform } from "framer-motion";
import "./MedicineAnalysis.scss";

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
const StackingCardsSection = ({ analysis, dataSources, containerRef }) => {
  const stackRef = useRef(null);
  // 카드 구성: 안전도, 상호작용, 가이드, 대안, 요약 (총 5개)
  const totalCards = 5;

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

  // 카드 내용 정의
  const cards = [
    // 1. 종합 안전도 스코어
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
    // 2. 핵심 상호작용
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
    // 3. 복용 가이드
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
          ) : (
            <p className="empty-text">특별한 복용 주의사항이 없습니다.</p>
          )}
        </div>
      ),
    },
    // 4. 대안 & 보완 옵션
    {
      id: "alternatives",
      content: (
        <div className="analysis-card analysis-card--alternatives">
          <h2 className="analysis-card__title">🔄 추천 대안</h2>
          {analysis.alternatives?.length > 0 ? (
            <div className="alternative-list">
              {analysis.alternatives.map((alt, idx) => (
                <div key={idx} className="alternative-item">
                  <div className="alternative-item__header">
                    <span className="alternative-item__name">{alt.name}</span>
                    <span className="alternative-item__type">
                      {alt.type === "supplement"
                        ? "영양제"
                        : alt.type === "food"
                        ? "음식"
                        : "생활"}
                    </span>
                  </div>
                  <p className="alternative-item__desc">{alt.reason}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="empty-text">추천 대안이 없습니다.</p>
          )}
        </div>
      ),
    },
    // 5. 한 줄 요약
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

      {/* 데이터 출처 (마지막 스크롤 섹션) */}
      <div className="medicine-analysis__scroll-section">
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
              ※ 본 분석은 AI 및 공공데이터를 기반으로 하며, 의학적 진단을 대체할
              수 없습니다. 정확한 정보는 의사 또는 약사와 상담하세요.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

const MedicineAnalysis = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [analysisResult, setAnalysisResult] = useState(null);
  const [medicines, setMedicines] = useState([]);

  // containerRef는 전체 스크롤 영역을 감쌉니다.
  const containerRef = useRef(null);

  useEffect(() => {
    if (location.state?.analysisResult) {
      setAnalysisResult(location.state.analysisResult);
      setMedicines(location.state.medicines || []);
    } else {
      navigate(-1);
    }
  }, [location.state, navigate]);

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
                  url: window.location.href,
                })
                .catch(console.error);
            } else {
              navigator.clipboard.writeText(window.location.href);
              alert("링크가 복사되었습니다!");
            }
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
          medicines={medicines}
          containerRef={containerRef}
        />

        {/* 하단 여백 */}
        <div style={{ height: "100px" }} />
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
