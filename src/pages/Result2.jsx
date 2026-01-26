import "./Result2.scss";
import imgangry from "../assets/images/img_angry.png";
import imghappy from "../assets/images/img_happy.png";
import imgcook from "../assets/images/img_cook.png";
import { useLocation, useNavigate } from "react-router-dom";
import { useState, useEffect, useRef } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import { analyzeFoodByTextStream, getFoodAnalysis } from "../services/api";
import { getDeviceId, getUserProfile } from "../utils/deviceId";
import StreamingPopup from "../components/StreamingPopup";
import { ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { useAnalysisStore } from "../store/analysisStore";
import { useMedicineStore } from "../store/medicineStore";
import { useAuthStore } from "../store/authStore";
import AuthRecommendationModal from "../components/AuthRecommendationModal";

// 🆕 사용자 프로필 컨텍스트 생성 헬퍼
const formatUserContext = (userProfile, diseases) => {
  const parts = [];

  if (userProfile?.age) {
    const ageGroup =
      userProfile.age >= 65
        ? "어르신"
        : userProfile.age >= 50
          ? "중년"
          : userProfile.age >= 30
            ? "성인"
            : "청년";
    parts.push(`${userProfile.age}세 ${ageGroup}`);
  }

  if (userProfile?.gender) {
    parts.push(userProfile.gender === "male" ? "남성" : "여성");
  }

  return parts.join(" ");
};

// 🆕 1. 장단점 워드클라우드 컴포넌트 (Pulse + Float 애니메이션)
const TagCloudSection = ({
  pros = [],
  cons = [],
  userProfile = {},
  diseases = [],
}) => {
  // 🆕 최대 6개로 제한 (장점 3개 + 단점 3개)
  const limitedPros = (pros || []).slice(0, 3);
  const limitedCons = (cons || []).slice(0, 3);

  const allTags = [
    ...limitedPros.map((text, idx) => ({
      text,
      type: "good",
      id: `good-${idx}`,
    })),
    ...limitedCons.map((text, idx) => ({
      text,
      type: "bad",
      id: `bad-${idx}`,
    })),
  ];

  const sizes = ["sm", "md", "lg"]; // 🆕 크기 단순화 (6개에 맞게)

  const getSize = (idx, text) => {
    const seed = text.length + idx;
    return sizes[seed % sizes.length];
  };

  // 🆕 랜덤 애니메이션 딜레이/지속시간 생성
  const getAnimationStyle = (idx, text) => {
    // 텍스트 길이와 인덱스를 기반으로 의사 랜덤 생성 (일관성 유지)
    const seed = text.length * 7 + idx * 13;
    const delay = (seed % 50) / 10; // 0 ~ 5초 딜레이
    const duration = 3 + (seed % 30) / 10; // 3 ~ 6초 지속시간

    return {
      animationDelay: `${delay}s`,
      animationDuration: `${duration}s`,
    };
  };

  const shuffledTags = [...allTags].sort(
    (a, b) =>
      a.text.length + a.id.charCodeAt(0) - (b.text.length + b.id.charCodeAt(0)),
  );

  // 🆕 친근하고 위트있는 분석 코멘트
  // 🆕 하이브리드: AI 멘트 + 룰베이스 보완 (간결화)
  const getAnalysisComment = () => {
    // 1-2줄로 간결하게 축약
    const goodCount = (pros || []).length;
    const badCount = (cons || []).length;
    const diseaseText = diseases?.length > 0 ? diseases[0] : "";

    if (goodCount > badCount * 2) {
      return `장점이 ${goodCount}개나 되네요! ${
        diseaseText ? "환자분께도 " : ""
      }좋은 선택이 될 수 있어요.`;
    } else if (badCount > goodCount) {
      return `주의할 점이 더 많아요. ${
        diseaseText ? "특히 " : ""
      }섭취에 주의가 필요합니다.`;
    }
    return "장단점이 분명하네요. 적절히 조절해서 드세요.";
  };

  // 데이터가 없으면 로딩 플레이스홀더 표시
  if (allTags.length === 0) {
    return (
      <div className="result2-card result2-card--tagcloud result2-card--loading">
        <h2 className="result2-card__title">장단점 분석</h2>
        <div className="result2-card__loading">
          <div className="loading-dots">
            <span></span>
            <span></span>
            <span></span>
          </div>
          <p>AI가 음식의 장단점을 분석하고 있어요...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="result2-card result2-card--tagcloud">
      <h2 className="result2-card__title">장단점 분석</h2>
      <div className="wordcloud wordcloud--animated">
        {shuffledTags.map((tag, idx) => (
          <div
            key={tag.id}
            className={`wordcloud__tag wordcloud__tag--${
              tag.type
            } wordcloud__tag--${getSize(idx, tag.text)}`}
            style={getAnimationStyle(idx, tag.text)}
          >
            <span className="wordcloud__icon">
              {tag.type === "good" ? "👍" : "👎"}
            </span>
            <span className="wordcloud__text">{tag.text}</span>
          </div>
        ))}
      </div>
      <p className="result2-card__analysis">{getAnalysisComment()}</p>
    </div>
  );
};

// 🆕 2. 섭취 타이밍 가이드 컴포넌트
const TimingGuideSection = ({
  nutrition = {},
  riskFactors = {},
  interactions = [],
  medicines = [],
  userProfile = {},
  diseases = [],
  foodName = "",
}) => {
  const scrollRef = useRef(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const handleScroll = () => {
    if (!scrollRef.current) return;
    const { scrollLeft, clientWidth } = scrollRef.current;
    const index = Math.round(scrollLeft / clientWidth);
    setActiveIndex(index);
  };

  // 최적 섭취 시간대 계산
  const getOptimalTiming = () => {
    const timings = [];

    // 카페인 함유 음식
    if (riskFactors?.caffeine) {
      timings.push({
        time: "오전",
        icon: "☀️",
        reason: "카페인이 있어 오후 늦게 드시면 수면에 영향을 줄 수 있어요",
        recommended: true,
      });
      timings.push({
        time: "저녁",
        icon: "🌙",
        reason: "수면 방해 가능성",
        recommended: false,
      });
    }

    // 고탄수화물/고당류 음식 (당뇨 고려)
    if (
      diseases?.includes("당뇨") &&
      (nutrition?.carbs > 40 || nutrition?.sugar > 10)
    ) {
      timings.push({
        time: "식후",
        icon: "🍽️",
        reason: "공복 시 혈당 급상승 방지를 위해 다른 음식과 함께 드세요",
        recommended: true,
      });
      timings.push({
        time: "공복",
        icon: "🚫",
        reason: "혈당 급상승 위험",
        recommended: false,
      });
    }

    // 고지방 음식
    if (riskFactors?.highFat || nutrition?.fat > 20) {
      timings.push({
        time: "점심",
        icon: "🌤️",
        reason: "활동량이 많은 낮에 드시면 에너지로 소비되기 좋아요",
        recommended: true,
      });
      timings.push({
        time: "야식",
        icon: "🌙",
        reason: "소화에 부담, 체지방 축적 위험",
        recommended: false,
      });
    }

    // 고나트륨 음식 (고혈압 고려)
    if (
      diseases?.includes("고혈압") &&
      (riskFactors?.highSodium || nutrition?.sodium > 500)
    ) {
      timings.push({
        time: "점심",
        icon: "🌤️",
        reason: "낮 동안 수분 섭취로 나트륨 배출이 용이해요",
        recommended: true,
      });
    }

    // 기본 타이밍 (아무 특이사항 없을 때)
    if (timings.length === 0) {
      timings.push({
        time: "언제든",
        icon: "✅",
        reason: "특별한 제한 없이 언제 드셔도 괜찮아요",
        recommended: true,
      });
    }

    return timings;
  };

  // 약물 복용 시간과의 간격 가이드
  const getMedicineTimingGuide = () => {
    if (!interactions || interactions.length === 0) return null;

    const guides = [];
    const dangerDrugs = interactions.filter((d) => d.risk_level === "danger");
    const cautionDrugs = interactions.filter((d) => d.risk_level === "caution");

    if (dangerDrugs.length > 0) {
      guides.push({
        type: "danger",
        icon: "🚨",
        medicines: dangerDrugs.map((d) => d.medicine_name),
        guide: "이 약을 드시는 동안은 섭취를 피해주세요",
        interval: "섭취 금지",
      });
    }

    if (cautionDrugs.length > 0) {
      guides.push({
        type: "caution",
        icon: "⚠️",
        medicines: cautionDrugs.map((d) => d.medicine_name),
        guide: "약 복용 전후 2시간 이상 간격을 두세요",
        interval: "2시간+",
      });
    }

    return guides.length > 0 ? guides : null;
  };

  // 🆕 하이브리드 코멘트
  const getTimingComment = () => {
    const medicineGuides = getMedicineTimingGuide();
    if (medicineGuides && medicineGuides.some((g) => g.type === "danger")) {
      return "⚠️ 약물 상호작용 주의! 섭취 전 전문가와 상의하세요.";
    }

    const timings = getOptimalTiming();
    const notRecommended = timings.filter((t) => !t.recommended);
    const recommended = timings.filter((t) => t.recommended);

    if (notRecommended.length > 0) {
      const best = recommended[0]?.time || "다른 시간";
      return `${best} 섭취를 권장합니다.`;
    }

    return "특별한 시간 제한 없이 드셔도 됩니다.";
  };
  const timings = getOptimalTiming();
  const medicineGuides = getMedicineTimingGuide();

  // 데이터가 아예 없는 경우 (로딩 시)
  if (!riskFactors || Object.keys(riskFactors).length === 0) {
    return (
      <div className="result2-card result2-card--timing result2-card--loading">
        <h2 className="result2-card__title">🕐 섭취 타이밍 가이드</h2>
        <div className="result2-card__loading">
          <div className="loading-dots">
            <span></span>
            <span></span>
            <span></span>
          </div>
          <p>최적의 섭취 타이밍을 계산하고 있어요...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="result2-card result2-card--timing">
      <h2 className="result2-card__title">🕐 섭취 타이밍 가이드</h2>
      <div className="timing-section">
        <div className="timing-grid">
          {timings.map((timing, idx) => (
            <div
              key={idx}
              className={`timing-item ${
                timing.recommended ? "timing-item--good" : "timing-item--bad"
              }`}
            >
              <span className="timing-item__icon">{timing.icon}</span>
              <span className="timing-item__time">{timing.time}</span>
              <span
                className={`timing-item__badge ${
                  timing.recommended
                    ? "timing-item__badge--good"
                    : "timing-item__badge--bad"
                }`}
              >
                {timing.recommended ? "추천" : "비추천"}
              </span>
            </div>
          ))}
        </div>

        {medicineGuides && (
          <div className="timing-medicine">
            <h3 className="timing-medicine__title">💊 약 복용 시 주의</h3>
            <div
              className={`timing-medicine-container ${
                medicineGuides.length > 1 ? "timing-medicine--slider" : ""
              }`}
              ref={scrollRef}
              onScroll={handleScroll}
            >
              {medicineGuides.map((guide, idx) => (
                <div
                  key={idx}
                  className={`timing-medicine__item timing-medicine__item--${guide.type}`}
                >
                  <div className="timing-medicine__header">
                    <span className="timing-medicine__icon">{guide.icon}</span>
                    <span className="timing-medicine__interval">
                      {guide.interval}
                    </span>
                  </div>
                  <div className="timing-medicine__content">
                    <div
                      className={`timing-medicine__drugs ${
                        guide.medicines.length > 1
                          ? "timing-medicine__drugs--scroll"
                          : ""
                      }`}
                    >
                      {guide.medicines.map((med, mIdx) => (
                        <span key={mIdx} className="timing-medicine__drug-tag">
                          {med}
                        </span>
                      ))}
                    </div>
                    <p className="timing-medicine__guide">{guide.guide}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* 🆕 약물 가이드 슬라이더 페이징 */}
            {medicineGuides.length > 1 && (
              <div className="timing-medicine-pagination">
                {medicineGuides.map((_, idx) => (
                  <span
                    key={idx}
                    className={`pagination-dot ${
                      activeIndex === idx ? "active" : ""
                    }`}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

// 🆕 5. 맞춤 권장 섭취량 컴포넌트 (사용자 프로필 기반)
const PersonalizedPortionSection = ({
  nutrition = {},
  servingSize = {},
  userProfile = {},
  diseases = [],
  foodName = "",
  diseaseAnalysis = {}, // 🆕 질병별 상세 분석 정보
  personalAdvice = null, // 🆕 백엔드에서 계산된 개인화 권장량
}) => {
  const scrollRef = useRef(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const handleScroll = () => {
    if (!scrollRef.current) return;
    const { scrollLeft, clientWidth } = scrollRef.current;
    const index = Math.round(scrollLeft / clientWidth);
    setActiveIndex(index);
  };

  // 사용자 맞춤 권장량 계산
  const calculateRecommendedPortion = () => {
    // 🆕 백엔드에서 계산된 personalAdvice가 있으면 우선 사용
    if (personalAdvice && personalAdvice.recommendation) {
      return {
        amount: null, // 백엔드에서 문자열로 제공
        unit: null,
        multiplier: 1,
        reasons: personalAdvice.message ? [personalAdvice.message] : [],
        originalAmount: null,
        displayText: personalAdvice.recommendation, // "200ml", "0.8인분" 등
      };
    }

    // 백엔드 데이터가 없을 경우 프론트엔드에서 계산 (폴백)
    const baseAmount = servingSize?.amount || 100;
    const baseUnit = servingSize?.unit || "g";
    let multiplier = 1;
    let reasons = [];

    // 나이별 조정
    if (userProfile?.age >= 65) {
      multiplier *= 0.8;
      reasons.push("어르신 소화력 고려");
    } else if (userProfile?.age >= 50) {
      multiplier *= 0.9;
      reasons.push("대사량 감소 고려");
    }

    // 🆕 diseaseAnalysis 기반 조정 (food_rules DB에서 제공)
    if (diseaseAnalysis && Object.keys(diseaseAnalysis).length > 0) {
      for (const [disease, info] of Object.entries(diseaseAnalysis)) {
        if (info.risk === "warning") {
          multiplier *= 0.7;
          reasons.push(info.reason || `${disease} 주의`);
        } else if (info.risk === "caution") {
          multiplier *= 0.85;
          reasons.push(info.reason || `${disease} 고려`);
        }
      }
    } else {
      // 기존 로직 (diseaseAnalysis가 없을 경우)
      if (
        diseases?.includes("당뇨") &&
        (nutrition?.carbs > 30 || nutrition?.sugar > 10)
      ) {
        multiplier *= 0.7;
        reasons.push("혈당 관리");
      }

      if (diseases?.includes("고혈압") && nutrition?.sodium > 500) {
        multiplier *= 0.7;
        reasons.push("나트륨 제한");
      }

      if (diseases?.includes("고지혈증") && nutrition?.fat > 15) {
        multiplier *= 0.7;
        reasons.push("지방 제한");
      }

      if (diseases?.includes("신장질환") && nutrition?.potassium > 300) {
        multiplier *= 0.6;
        reasons.push("칼륨 제한");
      }
    }

    const recommendedAmount = Math.round(baseAmount * multiplier);

    return {
      amount: recommendedAmount,
      unit: baseUnit,
      multiplier,
      reasons,
      originalAmount: baseAmount,
      displayText: `${recommendedAmount}${baseUnit}`, // 🆕 표시용 텍스트
    };
  };

  // 주간 권장 빈도 계산
  const getRecommendedFrequency = () => {
    let frequency = "매일";
    let icon = "🟢";
    let note = "";

    // 위험 요소 체크
    const hasHighSodium = nutrition?.sodium > 800;
    const hasHighFat = nutrition?.fat > 20;
    const hasHighSugar = nutrition?.sugar > 15;
    const hasHighCalories = nutrition?.calories > 500;

    // 🆕 diseaseAnalysis 기반 빈도 조정
    let hasWarning = false;
    let hasCaution = false;
    if (diseaseAnalysis) {
      for (const info of Object.values(diseaseAnalysis)) {
        if (info.risk === "warning") hasWarning = true;
        if (info.risk === "caution") hasCaution = true;
      }
    }

    if (hasWarning) {
      frequency = "주 1-2회";
      icon = "🔴";
      note = "등록된 질병에 주의가 필요한 음식이에요";
    } else if (hasCaution || hasHighSodium || hasHighFat) {
      frequency = "주 2-3회";
      icon = "🟡";
      note = "자주 드시기보다 가끔 즐기세요";
    } else if (hasHighSugar || hasHighCalories) {
      frequency = "주 3-4회";
      icon = "🟡";
      note = "적당히 조절해서 드세요";
    } else {
      note = "균형 잡힌 식단의 일부로 드세요";
    }

    return { frequency, icon, note };
  };

  // 일일 권장 영양소 대비 비율 계산
  const getDailyValuePercent = () => {
    // 성인 기준 일일 권장량 (근사치)
    const dailyValues = {
      calories: 2000,
      protein: 50,
      carbs: 300,
      fat: 65,
      sodium: 2000,
      sugar: 50,
      fiber: 25,
    };

    const percentages = [];

    if (nutrition?.calories) {
      percentages.push({
        name: "열량",
        percent: Math.round((nutrition.calories / dailyValues.calories) * 100),
        icon: "🔥",
      });
    }
    if (nutrition?.protein) {
      percentages.push({
        name: "단백질",
        percent: Math.round((nutrition.protein / dailyValues.protein) * 100),
        icon: "💪",
      });
    }
    if (nutrition?.carbs) {
      percentages.push({
        name: "탄수화물",
        percent: Math.round((nutrition.carbs / dailyValues.carbs) * 100),
        icon: "🍚",
      });
    }
    if (nutrition?.sodium) {
      percentages.push({
        name: "나트륨",
        percent: Math.round((nutrition.sodium / dailyValues.sodium) * 100),
        icon: "🧂",
      });
    }

    return percentages;
  };

  // 🆕 diseaseAnalysis 기반 맞춤 코멘트
  const getPortionComment = () => {
    const portion = calculateRecommendedPortion();

    // 🆕 diseaseAnalysis에서 recommend 타입 찾기
    const recommendedReasons = [];
    if (diseaseAnalysis) {
      for (const [disease, info] of Object.entries(diseaseAnalysis)) {
        if (info.risk === "recommend") {
          recommendedReasons.push(`${disease}에 도움이 될 수 있어요`);
        }
      }
    }

    if (recommendedReasons.length > 0) {
      return recommendedReasons[0];
    }

    if (portion.multiplier < 0.7) {
      return `건강 상태를 고려해 ${Math.round(
        portion.multiplier * 100,
      )}% 정도로 줄여 드시는 게 좋습니다.`;
    }
    if (portion.reasons.length > 0) {
      return `${portion.reasons.join(", ")} 관리를 위해 권장량을 지켜주세요.`;
    }
    return `적당량 맛있게 즐기세요.`;
  };

  const portion = calculateRecommendedPortion();
  const freq = getRecommendedFrequency();
  const dailyValues = getDailyValuePercent();

  if (!nutrition || Object.keys(nutrition).length === 0) {
    return (
      <div className="result2-card result2-card--portion result2-card--loading">
        <h2 className="result2-card__title">📏 맞춤 권장 섭취량</h2>
        <div className="result2-card__loading">
          <div className="loading-dots">
            <span></span>
            <span></span>
            <span></span>
          </div>
          <p>사용자 정보에 맞춘 권장량을 계산 중이에요...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="result2-card result2-card--portion">
      <h2 className="result2-card__title">📏 맞춤 권장 섭취량</h2>
      <div className="portion-section">
        <div className="portion-slider" ref={scrollRef} onScroll={handleScroll}>
          {/* 첫 번째 슬라이드: 권장량 및 빈도 */}
          <div className="portion-slide">
            <div className="portion-main">
              <div className="portion-main__amount">
                <span className="portion-main__number">
                  {portion.displayText || `${portion.amount}${portion.unit}`}
                </span>
                {/* displayText가 없을 때만 unit 별도 표시 */}
                {!portion.displayText && (
                  <span className="portion-main__unit">{portion.unit}</span>
                )}
              </div>
              <p className="portion-main__label">1회 권장량</p>
              {portion.multiplier < 1 && (
                <p className="portion-main__note">
                  일반 기준({portion.originalAmount}
                  {portion.unit})의
                  {Math.round(portion.multiplier * 100)}%
                </p>
              )}
              {portion.reasons.length > 0 && (
                <div className="portion-main__reasons">
                  {portion.reasons.map((reason, idx) => (
                    <span key={idx} className="portion-main__reason-tag">
                      {reason}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="portion-frequency">
              <div className="portion-frequency__header">
                <span className="portion-frequency__icon">{freq.icon}</span>
                <span className="portion-frequency__value">
                  {freq.frequency}
                </span>
              </div>
              <p className="portion-frequency__note">{freq.note}</p>
            </div>

            {/* 🆕 diseaseAnalysis 상세 정보 표시 (첫 슬라이드에 함께 포함) */}
            {diseaseAnalysis && Object.keys(diseaseAnalysis).length > 0 && (
              <div className="portion-disease-info">
                <h4 className="portion-disease-info__title">질병별 분석</h4>
                <div className="portion-disease-info__list">
                  {Object.entries(diseaseAnalysis).map(
                    ([disease, info], idx) => (
                      <div
                        key={idx}
                        className={`portion-disease-info__item portion-disease-info__item--${info.risk}`}
                      >
                        <span className="portion-disease-info__disease">
                          {info.risk === "warning"
                            ? "⚠️"
                            : info.risk === "caution"
                              ? "⚡"
                              : info.risk === "recommend"
                                ? "👍"
                                : "✅"}{" "}
                          {disease}
                        </span>
                        <span className="portion-disease-info__reason">
                          {info.reason}
                        </span>
                      </div>
                    ),
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 두 번째 슬라이드: 일일 권장량 대비 */}
          {dailyValues.length > 0 && (
            <div className="portion-slide">
              <div className="portion-daily">
                <h3 className="portion-daily__title">일일 권장량 대비</h3>
                <div className="portion-daily__grid">
                  {dailyValues.map((item, idx) => (
                    <div key={idx} className="portion-daily__item">
                      <span className="portion-daily__icon">{item.icon}</span>
                      <span className="portion-daily__name">{item.name}</span>
                      <div className="portion-daily__bar">
                        <div
                          className="portion-daily__fill"
                          style={{ width: `${Math.min(item.percent, 100)}%` }}
                        />
                      </div>
                      <span
                        className={`portion-daily__percent ${
                          item.percent > 50
                            ? "portion-daily__percent--high"
                            : ""
                        }`}
                      >
                        {item.percent}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 🆕 페이징 도트 */}
        {dailyValues.length > 0 && (
          <div className="portion-pagination">
            <span
              className={`pagination-dot ${activeIndex === 0 ? "active" : ""}`}
            />
            <span
              className={`pagination-dot ${activeIndex === 1 ? "active" : ""}`}
            />
          </div>
        )}
      </div>
      <p className="result2-card__analysis">{getPortionComment()}</p>
    </div>
  );
};

// 🆕 4. 영양성분정보 + 성분 분석 통합 컴포넌트
const NutritionSection = ({
  nutrition,
  servingSize,
  riskFactors = {},
  userProfile = {},
  diseases = [],
}) => {
  const scrollRef = useRef(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const handleScroll = () => {
    if (!scrollRef.current) return;
    const { scrollLeft, clientWidth } = scrollRef.current;
    // 한 화면(3개 아이템)을 한 페이지로 계산
    const pageIndex = Math.round(scrollLeft / clientWidth);
    setActiveIndex(pageIndex);
  };

  // 데이터가 없으면 로딩 플레이스홀더 표시
  if (!nutrition || Object.keys(nutrition).length === 0) {
    return (
      <div className="result2-card result2-card--nutrition result2-card--loading">
        <h2 className="result2-card__title">🍽️ 영양 성분 정보</h2>
        <div className="result2-card__loading">
          <div className="loading-dots">
            <span></span>
            <span></span>
            <span></span>
          </div>
          <p>상세 영양 성분을 분석하고 있어요...</p>
        </div>
      </div>
    );
  }

  // 🆕 공공데이터 상세 정보(details)가 있으면 우선 사용
  const finalNutrition = nutrition.details || nutrition;
  const { calories, protein, carbs, fat, sodium, fiber, sugar, potassium } =
    finalNutrition;

  // 🆕 영양소 신호등 판단 로직
  const getStatus = (key, val) => {
    // 1. 질병 관련 위험 (최우선)
    if ((key === "sodium" || key === "nacl") && riskFactors?.highSodium)
      return "bad";
    if (key === "sugar" && riskFactors?.highSugar) return "bad";
    if (key === "fat" && riskFactors?.highFat) return "bad";

    // 2. 수치 기준 (일반적 과다 섭취 주의)
    if (key === "sodium" && val >= 800) return "bad";
    if (key === "sugar" && val >= 20) return "bad";
    if (key === "fat" && val >= 15) return "bad";
    if (key === "calories" && val >= 600) return "bad";

    // 3. 긍정적 기준
    if (key === "protein" && val >= 20) return "good";
    if (key === "fiber" && val >= 5) return "good";
    if (key === "calories" && val <= 200) return "good";

    return "neutral";
  };

  const nutritionData = [
    {
      name: "칼로리",
      value: calories,
      unit: "kcal",
      icon: "🔥",
      highlight: false,
    },
    { name: "단백질", value: protein, unit: "g", icon: "💪", highlight: false },
    {
      name: "탄수화물",
      value: carbs,
      unit: "g",
      icon: "🍚",
      highlight: diseases?.includes("당뇨"),
    },
    {
      name: "지방",
      value: fat,
      unit: "g",
      icon: "🥑",
      highlight: riskFactors?.highFat || diseases?.includes("고지혈증"),
    },
    {
      name: "나트륨",
      value: sodium,
      unit: "mg",
      icon: "🧂",
      highlight: riskFactors?.highSodium || diseases?.includes("고혈압"),
    },
    {
      name: "당류",
      value: sugar || 0,
      unit: "g",
      icon: "🍬",
      highlight: riskFactors?.highSugar || diseases?.includes("당뇨"),
    },
  ].filter((item) => item.value !== undefined);

  // 🆕 좋은 성분 감지
  const getGoodComponents = () => {
    const goods = [];

    if (protein && protein >= 15) {
      goods.push({ key: "highProtein", label: "고단백", icon: "💪" });
    }
    if (fiber && fiber >= 5) {
      goods.push({ key: "highFiber", label: "고식이섬유", icon: "🌾" });
    }
    if (calories && calories <= 200) {
      goods.push({ key: "lowCalorie", label: "저칼로리", icon: "🪶" });
    }
    if (sodium !== undefined && sodium < 300) {
      goods.push({ key: "lowSodium", label: "저나트륨", icon: "✨" });
    }
    if (fat !== undefined && fat < 5) {
      goods.push({ key: "lowFat", label: "저지방", icon: "🥗" });
    }

    return goods;
  };

  // 🆕 주의 성분 감지 (영양 기반)
  const getCautionComponents = () => {
    const cautions = [];

    if (riskFactors?.highSodium || (sodium && sodium >= 800)) {
      cautions.push({ key: "highSodium", label: "고나트륨", icon: "🧂" });
    }
    if (riskFactors?.highFat || (fat && fat >= 20)) {
      cautions.push({ key: "highFat", label: "고지방", icon: "🥓" });
    }
    if (riskFactors?.highSugar || (sugar && sugar >= 15)) {
      cautions.push({ key: "highSugar", label: "고당류", icon: "🍬" });
    }
    if (riskFactors?.highCholesterol) {
      cautions.push({
        key: "highCholesterol",
        label: "고콜레스테롤",
        icon: "🥚",
      });
    }

    return cautions;
  };

  const goodComponents = getGoodComponents();
  const cautionComponents = getCautionComponents();

  // 🆕 위트있는 영양 분석 코멘트
  const getNutritionAnalysis = () => {
    const diseaseWarnings = diseases.filter((d) => {
      if (d === "당뇨" && (riskFactors?.highSugar || sugar > 15)) return true;
      if (d === "고혈압" && (riskFactors?.highSodium || sodium > 800))
        return true;
      if (d === "고지혈증" && (riskFactors?.highFat || fat > 20)) return true;
      return false;
    });

    if (diseaseWarnings.length > 0) {
      return `⚠️ 평소 앓고 계신 ${diseaseWarnings.join(
        ", ",
      )} 관리에 주의가 필요한 성분이 포함되어 있어요.`;
    }
    if (cautionComponents.length > 0) {
      return `${cautionComponents
        .map((c) => c.label)
        .join(", ")} 함량이 높으니 적당량 섭취를 권장합니다.`;
    }
    if (goodComponents.length > 0) {
      return "몸에 좋은 영양소가 골고루 들어있어 건강한 한 끼가 되겠네요!";
    }
    return "영양 성분을 골고루 갖춘 음식입니다. 맛있게 드세요!";
  };

  // 세부 영양소 데이터가 있는지 확인
  const hasDetailedNutrition = nutritionData.length > 0;

  return (
    <div className="result2-card result2-card--nutrition">
      <h2 className="result2-card__title">🍽️ 영양 성분 분석</h2>

      {/* 하이라이트 배지 (있으면 표시) */}
      {nutrition.highlight && (
        <div className="nutrition__highlight">
          <span className="nutrition__highlight-badge">
            ✨ {nutrition.highlight}
          </span>
        </div>
      )}

      {servingSize && (
        <p className="nutrition__serving">
          {servingSize.amount}
          {servingSize.unit} 기준
        </p>
      )}

      {/* 세부 영양소가 있는 경우에만 그리드 표시 */}
      {hasDetailedNutrition ? (
        <>
          <div
            className="nutrition__grid nutrition__grid--slider"
            ref={scrollRef}
            onScroll={handleScroll}
          >
            {/* 🆕 3개씩 그룹화하여 슬라이드 구성 */}
            {Array.from({ length: Math.ceil(nutritionData.length / 3) }).map(
              (_, pageIdx) => (
                <div key={pageIdx} className="nutrition__page">
                  {nutritionData
                    .slice(pageIdx * 3, pageIdx * 3 + 3)
                    .map((item) => {
                      const status =
                        item.status ||
                        getStatus(
                          item.name === "칼로리"
                            ? "calories"
                            : item.name === "나트륨"
                              ? "sodium"
                              : item.name === "당류"
                                ? "sugar"
                                : item.name === "지방"
                                  ? "fat"
                                  : "neutral",
                          item.value,
                        );

                      return (
                        <div
                          key={item.name}
                          className={`nutrition__item ${
                            status === "bad"
                              ? "nutrition__item--danger"
                              : status === "good"
                                ? "nutrition__item--safe"
                                : ""
                          } ${
                            item.highlight ? "nutrition__item--warning" : ""
                          }`}
                          style={
                            status === "bad"
                              ? {
                                  backgroundColor: "#fff5f5",
                                  border: "1px solid #ffc9c9",
                                }
                              : status === "good"
                                ? {
                                    backgroundColor: "#f0fff4",
                                    border: "1px solid #c6f6d5",
                                  }
                                : {}
                          }
                        >
                          <span className="nutrition__icon">{item.icon}</span>
                          <div className="nutrition__info">
                            <span className="nutrition__name">{item.name}</span>
                            <div className="nutrition__value">
                              <span className="nutrition__number">
                                {item.value || 0}
                              </span>
                              <span className="nutrition__unit">
                                {item.unit}
                              </span>
                            </div>
                          </div>
                          {/* 상태 뱃지 */}
                          {status === "bad" && (
                            <span
                              style={{
                                fontSize: "12px",
                                color: "red",
                                marginLeft: "auto",
                              }}
                            >
                              🔴
                            </span>
                          )}
                          {status === "good" && (
                            <span
                              style={{
                                fontSize: "12px",
                                color: "green",
                                marginLeft: "auto",
                              }}
                            >
                              🟢
                            </span>
                          )}
                        </div>
                      );
                    })}
                </div>
              ),
            )}
          </div>
          {/* 🆕 슬라이딩 페이징 (3개 1묶음 그룹화) */}
          <div className="nutrition__pagination">
            {Array.from({ length: Math.ceil(nutritionData.length / 3) }).map(
              (_, idx) => (
                <span
                  key={idx}
                  className={`pagination-dot ${
                    activeIndex === idx ? "active" : ""
                  }`}
                />
              ),
            )}
          </div>
        </>
      ) : (
        /* 세부 영양소가 없을 때 summary만 표시 */
        nutrition.summary && (
          <div className="nutrition__summary-only">
            <p className="nutrition__summary-text">{nutrition.summary}</p>
            {calories && (
              <div className="nutrition__calories-badge">
                🔥 {calories} kcal
              </div>
            )}
          </div>
        )
      )}

      {/* 좋은 성분 / 주의 성분 태그 - 상위 TagCloudSection과 중복으로 삭제됨 */}

      <p className="result2-card__analysis">{getNutritionAnalysis()}</p>
    </div>
  );
};

// 🆕 5. 약물 상호작용 + 약물 관련 위험 성분 통합 컴포넌트
const DrugInteractionSection = ({
  interactions = [],
  medicines = [],
  riskFactors = {},
  userProfile = {},
  diseases = [],
}) => {
  const scrollRef = useRef(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const handleScroll = () => {
    if (!scrollRef.current) return;
    const { scrollLeft, clientWidth } = scrollRef.current;
    const index = Math.round(scrollLeft / clientWidth);
    setActiveIndex(index);
  };

  // 약물 관련 위험 성분 (약과 상호작용 가능성 있는 식품 성분)
  const drugRelatedRisks = {
    alcohol: {
      label: "알코올",
      icon: "�",
      warning: "대부분의 약물과 상호작용 위험",
    },
    caffeine: {
      label: "카페인",
      icon: "☕",
      warning: "심혈관계 약물, 수면제와 상호작용",
    },
    grapefruit: {
      label: "자몽",
      icon: "🍊",
      warning: "고혈압약, 스타틴과 상호작용",
    },
    citrus: { label: "감귤류", icon: "🍋", warning: "일부 약물 흡수에 영향" },
    dairy: { label: "유제품", icon: "🥛", warning: "항생제 흡수 방해 가능" },
    vitaminK: {
      label: "비타민K",
      icon: "🥬",
      warning: "와파린 효과 감소 가능",
    },
    tyramine: { label: "티라민", icon: "🧀", warning: "MAO억제제와 상호작용" },
    highPotassium: {
      label: "고칼륨",
      icon: "🍌",
      warning: "ACE억제제와 함께 주의",
    },
  };

  // 음식에 포함된 약물 관련 위험 성분 감지
  const detectedDrugRisks = Object.entries(riskFactors || {})
    .filter(([key, value]) => value && drugRelatedRisks[key])
    .map(([key]) => ({
      key,
      ...drugRelatedRisks[key],
    }));

  // 🆕 하이브리드 코멘트: 데이터 기반 팩트 위주 + 간결함
  const getInteractionAnalysis = () => {
    if (!interactions || interactions.length === 0) {
      if (detectedDrugRisks.length > 0) {
        return "약물 상호작용 위험 성분이 있습니다. 복용 약과 간격을 두세요.";
      }
      return "발견된 약물 상호작용 위험이 없습니다. (등록된 약 기준)";
    }

    const dangerCount = interactions.filter(
      (d) => d.risk_level === "danger",
    ).length;
    const cautionCount = interactions.filter(
      (d) => d.risk_level === "caution",
    ).length;

    if (dangerCount > 0) {
      return `🚨 위험한 상호작용이 ${dangerCount}건 있습니다. 섭취를 자제하세요!`;
    } else if (cautionCount > 0) {
      return `⚠️ 주의가 필요한 상호작용이 ${cautionCount}건 있습니다. 시간 간격을 두세요.`;
    }
    return "약물 상호작용 문제 없이 드실 수 있습니다.";
  };
  const hasAnyInteraction = interactions && interactions.length > 0;
  const hasDrugRisks = detectedDrugRisks.length > 0;

  // 🆕 스트리밍 중이고 데이터가 아직 없는 경우 로딩 표시
  if (!hasAnyInteraction && !hasDrugRisks) {
    // detailedAnalysis.mode === 'streaming' 체크 대신 간단히 riskFactors나 interactions 유무로 판단 가능
    // 여기서는 props로 판단
    if (medicines.length > 0) {
      return (
        <div className="result2-card result2-card--drug result2-card--loading">
          <h2 className="result2-card__title">💊 약물 상호작용</h2>
          <div className="result2-card__loading">
            <div className="loading-dots">
              <span></span>
              <span></span>
              <span></span>
            </div>
            <p>복용 중인 약과의 상호작용을 분석 중이에요...</p>
          </div>
        </div>
      );
    }

    return (
      <div className="result2-card result2-card--drug">
        <h2 className="result2-card__title">💊 약물 상호작용</h2>
        <div className="drug-section drug-section--empty">
          <span className="drug-section__icon">✅</span>
          <p className="drug-section__text">
            등록된 약물이 없거나 상호작용이 발견되지 않았습니다.
          </p>
        </div>
        <p className="result2-card__analysis">{getInteractionAnalysis()}</p>
      </div>
    );
  }

  const dangerDrugs =
    interactions?.filter((d) => d.risk_level === "danger") || [];
  const cautionDrugs =
    interactions?.filter((d) => d.risk_level === "caution") || [];
  const safeDrugs = interactions?.filter((d) => d.risk_level === "safe") || [];

  // 🆕 상호작용 요약 배너 로직
  const getInteractionSummary = () => {
    if (interactions.some((d) => d.risk_level === "danger")) {
      return {
        status: "danger",
        icon: "🚫",
        title: "함께 드시면 위험해요!",
        desc: "심각한 상호작용이 발견되었습니다.",
      };
    }
    if (
      interactions.some((d) => d.risk_level === "caution") ||
      detectedDrugRisks.length > 0
    ) {
      return {
        status: "caution",
        icon: "⚠️",
        title: "주의가 필요해요",
        desc: "시간 간격을 두고 섭취하는 것이 좋습니다.",
      };
    }
    return {
      status: "safe",
      icon: "✅",
      title: "괜찮아요",
      desc: "특별한 상호작용이 발견되지 않았습니다.",
    };
  };
  const summary = getInteractionSummary();

  return (
    <div className="result2-card result2-card--drug">
      <h2 className="result2-card__title">💊 약물 상호작용</h2>

      {/* 🆕 요약 배너 */}
      <div
        className={`interaction-banner interaction-banner--${summary.status}`}
        style={{
          padding: "16px",
          borderRadius: "12px",
          marginBottom: "20px",
          display: "flex",
          alignItems: "center",
          gap: "12px",
          backgroundColor:
            summary.status === "danger"
              ? "#fff5f5"
              : summary.status === "caution"
                ? "#fffbeb"
                : "#f0fdf4",
          border: `1px solid ${
            summary.status === "danger"
              ? "#ffc9c9"
              : summary.status === "caution"
                ? "#fde68a"
                : "#bbf7d0"
          }`,
        }}
      >
        <span style={{ fontSize: "24px" }}>{summary.icon}</span>
        <div>
          <strong style={{ display: "block", color: "#333", fontSize: "16px" }}>
            {summary.title}
          </strong>
          <span style={{ fontSize: "14px", color: "#666" }}>
            {summary.desc}
          </span>
        </div>
      </div>

      {/* 🆕 약물 관련 위험 성분 표시 */}
      {hasDrugRisks && (
        <div className="drug-risks">
          <h3 className="drug-risks__title">⚠️ 이 음식에 포함된 주의 성분</h3>
          <div className="drug-risks__list">
            {detectedDrugRisks.map((risk) => (
              <div key={risk.key} className="drug-risks__item">
                <span className="drug-risks__icon">{risk.icon}</span>
                <div className="drug-risks__content">
                  <span className="drug-risks__label">{risk.label}</span>
                  <span className="drug-risks__warning">{risk.warning}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 약물별 상호작용 슬라이더 */}
      {hasAnyInteraction && (
        <>
          <div
            className="drug-section drug-section--slider"
            ref={scrollRef}
            onScroll={handleScroll}
          >
            {interactions.map((drug, idx) => (
              <div
                key={idx}
                className={`drug-item drug-item--${drug.risk_level}`}
              >
                <div className="drug-item__header">
                  <span className="drug-item__badge">
                    {drug.risk_level === "danger"
                      ? "🚨 위험"
                      : drug.risk_level === "caution"
                        ? "⚠️ 주의"
                        : "✅ 안전"}
                  </span>
                  <span className="drug-item__name">{drug.medicine_name}</span>
                </div>
                <p className="drug-item__message">
                  {drug.interaction_description ||
                    drug.recommendation ||
                    (drug.risk_level === "danger"
                      ? "섭취를 피해주세요."
                      : drug.risk_level === "caution"
                        ? "주의해서 섭취하세요."
                        : "안전하게 섭취할 수 있습니다.")}
                </p>
              </div>
            ))}
          </div>
          {/* 🆕 슬라이딩 페이징 (도트) */}
          {interactions.length > 1 && (
            <div className="drug-pagination">
              {interactions.map((_, idx) => (
                <span
                  key={idx}
                  className={`pagination-dot ${
                    activeIndex === idx ? "active" : ""
                  }`}
                />
              ))}
            </div>
          )}
        </>
      )}

      {/* 하단 요약문 - 상단 요약 배너와 중복으로 삭제됨 */}
    </div>
  );
};

// 🆕 6. 스마트 레시피 컴포넌트
const SmartRecipeSection = ({ recipe }) => {
  if (!recipe) return null;

  return (
    <div className="result2-card result2-card--recipe">
      <h2 className="result2-card__title">🥗 스마트 레시피</h2>
      {recipe.videoId && (
        <div className="recipe-video">
          <iframe
            src={`https://www.youtube.com/embed/${recipe.videoId}`}
            title="Recipe Video"
            frameBorder="0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          ></iframe>
        </div>
      )}
      <div className="recipe-content">
        <div className="recipe-item">
          <span className="recipe-item__icon">🔄</span>
          <div className="recipe-item__text">
            <strong>재료 대체:</strong>{" "}
            {recipe.substitutes || "특별한 대체 팁 없음"}
          </div>
        </div>
        <div className="recipe-item">
          <span className="recipe-item__icon">🍳</span>
          <div className="recipe-item__text">
            <strong>조리법:</strong>{" "}
            {recipe.cookingMethod || "일반적인 조리법 사용"}
          </div>
        </div>
        <div className="recipe-item">
          <span className="recipe-item__icon">🍽️</span>
          <div className="recipe-item__text">
            <strong>섭취 가이드:</strong>{" "}
            {recipe.intakeGuide || "적당량 섭취 권장"}
          </div>
        </div>
      </div>
    </div>
  );
};

// 🆕 7. 대체 음식 추천 컴포넌트
const AlternativeFoodSection = ({ alternatives = [] }) => {
  if (!alternatives || alternatives.length === 0) return null;

  return (
    <div className="result2-card result2-card--alternative">
      <h2 className="result2-card__title">🔄 대신 이건 어때요?</h2>
      <div className="alternative-list">
        {alternatives.map((item, idx) => (
          <div key={idx} className="alternative-item">
            <div className="alternative-item__image">
              {item.imageUrl ? (
                <img src={item.imageUrl} alt={item.name} />
              ) : (
                <span className="alternative-item__placeholder">
                  {item.name?.charAt(0)}
                </span>
              )}
            </div>
            <div className="alternative-item__content">
              <h4 className="alternative-item__name">{item.name}</h4>
              <p className="alternative-item__reason">{item.reason}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

// 🆕 8. 종합 분석 컴포넌트 (요약 없이 바로 최종 총평)
const FinalAnalysisSection = ({
  summary,
  expertAdvice,
  foodName,
  userProfile = {},
  diseases = [],
  medicines = [],
  detailedAnalysis = {},
}) => {
  // 🆕 하이브리드: AI 멘트 우선 + 중요 안전 경고 덧붙이기
  const generateFinalAdvice = () => {
    // 1. AI 생성 멘트 (최우선) -- 1~2줄로 짧게 축약됨을 가정
    let mainAdvice = expertAdvice || summary || "전반적으로 무난한 음식입니다.";

    // 2. 룰베이스: 치명적인 위험 요소만 짧고 굵게 추가 (안전 장치)
    const criticalWarnings = [];
    const interactions =
      detailedAnalysis?.medicalAnalysis?.drug_food_interactions ||
      detailedAnalysis?.drug_food_interactions ||
      [];
    const dangerDrugs = interactions.filter((d) => d.risk_level === "danger");

    // 약물 충돌 경고
    if (dangerDrugs.length > 0) {
      criticalWarnings.push(
        `🚨 [경고] ${dangerDrugs[0].medicine_name} 등 복용 약과 충돌 위험!`,
      );
    } else if (
      diseases?.includes("당뇨") &&
      detailedAnalysis?.nutrition?.sugar > 10
    ) {
      // 질병 관련 핵심 경고 예시
      criticalWarnings.push("⚠️ 당뇨 관리: 당류 주의");
    }

    if (criticalWarnings.length > 0) {
      return `${mainAdvice}\n\n${criticalWarnings.join("\n")}`;
    }

    return mainAdvice;
  };

  const finalContent = generateFinalAdvice();

  return (
    <div className="result2-card result2-card--final">
      <h2 className="result2-card__title">🎓 종합 분석</h2>
      <div className="final-content">
        <p className="final-content__text">{finalContent}</p>
      </div>
    </div>
  );
};

// 🆕 Framer Stacking Card 래퍼 컴포넌트 (UI Layouts 레퍼런스 방식)
// 핵심: 부모 컨테이너에서 전달받은 scrollYProgress를 기반으로 동작
// 🆕 순차적 등장 애니메이션 적용
const StackingCard = ({
  index,
  totalCards = 5,
  children,
  progress, // 부모에서 전달받은 전체 스크롤 진행률
  range, // 이 카드가 반응할 스크롤 구간 [start, end]
  targetScale, // 최종 축소 비율
}) => {
  const cardRef = useRef(null);

  // 전체 스크롤 진행률(progress)에서 이 카드의 range 구간만큼 scale 변환
  const scale = useTransform(progress, range, [1, targetScale]);

  // Top 위치: 사용자의 요청에 따라 calc(0px - 10vh) 기반으로 변경하되 스택 간격 유지
  const topStyle = `calc(0px - 10vh + ${index * 25}px)`;

  // 🆕 순차적 등장 애니메이션 설정
  const cardVariants = {
    hidden: {
      opacity: 0,
      y: 50,
    },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.6,
        delay: index * 0.15, // 각 카드별 0.15초씩 지연
        ease: [0.22, 1, 0.36, 1], // easeOutQuint
      },
    },
  };

  return (
    <div
      ref={cardRef}
      className="result2-stack__card-wrapper"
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
        className="result2-stack__card"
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

// 🆕 카드 스택킹 섹션 컴포넌트 (UI Layouts 레퍼런스 방식)
// 핵심: 컨테이너 레벨에서 scrollYProgress를 한 번 계산하여 모든 카드에 전달
const StackingCardsSection = ({
  detailedAnalysis,
  userProfile,
  diseases,
  foodName,
  containerRef,
}) => {
  const stackRef = useRef(null);
  const totalCards = 5;

  // 전체 스택 컨테이너의 스크롤 진행률 계산
  const { scrollYProgress } = useScroll({
    target: stackRef,
    container: containerRef,
    offset: ["start start", "end end"],
  });

  // 각 카드의 데이터 정의
  const cards = [
    {
      component: (
        <TagCloudSection
          pros={detailedAnalysis.pros || detailedAnalysis.goodPoints}
          cons={detailedAnalysis.cons || detailedAnalysis.badPoints}
          userProfile={userProfile}
          diseases={diseases}
        />
      ),
    },
    {
      component: (
        <NutritionSection
          nutrition={detailedAnalysis.nutrition}
          servingSize={detailedAnalysis.servingSize}
          riskFactors={detailedAnalysis.riskFactors}
          userProfile={userProfile}
          diseases={diseases}
        />
      ),
    },
    {
      component: (
        <DrugInteractionSection
          interactions={
            detailedAnalysis.medicalAnalysis?.drug_food_interactions ||
            detailedAnalysis.drug_food_interactions
          }
          riskFactors={detailedAnalysis.riskFactors}
          userProfile={userProfile}
          diseases={diseases}
        />
      ),
    },
    {
      component: (
        <TimingGuideSection
          nutrition={detailedAnalysis.nutrition}
          riskFactors={detailedAnalysis.riskFactors}
          interactions={
            detailedAnalysis.medicalAnalysis?.drug_food_interactions ||
            detailedAnalysis.drug_food_interactions
          }
          userProfile={userProfile}
          diseases={diseases}
          foodName={foodName}
        />
      ),
    },
    {
      component: (
        <PersonalizedPortionSection
          nutrition={detailedAnalysis.nutrition}
          servingSize={detailedAnalysis.servingSize}
          userProfile={userProfile}
          diseases={diseases}
          foodName={foodName}
          diseaseAnalysis={detailedAnalysis.diseaseAnalysis}
          personalAdvice={detailedAnalysis.personalAdvice}
        />
      ),
    },
  ];

  return (
    <div className="result2-stack" ref={stackRef}>
      {cards.map((card, i) => {
        // 레퍼런스 공식: targetScale = 1 - (총카드수 - 인덱스) * 0.05
        const targetScale = 1 - (totalCards - i) * 0.05;
        // 레퍼런스 공식: range = [i * (1/총카드수), 1]
        const range = [i * (1 / totalCards), 1];

        return (
          <StackingCard
            key={i}
            index={i}
            totalCards={totalCards}
            progress={scrollYProgress}
            range={range}
            targetScale={targetScale}
          >
            {card.component}
          </StackingCard>
        );
      })}
    </div>
  );
};

// 🆕 로컬 개발 및 테스트용 Mock 데이터

const MOCK_ANALYSIS_DATA = {
  foodName: "도톰한 삼겹살",
  mode: "mock",
  summary: "삼겹살은 고단백 식품이지만 포화지방이 많아 적당량 섭취가 중요해요!",
  expertAdvice:
    "현재 복용 중인 고지혈증 약과 큰 충돌은 없으나, 과도한 지방 섭취는 약효를 저해할 수 있으니 쌈 채소를 듬뿍 곁들여 드셔유~",
  pros: ["고단백", "비타민 B1", "필수 아미노산", "면역력 강화", "철분 풍부"],
  cons: ["포화지방", "고칼로리", "나트륨", "콜레스테롤"],
  riskFactors: {
    highFat: true,
    highCalories: true,
    caffeine: false,
  },
  nutrition: {
    calories: 450,
    protein: 25,
    fat: 35,
    carbs: 2,
    sugar: 0,
    sodium: 150,
    fiber: 1,
    potassium: 300,
  },
  servingSize: { amount: "200", unit: "g" },
  medicalAnalysis: {
    drug_food_interactions: [
      {
        medicine_name: "리피토 (고지혈증약)",
        risk_level: "caution",
        interaction_description:
          "지방 함량이 높은 식사는 약물 흡수율에 영향을 줄 수 있습니다. 2시간 간격을 권장합니다.",
        recommendation: "식사 후 충분한 간격을 두고 약을 복용하세요.",
      },
      {
        medicine_name: "와파린 (혈액응고저지제)",
        risk_level: "danger",
        interaction_description:
          "비타민 K가 풍부한 채소와 함께 섭취 시 약효가 떨어질 수 있습니다.",
        recommendation:
          "일정한 양의 채소 섭취를 유지하거나 전문가와 상의하세요.",
      },
      {
        medicine_name: "아스피린 (항혈소판제)",
        risk_level: "safe",
        interaction_description:
          "음식물 섭취가 약물 흡수에 큰 영향을 주지 않습니다.",
        recommendation: "정해진 시간에 복용하세요.",
      },
      {
        medicine_name: "메트포르민 (당뇨약)",
        risk_level: "caution",
        interaction_description:
          "고지방 식단은 위장 장애 가능성을 높일 수 있습니다.",
        recommendation: "식사 도중 또는 직후에 복용하세요.",
      },
      {
        medicine_name: "암로디핀 (고혈압약)",
        risk_level: "safe",
        interaction_description:
          "삼겹살과의 직접적인 상호작용은 보고되지 않았습니다.",
        recommendation: "규칙적으로 복용하세요.",
      },
      {
        medicine_name: "타이레놀 (해열진통제)",
        risk_level: "caution",
        interaction_description:
          "음주와 병행 시 간 손상 위험이 있으니 주의하세요.",
        recommendation: "식사 여부와 상관없이 복용 가능하나 음주는 피하세요.",
      },
      {
        medicine_name: "센트룸 (종합비타민)",
        risk_level: "safe",
        interaction_description: "영양소 흡수를 도와줄 수 있습니다.",
        recommendation: "식사 후 복용이 흡수에 더 유리합니다.",
      },
    ],
  },
  recipe: {
    videoId: "dQw4w9WgXcQ",
    substitutes: "지방이 적은 목살이나 앞다리살로 대체 가능합니다.",
    cookingMethod: "기름을 빼기 위해 에어프라이어나 삶는 방식을 추천합니다.",
    intakeGuide: "한 번에 150g 이내로 섭취하고 깻잎과 양파를 곁들이세요.",
  },
  alternatives: [
    {
      name: "보쌈(수육)",
      reason: "물에 삶아 기름기를 쏙 빼서 더 건강하게 즐길 수 있어요.",
      imageUrl: null,
    },
    {
      name: "훈제 오리",
      reason: "불포화지방산이 풍부하여 혈관 건강에 더 이롭습니다.",
      imageUrl: null,
    },
  ],
};

// 메인 Result2 컴포넌트
const Result2 = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [foodName, setFoodName] = useState("김치찌개");
  const [foodImage, setFoodImage] = useState(null);
  const [analysis, setAnalysis] = useState("");
  const [detailedAnalysis, setDetailedAnalysis] = useState(null);

  // 🆕 사용자 프로필 상태
  const [userProfile, setUserProfile] = useState({});
  const [diseases, setDiseases] = useState([]);
  // const [medicines, setMedicines] = useState([]); // 제거 최적화

  // 스트리밍 관련 상태
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingStages, setStreamingStages] = useState([]);
  const [streamProgress, setStreamProgress] = useState(0);
  const [streamError, setStreamError] = useState(null);
  const [isInitializing, setIsInitializing] = useState(true);
  const abortRef = useRef(null);

  // 현재 활성 카드 인덱스
  const [activeCardIndex, setActiveCardIndex] = useState(-1);
  const containerRef = useRef(null);

  // 🆕 라운지 작성 관련
  const { user } = useAuthStore();
  const [showAuthModal, setShowAuthModal] = useState(false);

  const handleWriteLounge = () => {
    // 1. 비회원/게스트 체크
    // user.username이 없거나 "guest" 문자열을 포함하면 게스트로 간주 (MyPage 로직 참조)
    const isGuest =
      !user ||
      !user.username ||
      user.username === "guest" ||
      user.username.includes("guest");

    if (isGuest) {
      setShowAuthModal(true);
      return;
    }

    // 2. 회원권한 -> 바로 작성 페이지로 이동
    goToWritePage();
  };

  const goToWritePage = () => {
    // 분석 데이터 가공하여 넘기기
    const preSelectedFood = {
      id: detailedAnalysis?.id || Date.now(),
      name: foodName,
      score: detailedAnalysis?.score || detailedAnalysis?.overallScore || 100,
      timestamp: Date.now(),
      // change(생활비 변화)는 현재 데이터에 없으면 0 처리
      change: 0,
      imageUrl: foodImage, // 이미지 URL 또는 Blob URL
    };

    navigate("/lounge/write", {
      state: {
        postType: "food",
        preSelectedFood: preSelectedFood,
      },
    });
  };

  // 🆕 사용자 정보 로드
  useEffect(() => {
    const profile = getUserProfile();
    if (profile) {
      setUserProfile(profile);
    }

    const savedDiseases = localStorage.getItem("selectedDiseases");
    if (savedDiseases) {
      setDiseases(JSON.parse(savedDiseases));
    }

    // 🆕 최적화: getMyMedicines 호출 제거
    // 약물 개수나 리스트가 필요하다면 API 응답(detailedAnalysis)에
    // userMedicineCount 등을 포함시키는 것이 더 효율적입니다.
    // 현재는 상호작용 결과(interactions)에 의존합니다.
  }, []);

  // 스트리밍 분석 시작 함수
  const startStreamingAnalysis = async (foodNameParam) => {
    if (!foodNameParam || foodNameParam.trim() === "") {
      setStreamError("음식 이름이 없습니다.");
      return;
    }

    setIsStreaming(true);
    setStreamError(null);
    setStreamingStages([]);

    const { abort } = analyzeFoodByTextStream(foodNameParam, {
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
        // 🆕 스트리밍 시작 시 detailedAnalysis 초기화 (점진적 렌더링 지원)
        setDetailedAnalysis({
          pros: [],
          cons: [],
          goodPoints: [],
          badPoints: [],
          nutrition: null,
          riskFactors: {},
          medicalAnalysis: { drug_food_interactions: [] },
          recipe: null,
          alternatives: [],
          summary: "",
          expertAdvice: "",
          mode: "streaming",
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
      // 🆕 스테이지별 데이터 점진적 업데이트 (순차적 렌더링)
      onPartial: (data) => {
        console.log("[Result2] onPartial 수신:", data.type, data.data);
        setDetailedAnalysis((prev) => {
          const updated = { ...prev };

          // 스테이지 타입에 따라 해당 필드만 업데이트
          switch (data.type) {
            case "pros_cons":
              updated.pros = data.data.pros || updated.pros;
              updated.cons = data.data.cons || updated.cons;
              updated.goodPoints = data.data.pros || updated.goodPoints;
              updated.badPoints = data.data.cons || updated.badPoints;
              break;
            case "nutrition":
              updated.nutrition = data.data.nutrition || updated.nutrition;
              updated.riskFactors =
                data.data.riskFactors || updated.riskFactors;
              // 🆕 질병별 맞춤 분석 정보 (food_rules DB)
              if (data.data.diseaseAnalysis) {
                updated.diseaseAnalysis = data.data.diseaseAnalysis;
              }
              // 🆕 servingSize 업데이트 (백엔드에서 객체 또는 문자열로 제공)
              // 🆕 servingSize 업데이트 (백엔드에서 객체 또는 문자열로 제공)
              const rawServingSize =
                data.data.servingSize || data.data.nutrition?.servingSize;

              if (rawServingSize) {
                if (typeof rawServingSize === "object") {
                  updated.servingSize = rawServingSize;
                } else if (typeof rawServingSize === "string") {
                  // "100g", "1인분" 형태를 {amount: 100, unit: "g"}로 변환
                  const match = rawServingSize.match(
                    /(\d+)\s*([a-zA-Z가-힣]+)/,
                  );
                  if (match) {
                    updated.servingSize = {
                      amount: parseInt(match[1], 10),
                      unit: match[2],
                    };
                  }
                }
              }
              break;
            case "drug_interactions":
              updated.medicalAnalysis = {
                ...updated.medicalAnalysis,
                drug_food_interactions: data.data.interactions || [],
              };
              break;
            case "interactions":
              // 백엔드에서 보내는 다른 형식
              updated.medicalAnalysis = {
                ...updated.medicalAnalysis,
                drug_food_interactions: data.data.drug_food_interactions || [],
              };
              break;
            case "components":
              updated.foodComponents =
                data.data.foodComponents || updated.foodComponents;
              updated.riskFactors =
                data.data.riskFactors || updated.riskFactors;
              break;
            case "recipe":
              updated.recipe = data.data.recipe || updated.recipe;
              updated.alternatives =
                data.data.alternatives || updated.alternatives;
              // 🆕 timing_guide -> timingGuide 변환 (백엔드 snake_case 호환)
              if (data.data.timing_guide) {
                updated.timingGuide = data.data.timing_guide;
              }
              if (data.data.timingGuide) {
                updated.timingGuide = data.data.timingGuide;
              }
              // 🆕 riskFactors 병합 (TimingGuideSection 렌더링 해제용)
              if (data.data.riskFactors) {
                updated.riskFactors = {
                  ...updated.riskFactors,
                  ...data.data.riskFactors,
                };
              }
              break;
            case "summary":
              updated.summary = data.data.summary || updated.summary;
              updated.expertAdvice =
                data.data.expertAdvice || updated.expertAdvice;
              break;
            default:
              // 알 수 없는 타입은 그대로 병합
              Object.assign(updated, data.data);
          }

          return updated;
        });
      },
      onResult: (data) => {
        if (data.success && data.data) {
          // 🆕 백엔드 응답 구조: data.data 내부에 detailedAnalysis가 있음
          const result = data.data;
          setAnalysis(result.briefSummary || result.analysis || result.summary);

          // 🆕 실제 분석 데이터는 result.detailedAnalysis에 있음
          const analysisData = result.detailedAnalysis || result;

          // 🆕 기존 규칙 기반 데이터와 AI 결과 병합
          setDetailedAnalysis((prevData) => {
            if (prevData?.mode === "rule-based") {
              // 규칙 기반 데이터 유지 + AI 약물 상호작용 추가
              console.log("[Result2] 규칙 기반 데이터와 AI 결과 병합");
              return {
                ...prevData,
                // AI에서 가져온 약물 상호작용
                drug_food_interactions:
                  analysisData.drug_food_interactions ||
                  result.drug_food_interactions ||
                  [],
                medicalAnalysis: analysisData.medicalAnalysis ||
                  result.medicalAnalysis || {
                    drug_food_interactions: [],
                  },
                // AI 요약/조언 보완
                expertAdvice:
                  analysisData.expertAdvice ||
                  result.expertAdvice ||
                  prevData.expertAdvice,
                summary:
                  analysisData.summary || result.summary || prevData.summary,
                // 기타 AI 보완 데이터
                cookingTips:
                  analysisData.cookingTips ||
                  result.cookingTips ||
                  prevData.cookingTips,
                alternatives:
                  analysisData.alternatives ||
                  result.alternatives ||
                  prevData.alternatives,
                // 병합 표시
                mode: "rule-based+ai",
              };
            }
            // 🆕 규칙 기반이 아니면 detailedAnalysis 데이터 사용 (최상위 데이터 병합)
            return {
              ...analysisData,
              // 최상위 result에 있는 추가 데이터도 포함
              score: result.score,
              analysis: result.analysis,
              foodName: result.foodName,
            };
          });

          // 🆕 캐시에 저장 (병합된 결과)
          const profile = getUserProfile();
          const savedDiseases = localStorage.getItem("selectedDiseases");
          const diseases = savedDiseases ? JSON.parse(savedDiseases) : [];
          const currentMedicines = useMedicineStore
            .getState()
            .getMedicinesNames();

          const currentContext = {
            age: profile?.age || 0,
            gender: profile?.gender || "unknown",
            diseases: diseases,
            medicines: currentMedicines,
          };

          // 캐시 저장은 병합 후 별도로 처리
          setTimeout(() => {
            useAnalysisStore
              .getState()
              .addAnalysis(foodNameParam, result, currentContext);
          }, 100);
        }
        setStreamProgress(100);
        setIsStreaming(false);
      },
      onError: (error) => {
        setStreamError(error.message);
        setIsStreaming(false);
      },
      onComplete: () => {
        setIsStreaming(false);
      },
    });

    abortRef.current = abort;
  };

  useEffect(() => {
    // 🆕 URL 파라미터에서 mock 모드 확인
    const queryParams = new URLSearchParams(location.search);
    const isMockMode =
      queryParams.get("mock") === "true" ||
      (import.meta.env.DEV && location.state?.isTest);

    if (isMockMode) {
      console.log("[Result2] 🛠 Mock 테스트 모드 활성화");
      setFoodName(MOCK_ANALYSIS_DATA.foodName);
      setDetailedAnalysis(MOCK_ANALYSIS_DATA);
      setIsStreaming(false);
      setStreamProgress(100);
      return;
    }

    if (location.state) {
      if (location.state.foodName) {
        setFoodName(location.state.foodName);
      }

      let blobUrl = null;
      if (location.state.foodImage) {
        blobUrl = URL.createObjectURL(location.state.foodImage);
        setFoodImage(blobUrl);
      } else if (location.state.imageUrl) {
        setFoodImage(location.state.imageUrl);
      }

      if (location.state.analysis) {
        setAnalysis(location.state.analysis);
      }

      const da = location.state.detailedAnalysis;
      // 🆕 백엔드 응답 구조에 맞게 수정: drug_food_interactions가 최상위에 있을 수도 있음
      const hasRealDetailedAnalysis =
        da &&
        ((da.goodPoints &&
          Array.isArray(da.goodPoints) &&
          da.goodPoints.length > 0) ||
          (da.badPoints &&
            Array.isArray(da.badPoints) &&
            da.badPoints.length > 0) ||
          da.medicalAnalysis?.drug_food_interactions?.length > 0 ||
          da.drug_food_interactions?.length > 0);

      // 🆕 규칙 기반 분석인지 확인 (약물 상호작용이 없음)
      const isRuleBasedWithoutDrugInteractions =
        da?.mode === "rule-based" &&
        (!da.drug_food_interactions ||
          da.drug_food_interactions.length === 0) &&
        (!da.medicalAnalysis?.drug_food_interactions ||
          da.medicalAnalysis.drug_food_interactions.length === 0);

      if (hasRealDetailedAnalysis && !isRuleBasedWithoutDrugInteractions) {
        // 완전한 데이터가 있으면 그대로 사용
        setDetailedAnalysis(da);
      } else if (location.state.analysisId && !location.state.foodName) {
        // 🆕 ID는 있는데 음식명이 없는 경우 (히스토리에서 ID로만 온 경우 등 대비)
        // 하지만 히스토리는 foodName도 같이 줍니다.
        const fetchById = async () => {
          try {
            setIsStreaming(true);
            const data = await getFoodAnalysis(location.state.analysisId);
            if (data && data.detailedAnalysis) {
              setDetailedAnalysis(data.detailedAnalysis);
              setIsStreaming(false);
              setStreamProgress(100);
            } else {
              // 데이터가 없으면 이름으로 분석 시도
              if (location.state.foodName)
                startStreamingAnalysis(location.state.foodName);
            }
          } catch (e) {
            console.error("ID로 분석 결과 조회 실패:", e);
            if (location.state.foodName)
              startStreamingAnalysis(location.state.foodName);
          }
        };
        fetchById();
      } else if (location.state.foodName) {
        const fetchAndAnalyze = async () => {
          // 🆕 1단계: 로컬 캐시 확인 (인메모리 + localStorage)
          // 부분 일치(Partail Match) 로직 적용
          const profile = getUserProfile();
          const savedDiseases = localStorage.getItem("selectedDiseases");
          const diseases = savedDiseases ? JSON.parse(savedDiseases) : [];
          const currentMedicines = useMedicineStore
            .getState()
            .getMedicinesNames();

          const currentContext = {
            age: profile?.age || 0,
            gender: profile?.gender || "unknown",
            diseases: diseases,
            medicines: currentMedicines,
          };

          const match = useAnalysisStore
            .getState()
            .findAnalysis(location.state.foodName, currentContext);

          // 1-1. 완전 일치 (모든 조건 동일)
          if (match.exact) {
            console.log(
              "[Result2] 완전 일치 캐시 사용:",
              location.state.foodName,
            );
            setDetailedAnalysis(match.exact);
            setStreamProgress(100);
            setIsStreaming(false);
            return;
          }

          // 1-2. 부분 일치 (약물만 다름) -> 우선 보여주고 백그라운드 분석
          if (match.partial) {
            console.log(
              "[Result2] 부분 일치 캐시 사용(약물 변경), 백그라운드 갱신:",
              location.state.foodName,
            );
            setDetailedAnalysis(match.partial);
            // 스트리밍 시작 (약물 상호작용 업데이트)
            startStreamingAnalysis(location.state.foodName);
            return;
          }

          // 🆕 2단계: 만약 analysisId가 있다면 백엔드에서 최신 데이터를 가져와서 확인
          if (location.state.analysisId) {
            try {
              console.log(
                "[Result2] AnalysisId로 백엔드 데이터 확인:",
                location.state.analysisId,
              );
              const data = await getFoodAnalysis(location.state.analysisId);
              const backendDA = data?.detailedAnalysis;

              const isBackendComplete =
                backendDA &&
                (backendDA.drug_food_interactions?.length > 0 ||
                  backendDA.medicalAnalysis?.drug_food_interactions?.length >
                    0);

              if (isBackendComplete) {
                console.log("[Result2] 백엔드 DB 데이터 사용");
                setDetailedAnalysis(backendDA);
                // 캐시 업데이트
                useAnalysisStore
                  .getState()
                  .setAnalysis(location.state.foodName, backendDA, userHash);
                setStreamProgress(100);
                setIsStreaming(false);
                return;
              }
            } catch (e) {
              console.warn("백엔드 데이터 조회 실패, AI 분석 진행");
            }
          }

          // 🆕 3단계: 둘 다 없으면 AI 분석 시작
          startStreamingAnalysis(location.state.foodName);
        };

        fetchAndAnalyze().finally(() => {
          setIsInitializing(false);
        });
      } else {
        setIsInitializing(false);
      }

      return () => {
        if (blobUrl) URL.revokeObjectURL(blobUrl);
        if (abortRef.current) abortRef.current();
      };
    }
  }, [location.state, location.search]);

  const handleShare = async () => {
    // Result2 페이지에서 analysisId가 location.state에 있거나, detailedAnalysis에 포함되어 있다고 가정
    const shareId = location.state?.analysisId || detailedAnalysis?.id;

    if (!shareId) {
      alert("공유할 분석 데이터가 없습니다.");
      return;
    }

    if (navigator.share) {
      try {
        await navigator.share({
          title: `[먹어도돼지] ${foodName} 상세 분석`,
          text: `먹어도돼지? ${foodName} AI 상세 분석 결과를 확인해보세요!`,
          url: `${window.location.origin}/share/food/${shareId}`,
        });
      } catch (err) {
        console.log("Error sharing:", err);
      }
    } else {
      navigator.clipboard.writeText(
        `${window.location.origin}/share/food/${shareId}`,
      );
      alert("링크가 복사되었습니다!");
    }
  };

  // 스크롤 이벤트 핸들러 (Sticky Card Stack용)
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleScroll = () => {
      const scrollTop = container.scrollTop;
      const viewportHeight = container.clientHeight; // 100vh

      // 인트로 섹션 체크
      if (scrollTop < viewportHeight * 0.5) {
        setActiveCardIndex(-1);
        return;
      }

      // 카드 섹션 인덱스 계산
      // 인트로(100vh) 지난 후부터 카드 시작
      const relativeScroll = scrollTop - viewportHeight;
      const currentIndex = Math.floor(
        (relativeScroll + viewportHeight * 0.5) / viewportHeight,
      );

      setActiveCardIndex(Math.max(0, Math.min(currentIndex, 4)));
    };

    container.addEventListener("scroll", handleScroll);
    handleScroll(); // 초기 상태 설정
    return () => container.removeEventListener("scroll", handleScroll);
  }, [detailedAnalysis]);

  return (
    <div className="result2">
      {/* 헤더 */}
      {/* 헤더 */}
      <header className="result2__header">
        <button className="result2__back-btn" onClick={() => navigate(-1)}>
          <span className="material-symbols-rounded">arrow_back</span>
        </button>

        <h1 className="result2__food-title">[ {foodName} ]</h1>
        <p className="result2__subtitle">
          {isStreaming ? "분석 중이돼지..." : "자세히 분석했돼지!"}
        </p>

        <div className="result2__header-actions">
          {/* 🆕 라운지 작성 버튼 */}
          <button
            className="result2__write-btn"
            onClick={handleWriteLounge}
            aria-label="라운지 글쓰기"
          >
            <span className="material-symbols-rounded">edit_square</span>
          </button>

          <button className="result2__share-btn" onClick={handleShare}>
            <span className="material-symbols-rounded">share</span>
          </button>
        </div>

        {foodImage && (
          <img src={foodImage} alt={foodName} className="result2__food-image" />
        )}
      </header>

      {/* 스트리밍 분석 팝업 */}
      <StreamingPopup
        isOpen={isStreaming}
        title="AI가 상세 분석 중이에요"
        stages={streamingStages}
        progress={streamProgress}
        onComplete={() => setIsStreaming(false)}
      />

      {/* 에러 표시 */}
      {streamError && (
        <div className="result2__error">
          <p>⚠️ {streamError}</p>
          <button onClick={() => startStreamingAnalysis(foodName)}>
            다시 시도
          </button>
        </div>
      )}

      {/* 분석 데이터 없음 */}
      {!isInitializing && !isStreaming && !detailedAnalysis && !streamError && (
        <div className="result2__error">
          <p>⚠️ 분석 결과를 불러오지 못했습니다.</p>
          <button onClick={() => startStreamingAnalysis(foodName)}>
            다시 시도
          </button>
        </div>
      )}

      {/* 🆕 회원가입 권유 모달 */}
      <AuthRecommendationModal
        isOpen={showAuthModal}
        onClose={() => setShowAuthModal(false)}
        onContinue={() => {
          setShowAuthModal(false);
          goToWritePage(); // 비회원 작성 허용
        }}
        onSignup={() => navigate("/signup")}
      />

      {/* 메인 컨텐츠 - 스트리밍 중에도 데이터가 있으면 표시 */}
      {detailedAnalysis && (
        <div className="result2__content" ref={containerRef}>
          {/* 인트로 섹션 */}
          <div className="result2-intro">
            <div className="result2-intro__circle-wrapper">
              {foodImage ? (
                <img
                  src={foodImage}
                  alt={foodName}
                  className="result2-intro__image"
                />
              ) : (
                <span style={{ fontSize: "60px" }}>🍽️</span>
              )}
              <h1 className="result2-intro__food-name">{foodName}</h1>
            </div>

            <p className="result2-intro__text">
              <span className="highlight">분석을 꼼꼼하게</span>
              <br />
              하나씩 확인해볼까요?
            </p>

            <div className="result2-intro__line"></div>

            <div className="result2-intro__scroll-down">
              {/* <span>Scroll Down</span> */}
              <span className="material-symbols-rounded">
                keyboard_double_arrow_down
              </span>
            </div>
          </div>

          {/* 인디케이터 (인트로 아닐 때만 표시) */}
          <div
            className="result2-stack__indicator"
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

          {/* 1-5: 카드 스택킹 섹션 (UI Layouts 레퍼런스 방식) */}
          <StackingCardsSection
            detailedAnalysis={detailedAnalysis}
            userProfile={userProfile}
            diseases={diseases}
            foodName={foodName}
            containerRef={containerRef}
          />

          {/* 6-8: 일반 스크롤 섹션 (순차적 등장 애니메이션) */}
          <div className="result2__scroll-section">
            <motion.div
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.8 }}
            >
              <SmartRecipeSection recipe={detailedAnalysis.recipe} />
            </motion.div>
            <motion.div
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 1.0 }}
            >
              <AlternativeFoodSection
                alternatives={detailedAnalysis.alternatives}
              />
            </motion.div>
            <motion.div
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 1.2 }}
            >
              <FinalAnalysisSection
                summary={detailedAnalysis.summary}
                expertAdvice={detailedAnalysis.expertAdvice}
                foodName={foodName}
                userProfile={userProfile}
                diseases={diseases}
                // medicines={medicines} // 제거
                detailedAnalysis={detailedAnalysis}
              />
            </motion.div>

            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.5, delay: 1.4 }}
              className="result2__disclaimer"
            >
              <p>
                ※ 본 결과는 식품의약품안전처 의약품 정보, 건강보험심사평가원 DUR
                정보 및 농촌진흥청 영양 성분 DB 등 국가 공공데이터 기반으로
                PigAI가 정밀하게 분석한 통합 리포트입니다. <br />
                다만, AI의 분석은 의학적 소견이나 전문적인 진단을 대체할 수
                없으므로 실제 식이 조절 및 복약 시에는 결과를 과신하기보다
                반드시 전문의나 약사 등 의료 전문가의 조언을 받으시기 바랍니다.
              </p>
            </motion.div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Result2;
