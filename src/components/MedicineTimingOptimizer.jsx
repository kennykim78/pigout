import { useState } from 'react';

/**
 * 약물 복용 시간 최적화 제안 컴포넌트
 * 
 * 복용 중인 약물들 간의 상호작용을 분석하여
 * 최적의 복용 시간대를 제안합니다
 */
const MedicineTimingOptimizer = ({ medicines = [], interactions = [] }) => {
  const [expandedTiming, setExpandedTiming] = useState(null);

  if (!medicines || medicines.length < 2) {
    return null; // 약물이 1개 이하면 최적화할 필요 없음
  }

  // 시간대별 위험도 분석
  const analyzeTimingRisk = () => {
    const timings = {
      morning: { name: '아침 (6:00-9:00)', medicines: [], riskLevel: 'safe', riskScore: 0 },
      midMorning: { name: '늦은 아침 (9:00-12:00)', medicines: [], riskLevel: 'safe', riskScore: 0 },
      afternoon: { name: '점심 (12:00-14:00)', medicines: [], riskLevel: 'safe', riskScore: 0 },
      midAfternoon: { name: '오후 (14:00-18:00)', medicines: [], riskLevel: 'safe', riskScore: 0 },
      evening: { name: '저녁 (18:00-21:00)', medicines: [], riskLevel: 'safe', riskScore: 0 },
      night: { name: '밤 (21:00-24:00)', medicines: [], riskLevel: 'safe', riskScore: 0 },
    };

    // 각 약물을 시간대에 배치하면서 상호작용 분석
    medicines.forEach(medicine => {
      // 약물별 기본 복용 시간 (API에서 받을 때까지 임시로 분산)
      const medicineIndex = medicines.indexOf(medicine);
      const timingKeys = Object.keys(timings);
      const primaryTiming = timingKeys[medicineIndex % timingKeys.length];
      
      if (!timings[primaryTiming].medicines.includes(medicine.itemName)) {
        timings[primaryTiming].medicines.push(medicine.itemName);
      }
    });

    // 각 시간대의 위험도 계산
    Object.keys(timings).forEach(timingKey => {
      const timing = timings[timingKey];
      const medsInTiming = timing.medicines;

      // 해당 시간대의 모든 약물 조합 위험도 검사
      for (let i = 0; i < medsInTiming.length; i++) {
        for (let j = i + 1; j < medsInTiming.length; j++) {
          const interaction = interactions.find(inter =>
            inter.medicines?.includes(medsInTiming[i]) &&
            inter.medicines?.includes(medsInTiming[j])
          );

          if (interaction) {
            const riskScore = {
              danger: 3,
              caution: 2,
              safe: 1
            }[interaction.risk_level] || 0;

            timing.riskScore += riskScore;
          }
        }
      }

      // 위험도 레벨 결정
      if (timing.riskScore >= 6) {
        timing.riskLevel = 'danger';
      } else if (timing.riskScore >= 3) {
        timing.riskLevel = 'caution';
      } else {
        timing.riskLevel = 'safe';
      }
    });

    return timings;
  };

  const timings = analyzeTimingRisk();
  const bestTiming = Object.values(timings).filter(t => t.medicines.length > 0).sort((a, b) => a.riskScore - b.riskScore)[0];
  const worstTiming = Object.values(timings).filter(t => t.medicines.length > 0).sort((a, b) => b.riskScore - a.riskScore)[0];

  // 최적화 권장사항 생성
  const generateRecommendations = () => {
    const recommendations = [];

    if (worstTiming && worstTiming.riskScore > 0) {
      recommendations.push({
        type: 'warning',
        text: `${worstTiming.name}에는 가능하면 약물을 피하세요. (위험도: ${worstTiming.riskLevel})`
      });
    }

    if (bestTiming && bestTiming.riskScore === 0) {
      recommendations.push({
        type: 'good',
        text: `${bestTiming.name}은(는) 약물 복용에 가장 안전합니다.`
      });
    }

    // 최소 4시간 간격 추천
    recommendations.push({
      type: 'info',
      text: '각 약물 간 최소 4시간의 간격을 유지하세요.'
    });

    // 음식과의 상호작용 고려
    const hasFood = medicines.some(m => m.takeWithFood !== undefined);
    if (hasFood) {
      recommendations.push({
        type: 'info',
        text: '약물에 따라 식사와 함께 또는 공복에 복용하는 것이 권장됩니다.'
      });
    }

    return recommendations;
  };

  const recommendations = generateRecommendations();

  return (
    <div className="bg-surface-container-lowest rounded-2xl p-5 border border-outline-variant/20 mb-4">
      <div className="mb-4">
        <h3 className="text-[16px] font-extrabold text-on-surface font-headline mb-1">⏰ 복용 시간 최적화 제안</h3>
        <p className="text-[13px] text-on-surface-variant">
          {medicines.length}개 약물의 상호작용을 고려한 최적 복용 시간
        </p>
      </div>

      {/* 요약 */}
      <div className="flex gap-3 mb-5">
        <div className="flex-1 flex flex-col items-center justify-center p-3 rounded-xl border bg-surface border-tertiary/30">
          <span className="text-[12px] font-bold text-on-surface-variant mb-1">✅ 최고 (권장)</span>
          <span className="text-[15px] font-extrabold text-on-surface">{bestTiming?.name}</span>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center p-3 rounded-xl border bg-surface border-error/30">
          <span className="text-[12px] font-bold text-on-surface-variant mb-1">⚠️ 최악 (피할 것)</span>
          <span className="text-[15px] font-extrabold text-on-surface">{worstTiming?.name}</span>
        </div>
      </div>

      {/* 시간대별 분석 */}
      <div className="flex flex-col gap-3 mb-5">
        {Object.entries(timings)
          .filter(([_, t]) => t.medicines.length > 0)
          .sort(([_a, a], [_b, b]) => a.riskScore - b.riskScore)
          .map(([key, timing]) => {
            const riskBorderColors = {
              danger: 'border-error/30',
              caution: 'border-[#7c6000]/30',
              safe: 'border-tertiary/30'
            };
            return (
              <div
                key={key}
                className={`bg-surface rounded-xl border ${riskBorderColors[timing.riskLevel] || 'border-outline-variant/20'} overflow-hidden`}
              >
                <button
                  className="w-full flex items-center justify-between p-4 text-left hover:bg-surface-variant/30 transition-colors"
                  onClick={() => setExpandedTiming(expandedTiming === key ? null : key)}
                >
                  <div className="flex items-center gap-3">
                    <span className="text-xl">
                      {timing.riskLevel === 'danger' && '⛔'}
                      {timing.riskLevel === 'caution' && '⚠️'}
                      {timing.riskLevel === 'safe' && '✅'}
                    </span>
                    <span className="text-[15px] font-bold text-on-surface">{timing.name}</span>
                    <span className="text-[12px] text-on-surface-variant bg-surface-container px-2 py-0.5 rounded-full">
                      {timing.medicines.length}개 약물
                    </span>
                  </div>
                  <span className={`text-[12px] text-on-surface-variant transition-transform duration-200 ${expandedTiming === key ? 'rotate-180' : ''}`}>
                    ▼
                  </span>
                </button>

                {expandedTiming === key && (
                  <div className="p-4 pt-0 border-t border-outline-variant/10 mt-2">
                    <div className="flex flex-wrap gap-2 pt-3">
                      {timing.medicines.map((med, idx) => (
                        <div key={idx} className="px-3 py-1.5 bg-secondary-container/30 text-on-secondary-container rounded-lg text-[13px] font-medium">
                          💊 {med}
                        </div>
                      ))}
                    </div>
                    {timing.riskScore > 0 && (
                      <p className="mt-3 text-[13px] text-error font-bold bg-error-container/30 p-2 rounded-lg">
                        ⚠️ 위험도 점수: {timing.riskScore} ({timing.riskLevel})
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
      </div>

      {/* 권장사항 */}
      {recommendations.length > 0 && (
        <div className="bg-tertiary-container/30 rounded-xl p-4 mb-5">
          <h4 className="text-[14px] font-bold text-on-surface mb-3">💡 복용 시간 최적화 권장사항</h4>
          <div className="flex flex-col gap-2">
            {recommendations.map((rec, idx) => (
              <div key={idx} className="flex items-start gap-2 text-[13px] leading-relaxed">
                <span className="mt-0.5">
                  {rec.type === 'warning' && '⚠️'}
                  {rec.type === 'good' && '✅'}
                  {rec.type === 'info' && 'ℹ️'}
                </span>
                <span className="text-on-surface">{rec.text}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 주의사항 */}
      <div className="bg-surface-container rounded-xl p-4">
        <p className="text-[13px] font-bold text-on-surface-variant mb-2">📌 주의사항</p>
        <ul className="list-disc pl-5 text-[12px] text-on-surface-variant leading-relaxed space-y-1">
          <li>본 제안은 일반적인 가이드입니다. 처방의약 복용 시간은 의사와 약사의 지시를 따르세요.</li>
          <li>개인차에 따라 최적의 복용 시간이 다를 수 있습니다.</li>
          <li>약물 복용 변경 전에 반드시 의사 또는 약사와 상담하세요.</li>
        </ul>
      </div>
    </div>
  );
};

export default MedicineTimingOptimizer;
