import { useState, useEffect } from "react";
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from "recharts";

// 🆕 위험 성분 게이지 바 차트 (레이더 대체)
export const RiskFactorGaugeChart = ({ riskFactors, riskFactorNotes }) => {
  if (!riskFactors || Object.keys(riskFactors).length === 0) return null;

  const [showSafe, setShowSafe] = useState(false);

  const riskLabels = {
    alcohol: "알코올",
    highSodium: "나트륨",
    highPotassium: "칼륨",
    caffeine: "카페인",
    citrus: "감귤류",
    grapefruit: "자몽",
    dairy: "유제품",
    highFat: "지방",
    vitaminK: "비타민K",
    tyramine: "티라민",
    highSugar: "당류",
    highCholesterol: "콜레스테롤",
  };

  const riskIcons = {
    alcohol: "🍺",
    highSodium: "🧂",
    highPotassium: "🍌",
    caffeine: "☕",
    citrus: "🍊",
    grapefruit: "🍊",
    dairy: "🥛",
    highFat: "🥓",
    vitaminK: "🥬",
    tyramine: "🧀",
    highSugar: "🍬",
    highCholesterol: "🥚",
  };

  // 검출된 위험 성분과 안전한 성분 분리
  const detectedFactors = Object.entries(riskFactors)
    .filter(([key, value]) => value && riskLabels[key])
    .map(([key]) => ({
      key,
      label: riskLabels[key],
      icon: riskIcons[key] || "⚠️",
      note: riskFactorNotes?.[key] || "주의가 필요합니다",
    }));

  const safeFactors = Object.entries(riskFactors)
    .filter(([key, value]) => !value && riskLabels[key])
    .map(([key]) => ({
      key,
      label: riskLabels[key],
      icon: riskIcons[key] || "✅",
    }));

  return (
    <div className="bg-surface-container-lowest rounded-2xl p-5 border border-outline-variant/20">
      <h4 className="text-[16px] font-extrabold text-on-surface font-headline flex items-center gap-2 mb-4">
        <span>🔬</span>
        위험 성분 분석
      </h4>

      <div className="flex flex-col gap-4">
        {detectedFactors.length > 0 ? (
          <div>
            <p className="text-[13px] font-bold text-error mb-3">⚠️ 주의 성분</p>
            <div className="flex flex-col gap-3">
              {detectedFactors.map((factor) => (
                <div key={factor.key} className="bg-error-container/50 rounded-xl p-4 border border-error/20">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xl">{factor.icon}</span>
                      <span className="text-[15px] font-bold text-on-surface">{factor.label}</span>
                    </div>
                    <span className="px-2 py-0.5 bg-error text-on-error rounded-full text-[12px] font-bold">검출</span>
                  </div>
                  <div className="w-full bg-surface-container rounded-full h-1.5 mb-2">
                    <div className="bg-error h-1.5 rounded-full" style={{ width: "100%" }} />
                  </div>
                  <p className="text-[13px] text-on-surface-variant">{factor.note}</p>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-3 p-4 bg-tertiary-fixed/30 rounded-xl">
            <span className="text-2xl">✅</span>
            <span className="text-[15px] font-bold text-on-surface">위험 성분이 검출되지 않았습니다</span>
          </div>
        )}

        {safeFactors.length > 0 && (
          <div>
            <button
              className="flex items-center justify-between w-full text-[14px] font-bold text-on-surface-variant py-2 hover:text-on-surface transition-colors"
              onClick={() => setShowSafe(!showSafe)}
            >
              <span>✅ 안전 성분 {safeFactors.length}개 {showSafe ? "숨기기" : "더보기"}</span>
              <span className={`transition-transform duration-200 ${showSafe ? "rotate-180" : ""}`}>▼</span>
            </button>
            {showSafe && (
              <div className="flex flex-wrap gap-2 mt-2">
                {safeFactors.map((factor) => (
                  <span key={factor.key} className="px-3 py-1.5 bg-tertiary-fixed/50 text-on-surface rounded-full text-[13px] font-medium">
                    {factor.icon} {factor.label}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

// 🆕 약물 상호작용 도넛 차트 (개선된 버전)
export const DrugInteractionDonutChart = ({ interactions }) => {
  if (!interactions || interactions.length === 0) return null;

  const dangerCount = interactions.filter(
    (d) => d.risk_level === "danger"
  ).length;
  const cautionCount = interactions.filter(
    (d) => d.risk_level === "caution"
  ).length;
  const safeCount = interactions.filter((d) => d.risk_level === "safe").length;

  const data = [
    { name: "위험", value: dangerCount, color: "#ef5350" },
    { name: "주의", value: cautionCount, color: "#ffa726" },
    { name: "안전", value: safeCount, color: "#66bb6a" },
  ].filter((item) => item.value > 0);

  if (data.length === 0) return null;

  const totalDrugs = interactions.length;

  // 전체 안전도 계산
  const safetyLevel =
    dangerCount > 0 ? "danger" : cautionCount > 0 ? "caution" : "safe";
  const safetyText =
    dangerCount > 0 ? "주의 필요" : cautionCount > 0 ? "양호" : "안전";

  return (
    <div className="bg-surface-container-lowest rounded-2xl p-5 border border-outline-variant/20">
      <h4 className="text-[16px] font-extrabold text-on-surface font-headline flex items-center gap-2 mb-4">
        <span>💊</span>
        약물 상호작용 현황
      </h4>
      <div className="flex items-center gap-6">
        <div className="relative">
          <ResponsiveContainer width={160} height={160}>
            <PieChart>
              <Pie data={data} cx="50%" cy="50%" innerRadius={45} outerRadius={70} paddingAngle={3} dataKey="value">
                {data.map((entry, index) => (<Cell key={`cell-${index}`} fill={entry.color} />))}
              </Pie>
              <Tooltip formatter={(value, name) => [`${value}개`, name]} />
            </PieChart>
          </ResponsiveContainer>
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <span className="text-[22px] font-extrabold text-on-surface">{totalDrugs}</span>
            <span className="text-[11px] font-bold text-on-surface-variant">약물</span>
          </div>
        </div>
        <div className="flex flex-col gap-3">
          <span className={`text-[14px] font-bold px-3 py-1 rounded-full ${
            safetyLevel === 'danger' ? 'bg-error-container text-on-error-container' :
            safetyLevel === 'caution' ? 'bg-[#FFF9C4] text-[#7c6000]' : 'bg-tertiary-fixed/50 text-on-surface'
          }`}>
            {safetyLevel === 'danger' && '🚨'}
            {safetyLevel === 'caution' && '⚠️'}
            {safetyLevel === 'safe' && '✅'}
            {' '}{safetyText}
          </span>
          <div className="flex flex-wrap gap-2">
            {dangerCount > 0 && <span className="px-2 py-0.5 bg-error text-on-error rounded-full text-[12px] font-bold">위험 {dangerCount}</span>}
            {cautionCount > 0 && <span className="px-2 py-0.5 bg-[#ffa726] text-white rounded-full text-[12px] font-bold">주의 {cautionCount}</span>}
            {safeCount > 0 && <span className="px-2 py-0.5 bg-tertiary text-on-tertiary rounded-full text-[12px] font-bold">안전 {safeCount}</span>}
          </div>
        </div>
      </div>
    </div>
  );
};

// 🆕 영양 균형 도넛 차트 (막대 → 도넛으로 변경)
export const NutritionBalanceDonut = ({ goodPoints, badPoints, warnings }) => {
  const goodCount = goodPoints?.length || 0;
  const badCount = badPoints?.length || 0;
  const warningCount = warnings?.length || 0;

  if (goodCount === 0 && badCount === 0) return null;

  const total = goodCount + badCount + warningCount;
  const positiveRatio = Math.round((goodCount / total) * 100);

  const data = [
    { name: "좋은 점", value: goodCount, color: "#4caf50" },
    { name: "주의 점", value: badCount, color: "#ff9800" },
    { name: "경고", value: warningCount, color: "#f44336" },
  ].filter((item) => item.value > 0);

  const statusLevel =
    positiveRatio >= 70 ? "good" : positiveRatio >= 40 ? "normal" : "bad";
  const statusText =
    positiveRatio >= 70 ? "양호" : positiveRatio >= 40 ? "보통" : "주의";
  const statusIcon =
    positiveRatio >= 70 ? "😊" : positiveRatio >= 40 ? "😐" : "😟";

  return (
    <div className="bg-surface-container-lowest rounded-2xl p-5 border border-outline-variant/20">
      <h4 className="text-[16px] font-extrabold text-on-surface font-headline flex items-center gap-2 mb-4">
        <span>⚖️</span>
        분석 결과 요약
      </h4>
      <div className="flex items-center gap-6">
        <div className="relative">
          <ResponsiveContainer width={140} height={140}>
            <PieChart>
              <Pie data={data} cx="50%" cy="50%" innerRadius={40} outerRadius={60} paddingAngle={2} dataKey="value">
                {data.map((entry, index) => (<Cell key={`cell-${index}`} fill={entry.color} />))}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <span className="text-2xl">{statusIcon}</span>
            <span className="text-[14px] font-extrabold text-on-surface">{positiveRatio}%</span>
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <span className={`text-[15px] font-extrabold px-3 py-1 rounded-full ${
            statusLevel === 'good' ? 'bg-tertiary-fixed/50 text-on-surface' :
            statusLevel === 'normal' ? 'bg-[#FFF9C4] text-[#7c6000]' : 'bg-error-container text-on-error-container'
          }`}>{statusText}</span>
          <div className="flex flex-col gap-1">
            {goodCount > 0 && <span className="text-[13px] text-on-surface-variant">✅ 좋은 점 {goodCount}개</span>}
            {badCount > 0 && <span className="text-[13px] text-on-surface-variant">⚠️ 주의 점 {badCount}개</span>}
            {warningCount > 0 && <span className="text-[13px] text-on-surface-variant">🚨 경고 {warningCount}개</span>}
          </div>
        </div>
      </div>
    </div>
  );
};

// 🆕 영양소 아이콘 카드 (바 차트 → 아이콘+숫자+설명 형태로 변경)
export const NutritionIconCard = ({ nutrition, servingSize }) => {
  if (!nutrition) return null;

  const { calories, protein, carbs, fat, sodium } = nutrition;

  // 일일 권장량 대비 비율 계산
  const dailyValues = {
    calories: 2000,
    protein: 50,
    carbs: 300,
    fat: 65,
    sodium: 2000,
  };

  const nutritionData = [
    {
      name: "칼로리",
      value: calories,
      max: dailyValues.calories,
      unit: "kcal",
      icon: "🔥",
      description: "에너지원",
    },
    {
      name: "단백질",
      value: protein,
      max: dailyValues.protein,
      unit: "g",
      icon: "💪",
      description: "근육 형성",
    },
    {
      name: "탄수화물",
      value: carbs,
      max: dailyValues.carbs,
      unit: "g",
      icon: "🍚",
      description: "두뇌 활동",
    },
    {
      name: "지방",
      value: fat,
      max: dailyValues.fat,
      unit: "g",
      icon: "🥑",
      description: "필수 지방산",
    },
    {
      name: "나트륨",
      value: sodium,
      max: dailyValues.sodium,
      unit: "mg",
      icon: "🧂",
      description: "체액 균형",
    },
  ];

  // 높음/보통/낮음 레벨 계산
  const getLevel = (value, max) => {
    const percent = (value / max) * 100;
    if (percent > 30) return { level: "high", text: "높음" };
    if (percent > 15) return { level: "normal", text: "적정" };
    return { level: "low", text: "낮음" };
  };

  return (
    <div className="bg-surface-container-lowest rounded-2xl p-5 border border-outline-variant/20">
      <h4 className="text-[16px] font-extrabold text-on-surface font-headline flex items-center gap-2 mb-4">
        <span>🥗</span>
        영양 성분 정보
        {servingSize && (
          <span className="text-[13px] font-medium text-on-surface-variant ml-1">
            ({servingSize.amount}{servingSize.unit} 기준)
          </span>
        )}
      </h4>
      <div className="grid grid-cols-5 gap-2">
        {nutritionData.map((item) => {
          const levelInfo = getLevel(item.value || 0, item.max);
          const levelColor = levelInfo.level === 'high' ? 'bg-error-container text-on-error-container' :
            levelInfo.level === 'normal' ? 'bg-secondary-fixed/50 text-on-surface' : 'bg-surface-container text-on-surface-variant';
          return (
            <div key={item.name} className="flex flex-col items-center gap-1 p-3 bg-surface rounded-xl border border-outline-variant/20 text-center">
              <span className="text-2xl">{item.icon}</span>
              <span className="text-[18px] font-extrabold text-on-surface">{item.value || 0}</span>
              <span className="text-[10px] text-on-surface-variant">{item.unit}</span>
              <span className="text-[12px] font-bold text-on-surface">{item.name}</span>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${levelColor}`}>{levelInfo.text}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// 🆕 섭취 타이밍 가이드 (새로 추가)
export const TimingGuideCard = ({ timingGuide, alternatives }) => {
  if (
    (!timingGuide || timingGuide.length === 0) &&
    (!alternatives || alternatives.length === 0)
  ) {
    return null;
  }

  return (
    <div className="bg-surface-container-lowest rounded-2xl p-5 border border-outline-variant/20">
      <h4 className="text-[16px] font-extrabold text-on-surface font-headline flex items-center gap-2 mb-4">
        <span>⏰</span> 섭취 가이드
      </h4>
      <div className="flex flex-col gap-4">
        {timingGuide && timingGuide.length > 0 && (
          <div>
            <p className="text-[13px] font-bold text-on-surface-variant mb-2">💊 약물별 섭취 간격</p>
            <div className="flex flex-col gap-2">
              {timingGuide.map((item, idx) => (
                <div key={idx} className="bg-surface rounded-xl p-4 border border-outline-variant/20">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[15px] font-bold text-on-surface">{item.medication}</span>
                    <span className="text-[13px] font-bold text-secondary bg-secondary/10 px-2 py-0.5 rounded-full">{item.waitHours}시간 간격</span>
                  </div>
                  <p className="text-[13px] text-on-surface-variant">{item.reason}</p>
                </div>
              ))}
            </div>
          </div>
        )}
        {alternatives && alternatives.length > 0 && (
          <div>
            <p className="text-[13px] font-bold text-on-surface-variant mb-2">🔄 대체 음식 추천</p>
            <div className="flex flex-col gap-2">
              {alternatives.map((item, idx) => (
                <div key={idx} className="flex items-center justify-between bg-surface rounded-xl p-3 border border-outline-variant/20">
                  <span className="text-[14px] font-bold text-on-surface">{item.name}</span>
                  <span className="text-[13px] text-on-surface-variant">{item.reason}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// 🆕 적정 섭취량 카드 (새로 추가)
export const ServingSizeCard = ({ servingSize, nutrition }) => {
  if (!servingSize) return null;

  return (
    <div className="flex items-center gap-4 bg-secondary-fixed/30 rounded-2xl p-4 border border-secondary-fixed/50">
      <span className="text-3xl">🍽️</span>
      <div className="flex flex-col gap-0.5">
        <span className="text-[13px] font-bold text-on-surface-variant uppercase tracking-wider">1회 적정 섭취량</span>
        <span className="text-[22px] font-extrabold text-on-surface">{servingSize.amount}{servingSize.unit}</span>
        {servingSize.note && <span className="text-[13px] text-on-surface-variant">{servingSize.note}</span>}
      </div>
      {nutrition?.calories && (
        <div className="ml-auto text-right">
          <span className="text-[22px] font-extrabold text-secondary">{nutrition.calories}</span>
          <span className="text-[13px] text-on-surface-variant block">kcal</span>
        </div>
      )}
    </div>
  );
};

// 종합 분석 대시보드 (모든 차트 통합) - 개선 버전
export const AnalysisDashboard = ({ detailedAnalysis }) => {
  if (!detailedAnalysis) return null;

  const hasRiskFactors =
    detailedAnalysis.riskFactors &&
    Object.keys(detailedAnalysis.riskFactors).length > 0;
  const hasInteractions =
    detailedAnalysis.medicalAnalysis?.drug_food_interactions?.length > 0;
  const hasPoints =
    detailedAnalysis.goodPoints?.length > 0 ||
    detailedAnalysis.badPoints?.length > 0;
  const hasNutrition = detailedAnalysis.nutrition;
  const hasServingSize = detailedAnalysis.servingSize;

  // 최소 하나의 차트라도 표시할 데이터가 있어야 렌더링
  if (!hasRiskFactors && !hasInteractions && !hasPoints && !hasNutrition)
    return null;

  return (
    <div className="flex flex-col gap-4">
      {hasNutrition && (
        <NutritionIconCard nutrition={detailedAnalysis.nutrition} servingSize={detailedAnalysis.servingSize} />
      )}
      {(hasPoints || hasInteractions) && (
        <div className="grid grid-cols-2 gap-4">
          {hasPoints && (
            <NutritionBalanceDonut
              goodPoints={detailedAnalysis.goodPoints}
              badPoints={detailedAnalysis.badPoints}
              warnings={detailedAnalysis.warnings}
            />
          )}
          {hasInteractions && (
            <DrugInteractionDonutChart interactions={detailedAnalysis.medicalAnalysis.drug_food_interactions} />
          )}
        </div>
      )}
      {hasRiskFactors && (
        <RiskFactorGaugeChart riskFactors={detailedAnalysis.riskFactors} riskFactorNotes={detailedAnalysis.riskFactorNotes} />
      )}
    </div>
  );
};

export default AnalysisDashboard;
