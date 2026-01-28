import { useState, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import "./ProfileSetup.scss";
import img_main from "../assets/images/img_main.png";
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

  // 개별 숫자 입력 핸들러
  const handleDigitChange = (index, value) => {
    // 숫자만 허용
    if (value && !/^\d$/.test(value)) {
      return;
    }

    const newDigits = [...digits];
    newDigits[index] = value;
    setDigits(newDigits);
    setValidationError("");

    // 숫자 입력 시 다음 인풋으로 자동 이동
    if (value && index < 3) {
      inputRefs[index + 1].current?.focus();
    }

    // 4자리 모두 입력되면 유효성 검증
    if (newDigits.every((d) => d !== "")) {
      const year = parseInt(newDigits.join(""));
      if (year < 1900 || year > currentYear) {
        setValidationError(`1900년부터 ${currentYear}년 사이로 입력해주세요`);
      }
    }
  };

  // 키보드 이벤트 핸들러 (백스페이스 처리)
  const handleKeyDown = (index, e) => {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      // 현재 인풋이 비어있고 백스페이스 누르면 이전 인풋으로 이동
      inputRefs[index - 1].current?.focus();
    }
  };

  // 붙여넣기 핸들러 (4자리 한번에 입력 지원)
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

      // 마지막 입력된 인풋 다음으로 포커스
      const nextIndex = Math.min(pastedData.length, 3);
      inputRefs[nextIndex].current?.focus();
    }
  };

  // 전체 출생연도 계산
  const birthYear = digits.join("");

  const handleGenderSelect = (selectedGender) => {
    setGender(selectedGender);
  };

  const handleNext = async () => {
    // 유효성 검증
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

    // 나이 계산
    const age = currentYear - year;

    // 프로필 저장 (로컬)
    saveUserProfile({ birthYear: year, gender, age });
    console.log("프로필 저장됨:", { birthYear: year, gender, age });

    // 🔥 백엔드에 사용자 프로필 동기화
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

    // 질병 정보 확인
    const diseases = getSelectedDiseases();
    console.log("[ProfileSetup] 질병 정보 확인:", diseases);

    if (diseases && diseases.length > 0) {
      // 이미 질병 정보 있음 → 메인으로
      console.log("[ProfileSetup] 질병 정보 있음 → Main 이동");
      navigate("/main");
    } else {
      // 질병 정보 없음 → 질병 선택 페이지로
      console.log("[ProfileSetup] 질병 정보 없음 → SelectOption 이동");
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
    <div className="profile-setup">
      <div className="profile-setup__background">
        <div className="profile-setup__content">
          <h1 className="profile-setup__title">
            당신의 정보를
            <br />
            알려주셔유~
          </h1>

          <div className="profile-setup__pig-section">
            <img
              src={img_main}
              alt="Pig"
              className="profile-setup__pig-image"
            />
          </div>

          <div className="profile-setup__form">
            {/* 출생 연도 입력 */}
            <div className="profile-setup__input-group">
              <label className="profile-setup__label">출생 연도</label>
              <div className="profile-setup__input-wrapper">
                <div className="profile-setup__year-inputs">
                  {digits.map((digit, index) => (
                    <input
                      key={index}
                      ref={inputRefs[index]}
                      type="text"
                      inputMode="numeric"
                      className="profile-setup__digit-input"
                      placeholder={
                        index === 0
                          ? "1"
                          : index === 1
                            ? "9"
                            : index === 2
                              ? "9"
                              : "0"
                      }
                      value={digit}
                      onChange={(e) =>
                        handleDigitChange(index, e.target.value.slice(-1))
                      }
                      onKeyDown={(e) => handleKeyDown(index, e)}
                      onPaste={index === 0 ? handlePaste : undefined}
                      maxLength={1}
                    />
                  ))}
                </div>
                {age !== null && (
                  <span className="profile-setup__age-display">({age}세)</span>
                )}
              </div>
            </div>

            {/* 성별 선택 */}
            <div className="profile-setup__input-group">
              <label className="profile-setup__label">성별</label>
              <div className="profile-setup__gender-tabs">
                <button
                  type="button"
                  className={`profile-setup__gender-tab ${
                    gender === "male" ? "profile-setup__gender-tab--active" : ""
                  }`}
                  onClick={() => handleGenderSelect("male")}
                >
                  남성
                </button>
                <button
                  type="button"
                  className={`profile-setup__gender-tab ${
                    gender === "female"
                      ? "profile-setup__gender-tab--active"
                      : ""
                  }`}
                  onClick={() => handleGenderSelect("female")}
                >
                  여성
                </button>
              </div>
            </div>

            {/* 유효성 검증 오류 메시지 */}
            {validationError && (
              <div className="profile-setup__error">⚠️ {validationError}</div>
            )}
          </div>

          <button
            className="profile-setup__next-button"
            onClick={handleNext}
            disabled={!birthYear || !gender || birthYear.length !== 4}
          >
            {location.state?.fromSettings ? "수정 완료" : "다음"}
          </button>

          {/* 기존 회원 로그인 링크 */}
          <div className="profile-setup__login-link">
            <span>기존 회원이신가요?</span>
            <button
              type="button"
              className="profile-setup__login-button"
              onClick={() => navigate("/login")}
            >
              로그인
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProfileSetup;
