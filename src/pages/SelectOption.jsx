import { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import MedicineAlertModal from "../components/MedicineAlertModal";
import {
  setOnboardingComplete,
  saveSelectedDiseases,
  getSelectedDiseases,
} from "../utils/deviceId";
import { getMyMedicines, updateUserProfile } from "../services/api";

const defaultDiseases = [
  "탈모", "당뇨", "고혈압", "고지혈증", "통풍", "감기",
  "비염", "위염", "지방간", "비만", "변비", "빈혈", "암", "여드름",
];

const SelectOption = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [selectedDiseases, setSelectedDiseases] = useState([]);
  const [customDisease, setCustomDisease] = useState("");
  const [allDiseases, setAllDiseases] = useState(defaultDiseases);
  const [validationError, setValidationError] = useState("");
  const [showMedicineModal, setShowMedicineModal] = useState(false);
  const [savedMedicinesCount, setSavedMedicinesCount] = useState(0);

  useEffect(() => {
    const checkMedicines = async () => {
      try {
        const medicines = await getMyMedicines(true);
        console.log("[SelectOption] 복용 중인 약 목록:", medicines);
        setSavedMedicinesCount(Array.isArray(medicines) ? medicines.length : 0);
      } catch (error) {
        console.error("[SelectOption] 약 목록 조회 실패:", error);
        setSavedMedicinesCount(0);
      }
    };
    checkMedicines();

    const savedDiseases = getSelectedDiseases();
    if (savedDiseases && savedDiseases.length > 0) {
      setSelectedDiseases(savedDiseases);
    }
  }, []);

  const isValidDisease = (text) => {
    if (text.length < 2) {
      setValidationError("2글자 이상 입력해주세요");
      return false;
    }
    const validPattern = /^[가-힣a-zA-Z\s]+$/;
    if (!validPattern.test(text)) {
      setValidationError("한글 또는 영문만 입력 가능합니다");
      return false;
    }
    if (text.length > 20) {
      setValidationError("20글자 이하로 입력해주세요");
      return false;
    }
    setValidationError("");
    return true;
  };

  const handleToggleDisease = (disease) => {
    if (selectedDiseases.includes(disease)) {
      setSelectedDiseases(selectedDiseases.filter((d) => d !== disease));
    } else if (selectedDiseases.length < 3) {
      setSelectedDiseases([...selectedDiseases, disease]);
    }
  };

  const handleAddCustomDisease = () => {
    if (customDisease.trim() && selectedDiseases.length < 3) {
      const trimmedDisease = customDisease.trim();

      if (!isValidDisease(trimmedDisease)) return;

      if (!selectedDiseases.includes(trimmedDisease)) {
        setSelectedDiseases([...selectedDiseases, trimmedDisease]);
      }
      if (!allDiseases.includes(trimmedDisease)) {
        setAllDiseases([...allDiseases, trimmedDisease]);
      }
      setCustomDisease("");
      setValidationError("");
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === "Enter") handleAddCustomDisease();
  };

  const handleSave = async () => {
    if (selectedDiseases.length === 0) {
      // 이 화면엔 이미 인라인 검증 메시지 자리가 있다(아래 validationError 렌더).
      // 모달보다 입력 옆에 바로 보여주는 편이 낫다.
      setValidationError("질병을 1가지 이상 선택해주셔야 합니다.");
      return;
    }
    setValidationError("");

    saveSelectedDiseases(selectedDiseases);

    try {
      await updateUserProfile({ diseases: selectedDiseases });
      console.log("[SelectOption] 백엔드 프로필 동기화 완료");
    } catch (error) {
      console.error("[SelectOption] 백엔드 프로필 동기화 실패:", error);
    }

    if (location.state?.fromSettings) {
      navigate("/settings");
      return;
    }

    if (savedMedicinesCount === 0) {
      setShowMedicineModal(true);
    } else {
      setOnboardingComplete(true);
      navigate("/main");
    }
  };

  const handleMedicineYes = () => {
    setShowMedicineModal(false);
    setOnboardingComplete(true);
    navigate("/medicine/add");
  };

  const handleMedicineNo = () => {
    setShowMedicineModal(false);
    setOnboardingComplete(true);
    navigate("/main");
  };

  return (
    <div className="bg-surface-container-low text-on-surface min-h-screen flex flex-col font-body">
      {/* TopAppBar */}
      <header className="bg-surface/70 backdrop-blur-md sticky top-0 z-40 flex items-center justify-between px-6 h-16 w-full">
        <div className="flex items-center gap-4">
          <button 
            onClick={() => navigate(-1)}
            className="hover:bg-[#F6F3F2] transition-colors p-2 rounded-full active:scale-95 duration-100"
          >
            <span className="material-symbols-outlined text-[#4F4E4E]" style={{ fontSize: "24px" }}>arrow_back</span>
          </button>
          <h1 className="font-headline text-[24px] font-bold text-[#1C1B1B]">질병 선택</h1>
        </div>
      </header>

      <main className="flex-grow px-6 pt-8 pb-32 max-w-md mx-auto w-full">
        {/* Main Title Section */}
        <div className="mb-10">
          <h2 className="text-[24px] font-bold text-on-surface leading-tight tracking-tight">
            관심있는 질병을<br />최대 3가지 선택해주세요
          </h2>
        </div>

        {/* Input Section */}
        <div className="mb-12">
          <div className="relative flex items-center">
            <input
              type="text"
              value={customDisease}
              onChange={(e) => setCustomDisease(e.target.value)}
              onKeyDown={handleKeyPress}
              placeholder="직접입력"
              className="w-full h-[60px] bg-surface-container-lowest border-none rounded-2xl px-6 text-lg text-on-surface shadow-sm focus:ring-2 focus:ring-secondary/20 placeholder:text-on-surface-variant/40"
            />
            <button 
              onClick={handleAddCustomDisease}
              disabled={!customDisease.trim() || selectedDiseases.length >= 3}
              className="absolute right-2 px-6 h-[44px] bg-gradient-to-r from-secondary to-secondary-fixed-dim text-on-primary font-bold rounded-xl active:scale-95 transition-transform disabled:opacity-50 disabled:active:scale-100"
            >
              추가
            </button>
          </div>
          {validationError && (
            <p className="text-error text-sm mt-2 ml-1 font-medium">{validationError}</p>
          )}
        </div>

        {/* Disease Grid */}
        <div className="grid grid-cols-2 gap-4">
          {allDiseases.map((disease) => {
            const isSelected = selectedDiseases.includes(disease);
            return (
              <button
                key={disease}
                onClick={() => handleToggleDisease(disease)}
                className={`h-[56px] flex items-center justify-center rounded-2xl font-bold shadow-sm transition-all active:scale-[0.98] ${
                  isSelected
                    ? "bg-secondary text-on-primary"
                    : "bg-surface-container-lowest border border-outline-variant/30 text-on-surface hover:bg-surface-container-high"
                }`}
              >
                {disease}
              </button>
            );
          })}
        </div>
      </main>

      {/* Fixed Bottom Button */}
      <div className="fixed bottom-0 left-0 right-0 p-6 bg-gradient-to-t from-surface-container-low via-surface-container-low to-transparent z-40 flex justify-center">
        <div className="w-full max-w-md">
          <button 
            onClick={handleSave}
            className="w-full h-[52px] bg-[#1C1B1B] text-white font-bold text-lg rounded-[12px] active:scale-[0.98] transition-all flex items-center justify-center shadow-lg"
          >
            {location.state?.fromSettings ? "수정 완료" : "저장하기"}
          </button>
        </div>
      </div>

      <MedicineAlertModal
        isOpen={showMedicineModal}
        onYes={handleMedicineYes}
        onNo={handleMedicineNo}
      />
    </div>
  );
};

export default SelectOption;
