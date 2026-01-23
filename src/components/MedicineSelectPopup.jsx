import React, { useState, useEffect } from "react";
import "./MedicineSelectPopup.scss";

const MedicineSelectPopup = ({ medicines, onClose, onAdd }) => {
  const [selectedItems, setSelectedItems] = useState([]);

  useEffect(() => {
    // 초기에는 모든 약 선택
    if (medicines && medicines.length > 0) {
      setSelectedItems(medicines.map(() => true));
    }
  }, [medicines]);

  const handleToggle = (index) => {
    const newSelected = [...selectedItems];
    newSelected[index] = !newSelected[index];
    setSelectedItems(newSelected);
  };

  const handleConfirm = () => {
    const medicinesToAdd = medicines.filter((_, idx) => selectedItems[idx]);
    if (medicinesToAdd.length === 0) {
      alert("등록할 약을 최소 1개 이상 선택해주세요.");
      return;
    }
    onAdd(medicinesToAdd);
  };

  return (
    <div className="medicine-select-popup">
      <div className="medicine-select-popup__overlay" onClick={onClose} />
      <div className="medicine-select-popup__content">
        <div className="medicine-select-popup__header">
          <h3>검색된 약 선택</h3>
          <button className="close-btn" onClick={onClose}>
            <span className="material-symbols-rounded">close</span>
          </button>
        </div>

        <div className="medicine-select-popup__body">
          <p className="description">
            이미지에서 {medicines.length}개의 약이 감지되었습니다.
            <br />
            등록할 약을 선택해주세요.
          </p>

          <ul className="medicine-list">
            {medicines.map((med, idx) => (
              <li
                key={idx}
                className={`medicine-item ${selectedItems[idx] ? "selected" : ""}`}
                onClick={() => handleToggle(idx)}
              >
                <div className="checkbox">
                  <span className="material-symbols-rounded">
                    {selectedItems[idx]
                      ? "check_circle"
                      : "radio_button_unchecked"}
                  </span>
                </div>
                <div className="medicine-info">
                  <h4>
                    {med.apiMatch?.itemName || med.itemName || med.detectedName}
                  </h4>
                  <p>
                    {med.apiMatch?.entpName ||
                      med.entpName ||
                      med.manufacturer ||
                      "제조사 정보 없음"}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="medicine-select-popup__footer">
          <button className="cancel-btn" onClick={onClose}>
            취소
          </button>
          <button className="confirm-btn" onClick={handleConfirm}>
            {medicines.filter((_, idx) => selectedItems[idx]).length}개 약 등록
          </button>
        </div>
      </div>
    </div>
  );
};

export default MedicineSelectPopup;
