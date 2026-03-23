
/**
 * 용량 기반 위험도 차등화 컴포넌트
 * 
 * 약물의 복용량에 따라 상호작용 위험도를 차등화하여 표시
 * - 고용량: 위험도 증가
 * - 저용량: 위험도 감소
 * - 표준용량: 기본 위험도
 */
const DosageBasedRiskAnalyzer = ({ medicines = [], interactions = [] }) => {
  if (!medicines || medicines.length === 0) {
    return null;
  }

  // 용량 단위 정규화 (mg 기준)
  const normalizeDosage = (dosage) => {
    if (!dosage) return null;
    
    const dosageStr = String(dosage).toLowerCase();
    
    // mg 추출
    const mgMatch = dosageStr.match(/(\d+(?:\.\d+)?)\s*mg/);
    if (mgMatch) {
      return parseFloat(mgMatch[1]);
    }
    
    // g 추출 (g -> mg 변환)
    const gMatch = dosageStr.match(/(\d+(?:\.\d+)?)\s*g/);
    if (gMatch) {
      return parseFloat(gMatch[1]) * 1000;
    }
    
    // μg 추출 (μg -> mg 변환)
    const ugMatch = dosageStr.match(/(\d+(?:\.\d+)?)\s*[μu]g/);
    if (ugMatch) {
      return parseFloat(ugMatch[1]) / 1000;
    }
    
    return null;
  };

  // 용량 등급 계산 (저/표준/고)
  const getDosageLevel = (medicine) => {
    const dosage = normalizeDosage(medicine.dosage || medicine.efcyQesitm);
    
    if (!dosage) return 'unknown';
    
    // 일반적인 용량 기준 (약물별로 다를 수 있음)
    // 실제로는 백엔드 API에서 약물별 표준용량을 가져와야 함
    if (dosage < 50) return 'low';
    if (dosage <= 500) return 'standard';
    return 'high';
  };

  // 용량 기반 위험도 계수 계산
  const getDosageRiskMultiplier = (dosageLevel) => {
    switch(dosageLevel) {
      case 'low': return 0.7; // 저용량은 위험도 30% 감소
      case 'standard': return 1.0; // 표준용량은 기본
      case 'high': return 1.5; // 고용량은 위험도 50% 증가
      default: return 1.0;
    }
  };

  // 용량별 위험도 분석
  const analyzeDosageRisks = () => {
    return medicines.map(medicine => {
      const dosageLevel = getDosageLevel(medicine);
      const dosage = normalizeDosage(medicine.dosage || medicine.efcyQesitm);
      const multiplier = getDosageRiskMultiplier(dosageLevel);

      // 해당 약물과 관련된 상호작용 찾기
      const relatedInteractions = interactions.filter(i => 
        i.medicines?.includes(medicine.itemName || medicine.name)
      );

      // 기본 위험도 점수 계산
      let baseRiskScore = 0;
      relatedInteractions.forEach(interaction => {
        if (interaction.risk_level === 'danger') baseRiskScore += 3;
        else if (interaction.risk_level === 'caution') baseRiskScore += 2;
        else if (interaction.risk_level === 'safe') baseRiskScore += 1;
      });

      // 용량 기반 조정된 위험도
      const adjustedRiskScore = baseRiskScore * multiplier;

      // 최종 위험도 레벨 결정
      let finalRiskLevel = 'safe';
      if (adjustedRiskScore >= 6) finalRiskLevel = 'danger';
      else if (adjustedRiskScore >= 3) finalRiskLevel = 'caution';

      return {
        medicine,
        dosage,
        dosageLevel,
        multiplier,
        baseRiskScore,
        adjustedRiskScore,
        finalRiskLevel,
        relatedInteractions
      };
    }).sort((a, b) => b.adjustedRiskScore - a.adjustedRiskScore);
  };

  const dosageRisks = analyzeDosageRisks();
  const hasHighRisk = dosageRisks.some(r => r.finalRiskLevel === 'danger');
  const hasCautionRisk = dosageRisks.some(r => r.finalRiskLevel === 'caution');

  return (
    <div className="bg-surface-container-lowest rounded-2xl p-5 border border-outline-variant/20 mb-4">
      <div className="mb-4">
        <h3 className="text-[16px] font-extrabold text-on-surface font-headline mb-1">💊 용량 기반 위험도 분석</h3>
        <p className="text-[13px] text-on-surface-variant">
          복용량에 따라 상호작용 위험도가 달라집니다
        </p>
      </div>

      {/* 전체 요약 */}
      <div className="flex flex-col gap-3 mb-5">
        <div className="flex gap-3">
          <div className="flex-1 flex flex-col items-center justify-center p-3 rounded-xl border bg-surface border-outline-variant/20">
            <span className="text-[12px] text-on-surface-variant mb-1">총 약물</span>
            <span className="text-[18px] font-extrabold text-on-surface">{dosageRisks.length}개</span>
          </div>
          <div className="flex-1 flex flex-col items-center justify-center p-3 rounded-xl border bg-surface border-outline-variant/20">
            <span className="text-[12px] text-on-surface-variant mb-1">고위험</span>
            <span className="text-[18px] font-extrabold text-error">
              {dosageRisks.filter(r => r.finalRiskLevel === 'danger').length}개
            </span>
          </div>
          <div className="flex-1 flex flex-col items-center justify-center p-3 rounded-xl border bg-surface border-outline-variant/20">
            <span className="text-[12px] text-on-surface-variant mb-1">주의</span>
            <span className="text-[18px] font-extrabold text-[#ffa726]">
              {dosageRisks.filter(r => r.finalRiskLevel === 'caution').length}개
            </span>
          </div>
        </div>

        {(hasHighRisk || hasCautionRisk) && (
          <div className="mt-2 flex flex-col gap-2">
            {hasHighRisk && (
              <p className="text-[13px] font-bold px-4 py-2 rounded-xl bg-error-container text-on-error-container">
                ⛔ 고용량 위험 약물이 있습니다. 의사와 상담하세요.
              </p>
            )}
            {hasCautionRisk && !hasHighRisk && (
              <p className="text-[13px] font-bold px-4 py-2 rounded-xl bg-[#FFF9C4] text-[#7c6000]">
                ⚠️ 주의가 필요한 약물이 있습니다.
              </p>
            )}
          </div>
        )}
      </div>

      {/* 약물별 용량 분석 */}
      <div className="flex flex-col gap-3 mb-5">
        {dosageRisks.map((risk, idx) => {
          const riskBorderColors = {
            danger: 'border-error/30',
            caution: 'border-[#7c6000]/30',
            safe: 'border-outline-variant/20'
          };
          return (
            <div 
              key={idx}
              className={`bg-surface rounded-xl border ${riskBorderColors[risk.finalRiskLevel]} overflow-hidden p-4`}
            >
              <div className="flex items-center justify-between mb-4 pb-3 border-b border-outline-variant/10">
                <div className="flex items-center gap-2">
                  <h4 className="text-[15px] font-bold text-on-surface m-0">
                    {risk.medicine.itemName || risk.medicine.name}
                  </h4>
                  <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                    risk.dosageLevel === 'low' ? 'bg-secondary/10 text-secondary' :
                    risk.dosageLevel === 'standard' ? 'bg-tertiary-container/50 text-on-tertiary-container' :
                    risk.dosageLevel === 'high' ? 'bg-error-container/50 text-error' :
                    'bg-surface-variant text-on-surface-variant'
                  }`}>
                    {risk.dosageLevel === 'low' && '저용량'}
                    {risk.dosageLevel === 'standard' && '표준'}
                    {risk.dosageLevel === 'high' && '고용량'}
                    {risk.dosageLevel === 'unknown' && '정보없음'}
                  </span>
                </div>
                <span className={`text-[12px] font-bold px-2 py-1 rounded-lg ${
                  risk.finalRiskLevel === 'danger' ? 'bg-error-container text-on-error-container' :
                  risk.finalRiskLevel === 'caution' ? 'bg-[#FFF9C4] text-[#7c6000]' :
                  'bg-tertiary-fixed/50 text-on-surface'
                }`}>
                  {risk.finalRiskLevel === 'danger' && '⛔ 위험'}
                  {risk.finalRiskLevel === 'caution' && '⚠️ 주의'}
                  {risk.finalRiskLevel === 'safe' && '✅ 안전'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-y-2 gap-x-4 mb-4 bg-surface-container-lowest p-3 rounded-xl">
                {risk.dosage && (
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="text-on-surface-variant">복용량:</span>
                    <span className="font-medium text-on-surface">{risk.dosage.toFixed(2)} mg</span>
                  </div>
                )}

                <div className="flex items-center justify-between text-[13px]">
                  <span className="text-on-surface-variant">기본 위험도:</span>
                  <span className="font-medium text-on-surface">{risk.baseRiskScore.toFixed(1)}</span>
                </div>

                <div className="flex items-center justify-between text-[13px]">
                  <span className="text-on-surface-variant">용량 계수:</span>
                  <span className="font-medium text-on-surface">×{risk.multiplier}</span>
                </div>

                <div className="flex items-center justify-between text-[13px] font-bold">
                  <span className="text-on-surface-variant">조정 위험도:</span>
                  <span className={`${
                    risk.finalRiskLevel === 'danger' ? 'text-error' :
                    risk.finalRiskLevel === 'caution' ? 'text-[#ffa726]' : 'text-on-surface'
                  }`}>
                    {risk.adjustedRiskScore.toFixed(1)}
                  </span>
                </div>
              </div>

              {risk.relatedInteractions.length > 0 && (
                <div>
                  <p className="text-[13px] font-bold text-on-surface mb-2 mt-4 border-t border-outline-variant/10 pt-3">
                    관련 상호작용 ({risk.relatedInteractions.length}개):
                  </p>
                  <ul className="flex flex-col gap-2 list-none p-0 m-0">
                    {risk.relatedInteractions.slice(0, 3).map((interaction, intIdx) => (
                      <li key={intIdx} className="flex items-start gap-2 text-[12px] bg-surface-container-lowest p-2 rounded-lg border border-outline-variant/20">
                        <span className="mt-0.5">
                          {interaction.risk_level === 'danger' ? '⛔' : interaction.risk_level === 'caution' ? '⚠️' : '✅'}
                        </span>
                        <span className="text-on-surface-variant leading-relaxed">
                          {interaction.description?.substring(0, 80)}...
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* 안내 사항 */}
      <div className="bg-surface-container rounded-xl p-4 mb-4">
        <h4 className="text-[13px] font-bold text-on-surface-variant mb-2">📋 용량별 위험도 이해하기</h4>
        <div className="flex flex-col gap-1.5">
          <div className="text-[12px] leading-relaxed flex gap-2">
            <span className="font-bold text-on-surface flex-shrink-0 w-24">저용량 (×0.7):</span>
            <span className="text-on-surface-variant">위험도 30% 감소, 부작용 가능성 낮음</span>
          </div>
          <div className="text-[12px] leading-relaxed flex gap-2">
            <span className="font-bold text-on-surface flex-shrink-0 w-24">표준용량 (×1.0):</span>
            <span className="text-on-surface-variant">일반적인 위험도, 권장 복용량</span>
          </div>
          <div className="text-[12px] leading-relaxed flex gap-2">
            <span className="font-bold text-on-surface flex-shrink-0 w-24">고용량 (×1.5):</span>
            <span className="text-on-surface-variant">위험도 50% 증가, 주의 필요</span>
          </div>
        </div>
      </div>

      {/* 주의사항 */}
      <div className="bg-error-container/20 rounded-xl p-4 border border-error/10">
        <p className="text-[13px] font-bold text-error mb-2">⚠️ 중요 안내</p>
        <ul className="list-disc pl-5 text-[12px] text-on-surface-variant leading-relaxed space-y-1">
          <li>본 분석은 참고용입니다. 정확한 진단은 의사와 상담하세요.</li>
          <li>복용량 조절은 반드시 의사의 지시에 따라야 합니다.</li>
          <li>자의적인 용량 변경은 위험할 수 있습니다.</li>
        </ul>
      </div>
    </div>
  );
};

export default DosageBasedRiskAnalyzer;
