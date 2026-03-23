
/**
 * 약물 성분별 위험도 카드 컴포넌트
 * 
 * 약물의 주요 성분과 각 성분이 음식과의 상호작용으로 인한 위험도를 표시
 */
const MedicineComponentRiskCard = ({ medicine = {}, components = [], interactions = [] }) => {
  if (!components || components.length === 0) {
    return (
      <div className="bg-surface-container-lowest rounded-2xl p-5 border border-outline-variant/20 mb-4">
        <div className="flex items-center justify-between mb-4">
          <h4 className="text-[16px] font-extrabold text-on-surface font-headline">{medicine.name}</h4>
          <span className="px-2 py-0.5 rounded-full text-[12px] font-bold bg-surface-variant text-on-surface-variant">성분 정보 없음</span>
        </div>
      </div>
    );
  }

  // 각 성분별 최대 위험도 계산
  const getComponentRisk = (componentName) => {
    const componentInteractions = interactions.filter(i => 
      i.food_components?.includes(componentName) &&
      i.medicines?.includes(medicine.name)
    );

    if (componentInteractions.length === 0) return null;

    // 가장 높은 위험도 찾기
    const riskLevels = componentInteractions.map(i => i.risk_level);
    if (riskLevels.includes('danger')) return 'danger';
    if (riskLevels.includes('caution')) return 'caution';
    if (riskLevels.includes('safe')) return 'safe';
    return null;
  };

  // 성분별 상호작용 정보 가져오기
  const getComponentInteractions = (componentName) => {
    return interactions.filter(i => 
      i.food_components?.includes(componentName) &&
      i.medicines?.includes(medicine.name)
    );
  };

  const componentRisks = components
    .map(comp => ({
      name: comp,
      risk: getComponentRisk(comp),
      interactions: getComponentInteractions(comp)
    }))
    .sort((a, b) => {
      const riskOrder = { danger: 3, caution: 2, safe: 1, null: 0 };
      return (riskOrder[b.risk] || 0) - (riskOrder[a.risk] || 0);
    });

  const hasDanger = componentRisks.some(c => c.risk === 'danger');
  const hasCaution = componentRisks.some(c => c.risk === 'caution');

  return (
    <div className="bg-surface-container-lowest rounded-2xl p-5 border border-outline-variant/20 mb-4">
      <div className="flex items-center justify-between mb-4">
        <h4 className="text-[16px] font-extrabold text-on-surface font-headline">{medicine.name}</h4>
        <div className="flex items-center gap-2">
          {hasDanger && (
            <span className="px-2 py-0.5 rounded-full text-[12px] font-bold bg-error-container text-on-error-container">
              위험 성분 포함
            </span>
          )}
          {hasCaution && (
            <span className="px-2 py-0.5 rounded-full text-[12px] font-bold bg-[#FFF9C4] text-[#7c6000]">
              주의 성분 포함
            </span>
          )}
          {!hasDanger && !hasCaution && (
            <span className="px-2 py-0.5 rounded-full text-[12px] font-bold bg-tertiary-fixed/50 text-on-surface">
              안전
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-3">
        {componentRisks.map((component, idx) => {
          const riskColor = component.risk === 'danger' ? 'bg-error-container/30 border-error/20' :
                            component.risk === 'caution' ? 'bg-[#FFF9C4]/30 border-[#7c6000]/20' :
                            'bg-surface border-outline-variant/20';
          const labelColor = component.risk === 'danger' ? 'bg-error text-on-error' :
                             component.risk === 'caution' ? 'bg-[#ffa726] text-white' : '';
          return (
            <div key={idx} className={`rounded-xl p-4 border ${riskColor}`}>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <span className="text-xl">
                    {component.risk === 'danger' && '⛔'}
                    {component.risk === 'caution' && '⚠️'}
                    {component.risk === 'safe' && '✅'}
                    {!component.risk && '—'}
                  </span>
                  <span className="text-[15px] font-bold text-on-surface">{component.name}</span>
                </div>
                {component.risk && component.risk !== 'safe' && (
                  <span className={`px-2 py-0.5 rounded-full text-[12px] font-bold ${labelColor}`}>
                    {component.risk === 'danger' ? '위험' : '주의'}
                  </span>
                )}
              </div>

              {component.interactions && component.interactions.length > 0 && (
                <div className="flex flex-col gap-2 mt-2 pt-2 border-t border-outline-variant/20">
                  {component.interactions.map((interaction, intIdx) => (
                    <div key={intIdx} className="text-[13px] text-on-surface-variant flex flex-col gap-1">
                      {interaction.description && <p>{interaction.description}</p>}
                      {interaction.recommendation && (
                        <p className="font-bold text-secondary">💡 {interaction.recommendation}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default MedicineComponentRiskCard;
