
/**
 * 음식-약물 상호작용 맵 컴포넌트
 * 
 * 약물과 음식 성분 간의 상호작용을 Matrix 형태로 시각화
 * - X축: 음식 성분
 * - Y축: 복용 중인 약물
 * - 셀: 상호작용 정보 및 위험도
 */
const FoodDrugInteractionMatrix = ({ interactions = [], foodComponents = [], medicines = [] }) => {
  if (!interactions || interactions.length === 0) {
    return (
      <div className="bg-surface-container-lowest rounded-2xl p-5 border border-outline-variant/20 mb-4">
        <div className="mb-4">
          <h3 className="text-[16px] font-extrabold text-on-surface font-headline mb-1">📋 음식-약물 상호작용 맵</h3>
          <p className="text-[13px] text-on-surface-variant">약물과 음식 성분 간의 상호작용을 시각화합니다</p>
        </div>
        <div className="flex justify-center items-center h-[200px] text-on-surface-variant text-[14px]">
          상호작용 데이터가 없습니다
        </div>
      </div>
    );
  }

  // 약물 목록 추출 (중복 제거)
  const uniqueMedicines = [...new Set(interactions
    .map(i => i.medicine_name)
    .filter(m => m))];

  // 음식 성분 목록 추출 (중복 제거)
  const uniqueFoodComponents = [...new Set(interactions
    .flatMap(i => i.food_components || i.matched_components || [])
    .filter(f => f))];

  // 상호작용 검색 함수
  const findInteraction = (medicineName, componentName) => {
    return interactions.find(i => 
      i.medicine_name === medicineName && 
      (i.food_components || i.matched_components || []).includes(componentName)
    );
  };

  // 위험도 점수 계산
  const getRiskScore = (riskLevel) => {
    switch(riskLevel) {
      case 'danger': return 3;
      case 'caution': return 2;
      case 'safe': return 1;
      default: return 0;
    }
  };

  // 위험도별 색상 클래스
  const getRiskClass = (riskLevel) => {
    switch(riskLevel) {
      case 'danger': return 'danger';
      case 'caution': return 'caution';
      case 'safe': return 'safe';
      default: return 'none';
    }
  };

  return (
    <div className="bg-surface-container-lowest rounded-2xl p-5 border border-outline-variant/20 mb-4">
      <div className="mb-4">
        <h3 className="text-[16px] font-extrabold text-on-surface font-headline mb-1">📋 음식-약물 상호작용 맵</h3>
        <p className="text-[13px] text-on-surface-variant">
          약물({uniqueMedicines.length}) × 성분({uniqueFoodComponents.length}) = 
          총 {uniqueMedicines.length * uniqueFoodComponents.length}가지 조합
        </p>
      </div>

      {/* 범례 */}
      <div className="flex flex-wrap gap-4 mb-4 bg-surface-container p-3 rounded-xl">
        <div className="flex items-center gap-2 text-[12px] text-on-surface">
          <span className="w-3 h-3 rounded-full bg-error"></span>
          <span>위험 (복용 금지)</span>
        </div>
        <div className="flex items-center gap-2 text-[12px] text-on-surface">
          <span className="w-3 h-3 rounded-full bg-[#ffa726]"></span>
          <span>주의 (의사 상담)</span>
        </div>
        <div className="flex items-center gap-2 text-[12px] text-on-surface">
          <span className="w-3 h-3 rounded-full bg-tertiary-fixed"></span>
          <span>안전 (문제없음)</span>
        </div>
        <div className="flex items-center gap-2 text-[12px] text-on-surface">
          <span className="w-3 h-3 rounded-full bg-surface-variant"></span>
          <span>정보없음</span>
        </div>
      </div>

      {/* Matrix 테이블 */}
      <div className="overflow-x-auto mb-5 rounded-xl border border-outline-variant/20 custom-scrollbar">
        <table className="w-full border-collapse min-w-[600px] align-middle">
          <thead>
            <tr>
              <th className="p-3 bg-surface-container border-b border-r border-outline-variant/20 sticky left-0 z-10 text-[12px] font-bold text-on-surface-variant text-center whitespace-nowrap">약물 / 성분</th>
              {uniqueFoodComponents.map((component, idx) => (
                <th key={idx} className="p-3 bg-surface border-b border-outline-variant/20 text-center min-w-[80px]">
                  <div className="text-[12px] font-bold text-on-surface-variant whitespace-nowrap">{component}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {uniqueMedicines.map((medicine, medIdx) => (
              <tr key={medIdx}>
                <td className="p-3 bg-surface border-b border-r border-outline-variant/20 sticky left-0 z-10 font-bold text-center">
                  <div className="text-[13px] text-on-surface whitespace-nowrap">{medicine}</div>
                </td>
                {uniqueFoodComponents.map((component, compIdx) => {
                  const interaction = findInteraction(medicine, component);
                  const riskLevel = interaction?.risk_level || 'none';
                  const riskClass = getRiskClass(riskLevel);
                  
                  return (
                    <td 
                      key={compIdx}
                      className={`p-2 border-b border-r border-outline-variant/10 text-center transition-colors cursor-help hover:bg-surface-variant/50 hover:brightness-95 ${
                        riskClass === 'danger' ? 'bg-error-container/30' :
                        riskClass === 'caution' ? 'bg-[#FFF9C4]/30' :
                        riskClass === 'safe' ? 'bg-tertiary-container/30' : 'bg-surface/30'
                      }`}
                      title={interaction?.description || '상호작용 정보 없음'}
                    >
                      <div className="text-lg">
                        {riskLevel === 'danger' && '⛔'}
                        {riskLevel === 'caution' && '⚠️'}
                        {riskLevel === 'safe' && '✅'}
                        {riskLevel === 'none' && '—'}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* 상세 정보 섹션 */}
      {interactions.some(i => i.risk_level === 'danger' || i.risk_level === 'caution') && (
        <div className="bg-error-container/20 rounded-xl p-4 mb-4 border border-error/10">
          <h4 className="text-[14px] font-bold text-error mb-3">⚠️ 주의가 필요한 조합</h4>
          <div className="flex flex-col gap-3">
            {interactions
              .filter(i => i.risk_level === 'danger' || i.risk_level === 'caution')
              .map((interaction, idx) => (
                <div key={idx} className={`bg-surface rounded-xl p-4 border ${interaction.risk_level === 'danger' ? 'border-error/30' : 'border-[#ffa726]/30'}`}>
                  <div className="flex items-center gap-2 mb-2 flex-wrap text-[14px] font-bold">
                    <span className="">
                      {interaction.risk_level === 'danger' ? '⛔' : '⚠️'}
                    </span>
                    <span className="text-on-surface">
                      {Array.isArray(interaction.medicines) 
                        ? interaction.medicines.join(', ') 
                        : interaction.medicines}
                    </span>
                    <span className="text-on-surface-variant">+</span>
                    <span className="text-primary">
                      {Array.isArray(interaction.food_components) 
                        ? interaction.food_components.join(', ') 
                        : interaction.food_components}
                    </span>
                  </div>
                  {interaction.description && (
                    <p className="text-[13px] text-on-surface-variant leading-relaxed m-0 mb-2 whitespace-pre-line">
                      {interaction.description}
                    </p>
                  )}
                  {interaction.recommendation && (
                    <p className="text-[13px] font-bold text-on-surface m-0 bg-surface-container-lowest p-2 rounded-lg">
                      💡 {interaction.recommendation}
                    </p>
                  )}
                </div>
              ))}
          </div>
        </div>
      )}

      {/* 사용 방법 */}
      <div className="bg-surface-container rounded-xl p-4">
        <p className="text-[13px] font-bold text-on-surface-variant mb-2">📌 사용 방법</p>
        <ul className="list-disc pl-5 text-[12px] text-on-surface-variant leading-relaxed space-y-1">
          <li>행(세로): 복용 중인 약물</li>
          <li>열(가로): 음식에 포함된 성분</li>
          <li>교차점: 약물과 성분 간의 상호작용</li>
          <li>⛔ = 위험 (복용 금지), ⚠️ = 주의 (의사 상담), ✅ = 안전 (문제없음)</li>
        </ul>
      </div>
    </div>
  );
};

export default FoodDrugInteractionMatrix;
