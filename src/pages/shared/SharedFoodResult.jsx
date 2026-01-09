import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { motion, useScroll, useTransform } from "framer-motion";
import { useRef } from "react";
import { getFoodAnalysis } from "../../services/api";
import "./SharedFoodResult.scss";

// 🆕 Result2와 동일한 컴포넌트들을 import하기 위해 필요 시 별도 분리 필요
// 여기서는 간소화된 버전으로 핵심 정보만 표시

const SharedFoodResult = () => {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const containerRef = useRef(null);

  useEffect(() => {
    if (id) {
      loadData(id);
    }
  }, [id]);

  const loadData = async (analysisId) => {
    try {
      setLoading(true);
      const result = await getFoodAnalysis(analysisId);
      console.log("[SharedFoodResult] 로드된 데이터:", result);
      setData(result);
    } catch (err) {
      console.error("[SharedFoodResult] 데이터 로드 실패:", err);
      setError("분석 결과를 찾을 수 없습니다.");
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="shared-food-result shared-food-result--loading">
        <div className="loading-spinner">
          <div className="spinner"></div>
          <p>분석 결과를 불러오는 중...</p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="shared-food-result shared-food-result--error">
        <div className="error-content">
          <span className="error-icon">😢</span>
          <h2>결과를 찾을 수 없어요</h2>
          <p>{error || "요청한 분석 결과가 존재하지 않습니다."}</p>
        </div>
      </div>
    );
  }

  const { foodName, score, detailedAnalysis, imageUrl } = data;
  const analysis = detailedAnalysis || data;

  // 영양소 데이터 추출
  const nutrition = analysis?.nutrition || {};
  const riskFactors = analysis?.riskFactors || {};
  const pros = analysis?.pros || analysis?.goodPoints || [];
  const cons = analysis?.cons || analysis?.badPoints || [];
  const interactions = analysis?.medicalAnalysis?.drug_food_interactions || [];
  const summary = analysis?.summary || analysis?.expertAdvice || "";

  return (
    <div className="shared-food-result" ref={containerRef}>
      {/* 인트로 섹션 */}
      <div className="shared-intro">
        <div className="shared-intro__badge">
          <span className="shared-intro__badge-icon">🐷</span>
          <span className="shared-intro__badge-text">먹어도돼지 분석결과</span>
        </div>
        <div className="shared-intro__image-wrapper">
          {imageUrl ? (
            <img
              src={imageUrl}
              alt={foodName}
              className="shared-intro__image"
            />
          ) : (
            <span className="shared-intro__emoji">🍽️</span>
          )}
        </div>
        <h1 className="shared-intro__title">{foodName}</h1>
        {score && (
          <div className="shared-intro__score">
            <span className="score-value">{score}</span>
            <span className="score-label">점</span>
          </div>
        )}
      </div>

      {/* 장단점 섹션 */}
      {(pros.length > 0 || cons.length > 0) && (
        <div className="shared-card">
          <h2 className="shared-card__title">👍 장점 & 👎 단점</h2>
          <div className="shared-pros-cons">
            {pros.length > 0 && (
              <div className="pros-list">
                {pros.slice(0, 4).map((item, idx) => (
                  <span key={idx} className="tag tag--good">
                    👍 {item}
                  </span>
                ))}
              </div>
            )}
            {cons.length > 0 && (
              <div className="cons-list">
                {cons.slice(0, 4).map((item, idx) => (
                  <span key={idx} className="tag tag--bad">
                    👎 {item}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 영양 정보 섹션 */}
      {Object.keys(nutrition).length > 0 && (
        <div className="shared-card">
          <h2 className="shared-card__title">🍽️ 영양 성분 정보</h2>
          <div className="shared-nutrition">
            {nutrition.calories && (
              <div className="nutrition-item">
                <span className="nutrition-icon">🔥</span>
                <span className="nutrition-label">칼로리</span>
                <span className="nutrition-value">
                  {nutrition.calories} kcal
                </span>
              </div>
            )}
            {nutrition.protein && (
              <div className="nutrition-item">
                <span className="nutrition-icon">💪</span>
                <span className="nutrition-label">단백질</span>
                <span className="nutrition-value">{nutrition.protein}g</span>
              </div>
            )}
            {nutrition.carbs && (
              <div className="nutrition-item">
                <span className="nutrition-icon">🍚</span>
                <span className="nutrition-label">탄수화물</span>
                <span className="nutrition-value">{nutrition.carbs}g</span>
              </div>
            )}
            {nutrition.fat && (
              <div className="nutrition-item">
                <span className="nutrition-icon">🧈</span>
                <span className="nutrition-label">지방</span>
                <span className="nutrition-value">{nutrition.fat}g</span>
              </div>
            )}
            {nutrition.sodium && (
              <div className="nutrition-item">
                <span className="nutrition-icon">🧂</span>
                <span className="nutrition-label">나트륨</span>
                <span className="nutrition-value">{nutrition.sodium}mg</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 약물 상호작용 섹션 */}
      {interactions.length > 0 && (
        <div className="shared-card">
          <h2 className="shared-card__title">💊 약물 상호작용</h2>
          <div className="shared-interactions">
            {interactions.slice(0, 3).map((item, idx) => (
              <div
                key={idx}
                className={`interaction-item interaction-item--${item.risk_level}`}
              >
                <div className="interaction-header">
                  <span className="interaction-icon">
                    {item.risk_level === "danger"
                      ? "🚨"
                      : item.risk_level === "caution"
                      ? "⚠️"
                      : "✅"}
                  </span>
                  <span className="interaction-name">{item.medicine_name}</span>
                </div>
                <p className="interaction-desc">
                  {item.interaction_description || item.recommendation}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 요약 섹션 */}
      {summary && (
        <div className="shared-card shared-card--summary">
          <h2 className="shared-card__title">📝 AI 종합 분석</h2>
          <p className="shared-summary">{summary}</p>
        </div>
      )}

      {/* 면책 조항 */}
      <div className="shared-disclaimer">
        <p>
          ※ 본 결과는 식품의약품안전처 의약품 정보, 건강보험심사평가원 DUR 정보
          및 농촌진흥청 영양 성분 DB 등 국가 공공데이터 기반으로 PigAI가
          정밀하게 분석한 통합 리포트입니다. 다만, AI의 분석은 의학적 소견이나
          전문적인 진단을 대체할 수 없으므로 반드시 전문의나 약사 등 의료
          전문가의 조언을 받으시기 바랍니다.
        </p>
      </div>
    </div>
  );
};

export default SharedFoodResult;
