import { useMemo } from 'react';

const MedicineCorrelationSummary = ({ medicines = [] }) => {
  // 상호작용 분석 결과 계산
  const correlationSummary = useMemo(() => {
    if (!medicines || medicines.length < 2) {
      return null;
    }

    // 위험한 조합 목록 (예시)
    const dangerousPairs = [
      { drug1: '아세트아미노펜', drug2: '이부프로펜' },
      { drug1: '와르파린', drug2: '아스피린' },
      { drug1: '메토프롤롤', drug2: '베라파밀' },
    ];

    // 주의가 필요한 조합 목록 (예시)
    const cautionPairs = [
      { drug1: '카페인', drug2: '알코올' },
      { drug1: '비타민K', drug2: '항응고제' },
    ];

    // 약품명 추출 (itemName 또는 name, 둘 다 지원)
    const medicineNames = medicines.map(m => (m.itemName || m.name || '')).filter(Boolean);

    // 위험한 조합 찾기
    let hasDangerousCombination = false;
    let dangerousCombo = null;
    for (const pair of dangerousPairs) {
      const has1 = medicineNames.some(name => name.includes(pair.drug1));
      const has2 = medicineNames.some(name => name.includes(pair.drug2));
      if (has1 && has2) {
        hasDangerousCombination = true;
        dangerousCombo = `${pair.drug1}과 ${pair.drug2}`;
        break;
      }
    }

    // 주의가 필요한 조합 찾기
    let hasCautionCombination = false;
    let cautionCombo = null;
    for (const pair of cautionPairs) {
      const has1 = medicineNames.some(name => name.includes(pair.drug1));
      const has2 = medicineNames.some(name => name.includes(pair.drug2));
      if (has1 && has2) {
        hasCautionCombination = true;
        cautionCombo = `${pair.drug1}과 ${pair.drug2}`;
        break;
      }
    }

    return {
      hasDangerousCombination,
      dangerousCombo,
      hasCautionCombination,
      cautionCombo,
      totalMedicines: medicines.length,
    };
  }, [medicines]);

  // 최소 2개 이상의 약품이 없으면 표시 안 함
  if (!correlationSummary) {
    return null;
  }

  const { hasDangerousCombination, dangerousCombo, hasCautionCombination, cautionCombo, totalMedicines } = correlationSummary;

  // 위험 또는 주의 조합이 없으면 표시 안 함
  if (!hasDangerousCombination && !hasCautionCombination) {
    return null;
  }

  return (
    <div className="flex flex-col gap-3 mb-4">
      {hasDangerousCombination && (
        <div className="flex items-center gap-3 p-4 rounded-xl border bg-error-container/50 border-error/20 text-on-surface">
          <span className="text-2xl">🚨</span>
          <span className="text-[14px] leading-relaxed">
            <strong>{dangerousCombo}</strong> 상호작용 주의 필요
          </span>
        </div>
      )}

      {hasCautionCombination && (
        <div className="flex items-center gap-3 p-4 rounded-xl border bg-[#FFF9C4]/50 border-[#7c6000]/20 text-on-surface">
          <span className="text-2xl">⚠️</span>
          <span className="text-[14px] leading-relaxed">
            <strong>{cautionCombo}</strong> 복용 시 유의
          </span>
        </div>
      )}

      {!hasDangerousCombination && !hasCautionCombination && totalMedicines >= 2 && (
        <div className="flex items-center gap-3 p-4 rounded-xl border bg-tertiary-fixed/30 border-tertiary/20 text-on-surface">
          <span className="text-2xl">✨</span>
          <span className="text-[14px] leading-relaxed">
            현재 <strong>{totalMedicines}개 약품</strong>은 안전한 조합입니다
          </span>
        </div>
      )}
    </div>
  );
};

export default MedicineCorrelationSummary;
