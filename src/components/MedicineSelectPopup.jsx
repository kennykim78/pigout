import { useState, useEffect } from "react";

/**
 * MedicineSelectPopup - 감지된 약 선택 팝업
 * SCSS 제거, Tailwind CSS v3 적용
 */
const MedicineSelectPopup = ({ medicines, onClose, onAdd }) => {
  const [selectedItems, setSelectedItems] = useState([]);

  useEffect(() => {
    if (medicines && medicines.length > 0) {
      setSelectedItems(medicines.map(() => true));
    }
  }, [medicines]);

  const handleToggle = (index) => {
    const updated = [...selectedItems];
    updated[index] = !updated[index];
    setSelectedItems(updated);
  };

  const handleConfirm = () => {
    const toAdd = medicines.filter((_, idx) => selectedItems[idx]);
    // 0개일 때는 버튼 자체가 비활성이므로 여기까지 오지 않는다(방어적 가드).
    if (toAdd.length === 0) return;
    onAdd(toAdd);
  };

  const selectedCount = medicines ? medicines.filter((_, idx) => selectedItems[idx]).length : 0;

  return (
    <div className="fixed inset-0 z-[200] flex items-end justify-center">
      {/* 오버레이 */}
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />

      {/* 팝업 */}
      <div className="relative bg-surface w-full max-w-md rounded-t-3xl shadow-2xl flex flex-col max-h-[80vh]">
        {/* 헤더 */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-outline-variant/20">
          <h3 className="text-[18px] font-extrabold text-on-surface font-headline">
            검색된 약 선택
          </h3>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-surface-container flex items-center justify-center hover:bg-surface-container-high transition-colors active:scale-95"
          >
            <span className="material-symbols-outlined text-on-surface-variant text-[20px]">close</span>
          </button>
        </div>

        {/* 바디 */}
        <div className="overflow-y-auto flex-1 px-6 py-4">
          <p className="text-[14px] text-on-surface-variant mb-4 leading-relaxed">
            이미지에서 {medicines?.length || 0}개의 약이 감지되었습니다.<br />
            등록할 약을 선택해주세요.
          </p>

          <ul className="flex flex-col gap-3">
            {medicines?.map((med, idx) => (
              <li
                key={idx}
                onClick={() => handleToggle(idx)}
                className={`flex items-center gap-4 p-4 rounded-2xl border-2 cursor-pointer transition-all active:scale-[0.98] ${
                  selectedItems[idx]
                    ? "border-secondary bg-secondary/5"
                    : "border-outline-variant/30 bg-surface-container-lowest"
                }`}
              >
                <span
                  className={`material-symbols-outlined text-[24px] ${
                    selectedItems[idx] ? "text-secondary" : "text-on-surface-variant"
                  }`}
                  style={{ fontVariationSettings: "'FILL' 1" }}
                >
                  {selectedItems[idx] ? "check_circle" : "radio_button_unchecked"}
                </span>
                <div className="flex flex-col">
                  <h4 className="text-[15px] font-bold text-on-surface">
                    {med.apiMatch?.itemName || med.itemName || med.detectedName}
                  </h4>
                  <p className="text-[13px] text-on-surface-variant">
                    {med.apiMatch?.entpName || med.entpName || med.manufacturer || "제조사 정보 없음"}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        {/* 푸터 */}
        <div className="p-6 border-t border-outline-variant/20">
          {/* 팝업 안에 또 모달을 띄우는 대신, 선택이 0개면 버튼을 잠그고 이유를 바로 보여준다 */}
          {selectedCount === 0 && (
            <p className="mb-3 text-center text-[13px] font-medium text-on-surface-variant">
              등록할 약을 최소 1개 이상 선택해주세요.
            </p>
          )}
          <div className="flex gap-3">
            <button
              onClick={onClose}
              className="flex-1 h-[52px] rounded-xl border-2 border-outline-variant/40 text-on-surface-variant font-bold text-[16px] hover:bg-surface-container transition-colors active:scale-95"
            >
              취소
            </button>
            <button
              onClick={handleConfirm}
              disabled={selectedCount === 0}
              className="flex-[2] h-[52px] rounded-xl bg-secondary text-on-secondary font-bold text-[16px] shadow-md hover:opacity-90 transition-opacity active:scale-95 disabled:opacity-40 disabled:shadow-none disabled:active:scale-100"
            >
              {selectedCount}개 약 등록
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MedicineSelectPopup;
