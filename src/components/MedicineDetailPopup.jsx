import { useState, useMemo } from "react";

/**
 * MedicineDetailPopup - 약 상세 팝업
 * SCSS 제거, Tailwind CSS v3 적용
 */
const MedicineDetailPopup = ({ medicine, onClose }) => {
  if (!medicine) return null;

  const meta = useMemo(() => {
    let parsed = {};
    try {
      if (medicine.qr_code_data) {
        parsed =
          typeof medicine.qr_code_data === "string"
            ? JSON.parse(medicine.qr_code_data)
            : medicine.qr_code_data;
      }
    } catch (e) {}
    const enhanced = parsed.enhancedInfo || null;
    const legacyAi = parsed.aiAnalyzedInfo || null;
    return { enhanced, legacyAi, apiData: parsed };
  }, [medicine]);

  const { enhanced, legacyAi, apiData } = meta;

  const info = {
    efficacy:
      enhanced?.summarizedInfo?.efficacy || legacyAi?.efficacy || apiData.efcyQesitm || medicine.efcyQesitm,
    usage:
      enhanced?.summarizedInfo?.usage || legacyAi?.usage || apiData.useMethodQesitm || medicine.useMethodQesitm || medicine.dosage,
    sideEffects: enhanced?.summarizedInfo?.sideEffects
      ? enhanced.summarizedInfo.sideEffects.split(",")
      : legacyAi?.sideEffects ? [legacyAi.sideEffects] : [],
    precautions:
      enhanced?.keyPrecautions ||
      (enhanced?.summarizedInfo?.precautions ? enhanced.summarizedInfo.precautions.split(",") : null),
    interactions: enhanced?.foodInteractions ? enhanced.foodInteractions.avoid : null,
    storage: enhanced?.summarizedInfo?.storageMethod || apiData.depositMethodQesitm || medicine.depositMethodQesitm,
  };

  const rawText = {
    sideEffects: apiData.seQesitm || medicine.seQesitm,
    precautions: apiData.atpnWarnQesitm || medicine.atpnWarnQesitm,
    interactions: apiData.intrcQesitm || medicine.intrcQesitm,
  };

  const renderTags = (tags, fallbackText, icon, colorClass) => {
    if (tags && Array.isArray(tags) && tags.length > 0) {
      return (
        <div className="flex flex-wrap gap-2 mt-2">
          {tags.map((tag, i) => (
            <span key={i} className={`px-3 py-1.5 rounded-full text-[13px] font-bold ${colorClass}`}>
              {icon} {tag.trim()}
            </span>
          ))}
        </div>
      );
    }
    if (fallbackText) {
      return <p className="text-[14px] text-on-surface-variant leading-relaxed mt-2">{fallbackText}</p>;
    }
    return null;
  };

  return (
    <div
      className="fixed inset-0 z-[200] flex items-end justify-center bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-surface w-full max-w-md rounded-t-3xl shadow-2xl flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 헤더 */}
        <div className="flex items-start justify-between p-6 pb-4 border-b border-outline-variant/20">
          <div className="flex flex-col gap-1">
            <span className="text-[12px] font-bold text-secondary uppercase tracking-widest">
              {enhanced?.category || "의약품"}
            </span>
            <h2 className="text-[20px] font-extrabold text-on-surface font-headline tracking-tight">
              {medicine.itemName || medicine.name}
            </h2>
            <p className="text-[14px] text-on-surface-variant">
              {medicine.entpName || "제조사 정보 없음"}
            </p>
          </div>
          <button
            className="w-9 h-9 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant hover:bg-surface-container-high transition-colors active:scale-95"
            onClick={onClose}
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* 스크롤 바디 */}
        <div className="overflow-y-auto flex-1 p-6 flex flex-col gap-5">
          {/* 효능 & 용법 */}
          {(info.efficacy || info.usage) && (
            <div className="flex flex-col gap-4 bg-surface-container-lowest p-5 rounded-2xl border border-outline-variant/20">
              {info.efficacy && (
                <div>
                  <span className="text-[13px] font-bold text-secondary uppercase tracking-wider">💊 효능·효과</span>
                  <p className="text-[15px] text-on-surface font-semibold leading-relaxed mt-1">{info.efficacy}</p>
                </div>
              )}
              {info.usage && (
                <div>
                  <span className="text-[13px] font-bold text-secondary uppercase tracking-wider">📋 용법·용량</span>
                  <p className="text-[14px] text-on-surface leading-relaxed mt-1">{info.usage}</p>
                </div>
              )}
            </div>
          )}

          {/* 주의사항 */}
          <div>
            <h3 className="text-[15px] font-bold text-on-surface mb-1">⚠️ 주요 주의사항</h3>
            {renderTags(info.precautions, rawText.precautions, "", "bg-[#FFF9C4] text-[#7c6000]") ||
              <p className="text-[13px] text-on-surface-variant mt-1">특별한 주의사항 정보가 없습니다.</p>}
          </div>

          {/* 부작용 */}
          <div>
            <h3 className="text-[15px] font-bold text-on-surface mb-1">🚨 주요 부작용</h3>
            {renderTags(info.sideEffects, rawText.sideEffects, "", "bg-error-container text-on-error-container") ||
              <p className="text-[13px] text-on-surface-variant mt-1">보고된 주요 부작용 정보가 없습니다.</p>}
          </div>

          {/* 상호작용 */}
          {(info.interactions || rawText.interactions) && (
            <div>
              <h3 className="text-[15px] font-bold text-on-surface mb-1">🍔 음식/약물 상호작용</h3>
              {info.interactions ? (
                <div className="flex flex-wrap gap-2 mt-2">
                  {info.interactions.map((tag, i) => (
                    <span key={i} className="px-3 py-1.5 rounded-full text-[13px] font-bold bg-surface-variant text-on-surface-variant">
                      🚫 {tag} 피하기
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-[14px] text-on-surface-variant leading-relaxed mt-1">{rawText.interactions}</p>
              )}
            </div>
          )}

          {/* 보관법 */}
          {info.storage && (
            <div className="flex items-start gap-3 bg-secondary-fixed/30 p-4 rounded-2xl border border-secondary-fixed/50">
              <span className="text-xl">🏠</span>
              <p className="text-[14px] text-on-surface leading-relaxed">{info.storage}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default MedicineDetailPopup;
