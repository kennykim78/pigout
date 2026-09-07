import React, { useState } from 'react';

/**
 * AI가 분석하고 보완한 약품 정보 카드
 * 공공데이터의 불완전한 정보를 Gemini가 분석하여 보여줌
 */
const MedicineAnalyzedInfo = ({ medicines = [] }) => {
  const [expandedMedicine, setExpandedMedicine] = useState(null);

  if (!medicines || medicines.length === 0) {
    return null;
  }

  // 데이터 완성도 색상 매핑
  const getCompletenessColor = (status) => {
    switch (status) {
      case 'complete':
        return '#51CF66'; // 초록 - 완전한 데이터
      case 'partial':
        return '#FFA100'; // 주황 - 부분 데이터
      case 'ai_enhanced':
        return '#4DA6FF'; // 파랑 - AI 보강 데이터
      default:
        return '#999';
    }
  };

  const getCompletenessLabel = (status) => {
    switch (status) {
      case 'complete':
        return '공개데이터 완전';
      case 'partial':
        return '부분 정보';
      case 'ai_enhanced':
        return 'AI 보강됨';
      default:
        return '정보 없음';
    }
  };

  return (
    <div className="bg-surface-container-lowest rounded-2xl p-5 border border-outline-variant/20 mb-4">
      <div className="mb-4">
        <h3 className="text-[16px] font-extrabold text-on-surface font-headline mb-1">📊 AI 분석 약품 정보</h3>
        <p className="text-[13px] text-on-surface-variant">
          공개데이터와 AI 분석을 통한 통합 약품 정보
        </p>
      </div>

      <div className="flex flex-col gap-3 mb-4">
        {medicines.map((medicine, idx) => {
          const info = medicine.analyzedInfo;
          const isExpanded = expandedMedicine === idx;

          if (!info) {
            return null;
          }

          return (
            <div key={idx} className="bg-surface rounded-xl border border-outline-variant/20 overflow-hidden">
              <div
                className="w-full flex items-center justify-between p-4 cursor-pointer hover:bg-surface-variant/30 transition-colors"
                onClick={() =>
                  setExpandedMedicine(isExpanded ? null : idx)
                }
              >
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className="text-[15px] font-bold text-on-surface m-0">
                    💊 {medicine.name}
                  </h4>
                  {medicine.dosage && (
                    <span className="text-[12px] bg-secondary-container/50 text-on-secondary-container px-2 py-0.5 rounded-md">
                      {medicine.dosage}
                    </span>
                  )}
                  {medicine.frequency && (
                    <span className="text-[12px] bg-tertiary-container/50 text-on-tertiary-container px-2 py-0.5 rounded-md">
                      {medicine.frequency}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <span
                    className="text-white text-[12px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap"
                    style={{
                      backgroundColor: getCompletenessColor(
                        info.dataCompleteness
                      ),
                    }}
                  >
                    {getCompletenessLabel(info.dataCompleteness)}
                  </span>
                  <span className={`text-[12px] text-on-surface-variant transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`}>
                    ▼
                  </span>
                </div>
              </div>

              {isExpanded && (
                <div className="p-4 pt-0 border-t border-outline-variant/10 mt-2 flex flex-col gap-4 text-left">
                  {/* 효능 */}
                  <div className="flex flex-col gap-1.5">
                    <h5 className="text-[14px] font-bold text-on-surface m-0">
                      ✅ 효능효과
                    </h5>
                    <p className="text-[13px] text-on-surface-variant leading-relaxed m-0 whitespace-pre-line">
                      {info.efficacy}
                    </p>
                  </div>

                  {/* 용법용량 */}
                  <div className="flex flex-col gap-1.5">
                    <h5 className="text-[14px] font-bold text-on-surface m-0">
                      ⏰ 용법용량
                    </h5>
                    <p className="text-[13px] text-on-surface-variant leading-relaxed m-0 whitespace-pre-line">
                      {info.usage}
                    </p>
                  </div>

                  {/* 부작용 */}
                  {info.sideEffects && info.sideEffects !== '정보 없음' && (
                    <div className="flex flex-col gap-1.5">
                      <h5 className="text-[14px] font-bold text-on-surface m-0">
                        ⚠️ 부작용/이상반응
                      </h5>
                      <div className="flex flex-wrap gap-2">
                        {info.sideEffects.split(',').map((effect, i) => (
                          <span key={i} className="text-[12px] font-medium bg-surface-variant/50 text-on-surface-variant px-2.5 py-1 rounded-lg">
                            {effect.trim()}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* 주의사항 */}
                  {info.precautions &&
                    info.precautions !== '정보 없음' && (
                      <div className="flex flex-col gap-1.5">
                        <h5 className="text-[14px] font-bold text-on-surface m-0">
                          🛑 주의사항
                        </h5>
                        <div className="flex flex-wrap gap-2">
                          {info.precautions.split(',').map((precaution, i) => (
                            <span
                              key={i}
                              className="text-[12px] font-medium px-2.5 py-1 rounded-lg bg-error-container/30 text-error"
                            >
                              {precaution.trim()}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                  {/* 상호작용 */}
                  {info.interactions &&
                    info.interactions !== '정보 없음' && (
                      <div className="flex flex-col gap-1.5">
                        <h5 className="text-[14px] font-bold text-on-surface m-0">
                          🔗 상호작용
                        </h5>
                        <p className="text-[13px] text-on-surface-variant leading-relaxed m-0 whitespace-pre-line">
                          {info.interactions}
                        </p>
                      </div>
                    )}

                  {/* 주요 성분 */}
                  {info.components && info.components.length > 0 && (
                    <div className="flex flex-col gap-1.5">
                      <h5 className="text-[14px] font-bold text-on-surface m-0">
                        🧪 주요 성분
                      </h5>
                      <div className="flex flex-col gap-2">
                        {info.components.map((comp, i) => (
                          <div
                            key={i}
                            className="p-3 bg-surface-container-lowest border border-outline-variant/20 rounded-xl text-[13px]"
                          >
                            <strong className="block text-on-surface font-bold mb-1">{comp.name}</strong>
                            <p className="text-on-surface-variant m-0">{comp.description}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* 보관방법 */}
                  {info.storageMethod &&
                    info.storageMethod !== '정보 없음' && (
                      <div className="flex flex-col gap-1.5">
                        <h5 className="text-[14px] font-bold text-on-surface m-0">
                          📦 보관방법
                        </h5>
                        <p className="text-[13px] text-on-surface-variant leading-relaxed m-0 whitespace-pre-line">
                          {info.storageMethod}
                        </p>
                      </div>
                    )}

                  {/* 데이터 출처 */}
                  <div className="mt-2 text-right border-t border-outline-variant/20 pt-2">
                    <small className="text-[11px] text-on-surface-variant">
                      {info.dataCompleteness === 'complete'
                        ? '✓ 공개데이터 기반 정보'
                        : info.dataCompleteness === 'partial'
                        ? '✓ 공개데이터 + AI 보강 정보'
                        : '✓ AI 분석으로 생성된 정보'}
                    </small>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* 설명 */}
      <div className="bg-surface-container rounded-xl p-3 text-[12px] text-on-surface-variant leading-relaxed">
        <p>
          <strong>ℹ️ 정보 출처:</strong> 식품의약품안전처가 개방한 공공데이터
          (의약품안전나라 e약은요, https://nedrug.mfds.go.kr)를 참고해 AI가
          생성한 정보입니다. 본 앱은 정부 기관을 대표하지 않으며 정부와 제휴·
          인증 관계가 없습니다. 복약에 관한 결정은 담당 의사·약사와 상의하세요.
        </p>
      </div>
    </div>
  );
};

export default MedicineAnalyzedInfo;
