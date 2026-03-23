import { useState, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { saveUserProfile, getSelectedDiseases } from "../utils/deviceId";
import { updateUserProfile } from "../services/api";

const ProfileSetup = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const currentYear = new Date().getFullYear();

  // 4개의 개별 숫자 상태
  const [digits, setDigits] = useState(["", "", "", ""]);
  const inputRefs = [useRef(null), useRef(null), useRef(null), useRef(null)];

  const [gender, setGender] = useState(""); // 'male' or 'female'
  const [validationError, setValidationError] = useState("");

  const handleDigitChange = (index, value) => {
    if (value && !/^\d$/.test(value)) {
      return;
    }

    const newDigits = [...digits];
    newDigits[index] = value;
    setDigits(newDigits);
    setValidationError("");

    if (value && index < 3) {
      inputRefs[index + 1].current?.focus();
    }

    if (newDigits.every((d) => d !== "")) {
      const year = parseInt(newDigits.join(""));
      if (year < 1900 || year > currentYear) {
        setValidationError(`1900년부터 ${currentYear}년 사이로 입력해주세요`);
      }
    }
  };

  const handleKeyDown = (index, e) => {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      inputRefs[index - 1].current?.focus();
    }
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const pastedData = e.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, 4);
    if (pastedData.length > 0) {
      const newDigits = ["", "", "", ""];
      for (let i = 0; i < pastedData.length && i < 4; i++) {
        newDigits[i] = pastedData[i];
      }
      setDigits(newDigits);

      const nextIndex = Math.min(pastedData.length, 3);
      inputRefs[nextIndex].current?.focus();
    }
  };

  const birthYear = digits.join("");

  const handleGenderSelect = (selectedGender) => {
    setGender(selectedGender);
  };

  const handleNext = async () => {
    if (!birthYear || birthYear.length !== 4) {
      setValidationError("출생 연도를 정확히 입력해주세요");
      return;
    }

    const year = parseInt(birthYear);
    if (year < 1900 || year > currentYear) {
      setValidationError(`1900년부터 ${currentYear}년 사이로 입력해주세요`);
      return;
    }

    if (!gender) {
      setValidationError("성별을 선택해주세요");
      return;
    }

    const age = currentYear - year;

    saveUserProfile({ birthYear: year, gender, age });
    console.log("프로필 저장됨:", { birthYear: year, gender, age });

    try {
      const genderKorean = gender === "male" ? "남성" : "여성";
      await updateUserProfile({ age, gender: genderKorean });
      console.log("[ProfileSetup] 백엔드 프로필 동기화 완료");
    } catch (error) {
      console.error("[ProfileSetup] 백엔드 프로필 동기화 실패:", error);
    }

    if (location.state?.fromSettings) {
      navigate("/settings");
      return;
    }

    const diseases = getSelectedDiseases();
    if (diseases && diseases.length > 0) {
      navigate("/main");
    } else {
      navigate("/select");
    }
  };

  const calculateAge = () => {
    if (birthYear && birthYear.length === 4) {
      const year = parseInt(birthYear);
      if (year >= 1900 && year <= currentYear) {
        return currentYear - year;
      }
    }
    return null;
  };

  const age = calculateAge();

  return (
    <div className="bg-surface-container-low text-on-surface min-h-screen flex flex-col font-body">
      {/* TopAppBar */}
      <nav className="bg-surface/70 backdrop-blur-md docked full-width top-0 sticky z-50">
        <div className="flex items-center justify-between px-6 h-16 w-full">
          <button 
            onClick={() => navigate(-1)}
            className="hover:bg-[#EAE7E7] transition-colors p-2 rounded-full active:scale-95"
          >
            <span className="material-symbols-outlined text-[#4F4E4E]" style={{ fontSize: "24px" }}>
              arrow_back
            </span>
          </button>
          <h1 className="text-[#1C1B1B] text-2xl font-bold">내 정보</h1>
          <div className="w-10"></div>
        </div>
      </nav>

      {/* Main Content Canvas */}
      <main className="flex-grow px-6 pt-10 pb-24 max-w-md mx-auto w-full">
        {/* Header Section */}
        <header className="mb-12">
          <h2 className="text-[26px] font-extrabold text-on-surface leading-tight tracking-tight">
            당신의 정보를 알려주세요
          </h2>
        </header>

        {/* Birth Year Section */}
        <section className="mb-10">
          <div className="flex justify-between items-end mb-4">
            <label className="text-on-surface-variant font-medium text-lg">출생 연도</label>
            {age !== null && (
              <span className="text-primary text-[18px] font-medium opacity-70 mb-1">({age}세)</span>
            )}
          </div>
          
          <div className="grid grid-cols-4 gap-3">
            {digits.map((digit, index) => (
              <input
                key={index}
                ref={inputRefs[index]}
                type="text"
                inputMode="numeric"
                className="h-16 flex items-center justify-center text-center bg-surface-container-lowest border-2 border-outline-variant/30 rounded-xl text-2xl font-bold text-on-surface shadow-sm focus:border-secondary focus:ring-0"
                placeholder={
                  index === 0 ? "1" : index === 1 ? "9" : index === 2 ? "9" : "0"
                }
                value={digit}
                onChange={(e) => handleDigitChange(index, e.target.value.slice(-1))}
                onKeyDown={(e) => handleKeyDown(index, e)}
                onPaste={index === 0 ? handlePaste : undefined}
                maxLength={1}
              />
            ))}
          </div>
          {validationError && (
            <p className="text-error text-sm mt-3 font-medium">{validationError}</p>
          )}
        </section>

        {/* Gender Selection Section */}
        <section className="mb-12">
          <label className="block text-on-surface-variant font-medium text-lg mb-4">성별</label>
          <div className="grid grid-cols-2 gap-4">
            <button
              onClick={() => handleGenderSelect("male")}
              className={`h-14 flex items-center justify-center rounded-xl font-bold text-lg active:scale-[0.98] transition-all ${
                gender === "male"
                  ? "bg-secondary text-white shadow-md shadow-secondary/20 border-2 border-secondary"
                  : "bg-surface-container-lowest border-2 border-secondary text-secondary hover:bg-secondary-fixed"
              }`}
            >
              남성
            </button>
            <button
              onClick={() => handleGenderSelect("female")}
              className={`h-14 flex items-center justify-center rounded-xl font-bold text-lg active:scale-[0.98] transition-all ${
                gender === "female"
                  ? "bg-secondary text-white shadow-md shadow-secondary/20 border-2 border-secondary"
                  : "bg-surface-container-lowest border-2 border-secondary text-secondary hover:bg-secondary-fixed"
              }`}
            >
              여성
            </button>
          </div>
        </section>

        {/* Informational Banner */}
        <div className="p-6 bg-surface-container rounded-3xl mb-8">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-secondary-fixed flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-secondary" style={{ fontVariationSettings: "'FILL' 1" }}>
                info
              </span>
            </div>
            <p className="text-on-surface-variant text-sm leading-snug">
              정확한 정보를 입력하시면 <br />
              <span className="text-secondary font-bold">맞춤형 건강 리포트</span>를 받을 수 있습니다.
            </p>
          </div>
        </div>
      </main>

      {/* Fixed Bottom CTA */}
      <footer className="fixed bottom-0 left-0 right-0 p-6 bg-surface/70 backdrop-blur-md z-30">
        <div className="max-w-md mx-auto">
          <button
            onClick={handleNext}
            className="w-full h-14 bg-on-surface text-surface-container-lowest rounded-full font-bold text-lg shadow-lg shadow-on-surface/12 active:scale-[0.98] transition-transform"
          >
            {location.state?.fromSettings ? "저장" : "다음"}
          </button>
        </div>
      </footer>
    </div>
  );
};

export default ProfileSetup;
