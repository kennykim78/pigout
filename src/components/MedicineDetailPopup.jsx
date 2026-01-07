import { useState, useMemo } from "react";
import "./MedicineDetailPopup.scss";

const MedicineDetailPopup = ({ medicine, onClose }) => {
  if (!medicine) return null;

  // 🧠 데이터 파싱 (qr_code_data 및 enhancedInfo 활용)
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

    // AI 분석 결과 (신규 구조: enhancedInfo 우선)
    const enhanced = parsed.enhancedInfo || null;
    const legacyAi = parsed.aiAnalyzedInfo || null;

    return {
      enhanced,
      legacyAi,
      apiData: parsed,
    };
  }, [medicine]);

  const { enhanced, legacyAi, apiData } = meta;

  // 표시 필드 결정 (우선순위: enhancedInfo > Legacy AI > API Data > DB Field)
  const info = {
    efficacy:
      enhanced?.summarizedInfo?.efficacy ||
      legacyAi?.efficacy ||
      apiData.efcyQesitm ||
      medicine.efcyQesitm,
    usage:
      enhanced?.summarizedInfo?.usage ||
      legacyAi?.usage ||
      apiData.useMethodQesitm ||
      medicine.useMethodQesitm ||
      medicine.dosage,
    // 태그형 데이터 (배열)
    sideEffects: enhanced?.summarizedInfo?.sideEffects
      ? enhanced.summarizedInfo.sideEffects.split(",")
      : legacyAi?.sideEffects
      ? [legacyAi.sideEffects]
      : [],
    precautions:
      enhanced?.keyPrecautions ||
      (enhanced?.summarizedInfo?.precautions
        ? enhanced.summarizedInfo.precautions.split(",")
        : null),
    interactions: enhanced?.foodInteractions
      ? enhanced.foodInteractions.avoid
      : null, // 음식 상호작용 키워드
    storage:
      enhanced?.summarizedInfo?.storageMethod ||
      apiData.depositMethodQesitm ||
      medicine.depositMethodQesitm,
  };

  // 레거시 텍스트 fallback (태그 데이터가 없을 경우 원본 텍스트 사용)
  const rawText = {
    sideEffects: apiData.seQesitm || medicine.seQesitm,
    precautions: apiData.atpnWarnQesitm || medicine.atpnWarnQesitm,
    interactions: apiData.intrcQesitm || medicine.intrcQesitm,
  };

  // 태그 렌더링 헬퍼
  const renderTags = (tags, fallbackText, icon, colorClass) => {
    if (tags && Array.isArray(tags) && tags.length > 0) {
      return (
        <div className="popup-tags-container">
          {tags.map((tag, i) => (
            <span key={i} className={`popup-tag ${colorClass}`}>
              {icon} {tag.trim()}
            </span>
          ))}
        </div>
      );
    }
    // 태그가 없지만 텍스트가 있는 경우 (Legacy)
    if (fallbackText) {
      return <p className="popup-text-fallback">{fallbackText}</p>;
    }
    return null;
  };

  return (
    <div className="medicine-detail-popup-overlay" onClick={onClose}>
      <div
        className="medicine-detail-popup"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="popup-header">
          <div className="popup-titles">
            <span className="popup-category">
              {enhanced?.category || "의약품"}
            </span>
            <h2 className="popup-medicine-name">
              {medicine.itemName || medicine.name}
            </h2>
            <p className="popup-entp-name">
              {medicine.entpName || "제조사 정보 없음"}
            </p>
          </div>
          <button className="popup-close-btn" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="popup-scroll-body">
          {/* 효능 & 용법 (메인 텍스트) */}
          {(info.efficacy || info.usage) && (
            <div className="popup-main-info">
              {info.efficacy && (
                <div className="info-block">
                  <span className="block-label">💊 효능·효과</span>
                  <p className="block-text main-highlight">{info.efficacy}</p>
                </div>
              )}
              {info.usage && (
                <div className="info-block">
                  <span className="block-label">📋 용법·용량</span>
                  <p className="block-text">{info.usage}</p>
                </div>
              )}
            </div>
          )}

          <hr className="popup-divider" />

          {/* 주의사항 (태그) */}
          <div className="popup-tag-section">
            <h3 className="tag-section-title">⚠️ 주요 주의사항</h3>
            {renderTags(
              info.precautions,
              rawText.precautions,
              "",
              "tag-caution"
            ) || <p className="empty-text">특별한 주의사항 정보가 없습니다.</p>}
          </div>

          {/* 부작용 (태그) */}
          <div className="popup-tag-section">
            <h3 className="tag-section-title">🚨 주요 부작용</h3>
            {renderTags(
              info.sideEffects,
              rawText.sideEffects,
              "",
              "tag-danger"
            ) || (
              <p className="empty-text">보고된 주요 부작용 정보가 없습니다.</p>
            )}
          </div>

          {/* 상호작용 (태그) */}
          {(info.interactions || rawText.interactions) && (
            <div className="popup-tag-section">
              <h3 className="tag-section-title">🍔 음식/약물 상호작용</h3>
              {info.interactions ? (
                <div className="popup-tags-container">
                  {info.interactions.map((tag, i) => (
                    <span key={i} className="popup-tag tag-interaction">
                      🚫 {tag} 피하기
                    </span>
                  ))}
                </div>
              ) : (
                <p className="popup-text-fallback">{rawText.interactions}</p>
              )}
            </div>
          )}

          {/* 보관법 */}
          {info.storage && (
            <div className="popup-storage-box">
              <span className="icon">🏠</span>
              <span className="text">{info.storage}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default MedicineDetailPopup;
