import "./Main.scss";
import imgphoto from "../assets/images/img_photo.png";

import NoMedicineAlertModal from "../components/NoMedicineAlertModal";
import ImageSourceModal from "../components/ImageSourceModal";
import { useRef, useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  simpleAnalyzeFoodWithImage,
  simpleAnalyzeFoodByText,
  getMyMedicines,
  API_BASE_URL,
} from "../services/api";
import { useMedicineStore } from "../store/medicineStore";
import { useAnalysisStore } from "../store/analysisStore";
import { getUserProfile } from "../utils/deviceId";

// 분석 메시지 정의
const TEXT_ANALYSIS_MESSAGES = [
  { name: "공공데이터 분석중입니다.", icon: "📊" },
  { name: "PigAI가 열심히 분석중입니다.", icon: "🐷" },
  { name: "영양 성분을 확인하고 있습니다.", icon: "🥗" },
  { name: "약물 상호작용을 체크합니다.", icon: "💊" },
  { name: "건강 정보를 수집하고 있습니다.", icon: "🏥" },
  { name: "최종 결과를 정리합니다.", icon: "✨" },
];

const IMAGE_ANALYSIS_MESSAGES = [
  { name: "현재 이미지 분석중입니다.", icon: "📸" },
  { name: "PigAI가 분석중입니다.", icon: "🐷" },
  { name: "이미지에서 음식을 인식하고 있습니다.", icon: "🔍" },
  { name: "영양 정보를 분석합니다.", icon: "🥗" },
  { name: "이미지 분석결과는 실제 내용과 다를 수 있습니다.", icon: "⚠️" },
  { name: "최종 결과를 정리합니다.", icon: "✨" },
];

const Main = () => {
  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);
  const { setMedicines } = useMedicineStore();
  const [isListening, setIsListening] = useState(false);
  const [voiceText, setVoiceText] = useState("");
  const [selectedImage, setSelectedImage] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [showNoMedicineModal, setShowNoMedicineModal] = useState(false);
  const [showImageSourceModal, setShowImageSourceModal] = useState(false);
  const [savedMedicinesCount, setSavedMedicinesCount] = useState(0);
  const [isAiDetected, setIsAiDetected] = useState(false); // AI가 음식명을 감지했는지 여부
  const [analysisType, setAnalysisType] = useState(null); // 'text' | 'image'
  const [analysisStages, setAnalysisStages] = useState([]);
  const [analysisProgress, setAnalysisProgress] = useState(0);
  const stageIntervalRef = useRef(null);
  const navigate = useNavigate();

  // 분석 메시지 순환 로직
  const startMessageCycling = useCallback((isImage) => {
    const messages = isImage ? IMAGE_ANALYSIS_MESSAGES : TEXT_ANALYSIS_MESSAGES;
    let currentIndex = 0;

    // 첫 번째 메시지 설정
    setAnalysisStages([{ key: 0, ...messages[0], status: "loading" }]);
    setAnalysisProgress(10);

    // 2초마다 다음 메시지로 전환
    stageIntervalRef.current = setInterval(() => {
      currentIndex = (currentIndex + 1) % messages.length;
      const progress = Math.min(10 + (currentIndex + 1) * 15, 90);

      setAnalysisStages([
        {
          key: currentIndex,
          ...messages[currentIndex],
          status: "loading",
        },
      ]);
      setAnalysisProgress(progress);
    }, 2000);
  }, []);

  const stopMessageCycling = useCallback(() => {
    if (stageIntervalRef.current) {
      clearInterval(stageIntervalRef.current);
      stageIntervalRef.current = null;
    }
    setAnalysisProgress(100);
    setAnalysisStages([]);
  }, []);

  // 페이지 로드 시 복용 중인 약 개수 확인
  useEffect(() => {
    const checkMedicines = async () => {
      try {
        const deviceId = localStorage.getItem("pigout_device_id");
        console.log("[Main] 현재 Device ID:", deviceId);

        const medicines = await getMyMedicines(true);
        console.log("[Main] 복용 중인 약 목록:", medicines);
        console.log(
          "[Main] 약 개수:",
          Array.isArray(medicines) ? medicines.length : 0
        );

        // 약 이름 목록 출력
        if (Array.isArray(medicines) && medicines.length > 0) {
          console.log(
            "[Main] 약 이름들:",
            medicines.map((m) => m.name || m.itemName).join(", ")
          );
        }

        if (Array.isArray(medicines)) {
          setSavedMedicinesCount(medicines.length);
          setMedicines(medicines); // 전역 스토어 업데이트
        } else {
          setSavedMedicinesCount(0);
        }
      } catch (error) {
        console.error("[Main] 약 목록 조회 실패:", error);
        setSavedMedicinesCount(0);
      }
    };
    checkMedicines();
  }, []);

  const handleCameraClick = () => {
    setShowImageSourceModal(true);
  };

  const handleSelectCamera = () => {
    setShowImageSourceModal(false);
    cameraInputRef.current?.click();
  };

  const handleSelectGallery = () => {
    setShowImageSourceModal(false);
    galleryInputRef.current?.click();
  };

  // 이미지 초기화 함수
  const handleClearImage = () => {
    setSelectedImage(null);
    setPreviewUrl(null);
    setVoiceText("");
    setIsAiDetected(false);
    if (cameraInputRef.current) cameraInputRef.current.value = "";
    if (galleryInputRef.current) galleryInputRef.current.value = "";
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (file) {
      console.log("선택된 파일:", file);
      setIsLoading(true);

      try {
        // 이미지 크기 조정 (50KB 이하로)
        const compressedFile = await compressImage(file, 50 * 1024); // 50KB
        console.log("압축된 파일:", compressedFile);

        // 압축된 파일 저장
        setSelectedImage(compressedFile);

        // 미리보기 URL 생성 (빨간 원에 표시)
        const url = URL.createObjectURL(compressedFile);
        setPreviewUrl(url);

        // 이미지를 base64로 변환
        const reader = new FileReader();
        const base64Promise = new Promise((resolve) => {
          reader.onloadend = () => resolve(reader.result);
          reader.readAsDataURL(compressedFile);
        });
        const base64Image = await base64Promise;

        console.log("AI로 음식명 추출 시작...");
        // AI로 음식명 추출 (간단한 분석)
        const response = await fetch(`${API_BASE_URL}/food/quick-analyze`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ imageBase64: base64Image.split(",")[1] }),
        });

        if (response.ok) {
          const data = await response.json();
          console.log("Quick analyze 응답:", data);
          if (data.success && data.foodName) {
            setVoiceText(data.foodName);
            setIsAiDetected(true);
            console.log("AI가 추출한 음식명:", data.foodName);
          } else if (!data.success) {
            console.warn("이미지 유효성 검증 실패:", data.message);
            alert(data.message || "유효한 음식 이미지가 아닙니다.");
            handleClearImage();
            return;
          }
        } else {
          console.error("Quick analyze API 오류:", response.status);
          // API 실패 시 기본 텍스트 사용
          setVoiceText("이 음식");
          setIsAiDetected(true);
        }
      } catch (error) {
        console.error("음식명 추출 실패:", error);
        // 에러 시 기본 텍스트 사용
        setVoiceText("이 음식");
        setIsAiDetected(true);
      } finally {
        setIsLoading(false);
      }
    }
  };

  // 이미지 압축 함수
  const compressImage = (file, maxSizeInBytes) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => {
        const img = new Image();
        img.src = event.target.result;
        img.onload = () => {
          const canvas = document.createElement("canvas");
          let width = img.width;
          let height = img.height;

          // 최대 크기 설정 (너무 큰 이미지는 리사이즈)
          const maxDimension = 800;
          if (width > height && width > maxDimension) {
            height = (height * maxDimension) / width;
            width = maxDimension;
          } else if (height > maxDimension) {
            width = (width * maxDimension) / height;
            height = maxDimension;
          }

          canvas.width = width;
          canvas.height = height;

          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, width, height);

          // 품질을 조정하면서 목표 크기 이하로 압축
          let quality = 0.9;
          const tryCompress = () => {
            canvas.toBlob(
              (blob) => {
                if (blob.size <= maxSizeInBytes || quality <= 0.1) {
                  // 목표 크기 달성 또는 최소 품질에 도달
                  const compressedFile = new File([blob], file.name, {
                    type: "image/jpeg",
                    lastModified: Date.now(),
                  });
                  console.log(
                    `압축 완료: ${file.size} -> ${compressedFile.size} bytes (quality: ${quality})`
                  );
                  resolve(compressedFile);
                } else {
                  // 품질을 낮춰서 다시 시도
                  quality -= 0.1;
                  tryCompress();
                }
              },
              "image/jpeg",
              quality
            );
          };

          tryCompress();
        };
        img.onerror = reject;
      };
      reader.onerror = reject;
    });
  };

  const handleVoiceClick = () => {
    if (
      !("webkitSpeechRecognition" in window) &&
      !("SpeechRecognition" in window)
    ) {
      alert("음성 인식이 지원되지 않는 브라우저입니다.");
      return;
    }

    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SpeechRecognition();

    recognition.lang = "ko-KR";
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onstart = () => {
      setIsListening(true);
      console.log("음성 인식 시작");
    };

    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      console.log("인식된 텍스트:", transcript);
      setVoiceText(transcript);
      setIsAiDetected(false); // 음성 입력은 AI 감지가 아님
      setIsListening(false);
    };

    recognition.onerror = (event) => {
      console.error("음성 인식 오류:", event.error);
      setIsListening(false);
      if (event.error === "no-speech") {
        alert("음성이 감지되지 않았습니다.");
      } else if (event.error === "not-allowed") {
        alert("마이크 권한이 필요합니다.");
      }
    };

    recognition.onend = () => {
      setIsListening(false);
      console.log("음성 인식 종료");
    };

    recognition.start();
  };

  // 복용 중인 약이 있는지 확인하는 함수
  const hasSavedMedicines = () => {
    return savedMedicinesCount > 0;
  };

  // 분석하기 버튼 클릭
  const handleAnalyzeClick = async () => {
    if (!voiceText.trim() && !selectedImage) {
      alert("음식 이름을 입력하거나 사진을 선택해주세요.");
      return;
    }

    // 복용 중인 약이 없으면 알럿 표시
    if (!hasSavedMedicines()) {
      setShowNoMedicineModal(true);
      return;
    }

    // 약이 있으면 바로 분석 시작
    await startAnalysis();
  };

  // 분석 시작 함수 (모달에서도 호출)
  const startAnalysis = async () => {
    // 저장된 질병 정보 확인
    const savedDiseases = localStorage.getItem("selectedDiseases");
    console.log("저장된 질병 정보:", savedDiseases);

    // 분석 전 약 정보 확인 로그
    console.log("====== 분석 시작 ======");
    const deviceId = localStorage.getItem("pigout_device_id");
    console.log("[분석] Device ID:", deviceId);
    console.log("[분석] 저장된 약 개수:", savedMedicinesCount);

    setIsLoading(true);

    // 분석 타입 설정 및 메시지 순환 시작
    const isImageAnalysis = !!selectedImage;
    setAnalysisType(isImageAnalysis ? "image" : "text");
    startMessageCycling(isImageAnalysis);

    try {
      const foodNameKey = voiceText.trim();

      // 🆕 1단계: 모든 조건(나이, 성별, 질병, 약물)이 동일한 기존 분석이 있는지 확인
      const profile = getUserProfile();
      const savedDiseases = localStorage.getItem("selectedDiseases");
      const diseases = savedDiseases ? JSON.parse(savedDiseases) : [];

      // 현재 복용 중인 약 목록 (이름만)
      const currentMedicines = useMedicineStore.getState().getMedicinesNames();

      const currentContext = {
        age: profile?.age || 0,
        gender: profile?.gender || "unknown",
        diseases: diseases,
        medicines: currentMedicines,
      };

      const match = useAnalysisStore
        .getState()
        .findAnalysis(foodNameKey, currentContext);

      const cached = match.exact;

      // 이미지가 없고 캐시가 있다면 즉시 이동
      if (cached && !selectedImage) {
        console.log(
          "[Main] 모든 조건이 동일한 기존 분석 결과 발견! 캐시 데이터 사용"
        );
        navigate("/result01", {
          state: {
            foodName: foodNameKey,
            score: cached.score,
            analysis: cached.analysis,
            detailedAnalysis: cached,
            analysisId: cached.id,
            category: cached.category,
          },
        });
        setIsLoading(false);
        return;
      }

      let result;

      // 빠른 AI 분석 사용 (공공데이터 없이 순수 AI 지식으로 분석)
      if (selectedImage && voiceText.trim()) {
        // 이미지와 텍스트 모두 있는 경우
        console.log("🚀 빠른 AI 분석 (이미지+텍스트):", voiceText);
        result = await simpleAnalyzeFoodWithImage(
          voiceText.trim(),
          selectedImage
        );
      } else if (selectedImage) {
        // 이미지만 있는 경우 - AI가 이미지에서 제품명 추출
        console.log("🚀 빠른 AI 분석 (이미지만)");
        result = await simpleAnalyzeFoodWithImage("", selectedImage);
      } else {
        // 텍스트만 있는 경우
        console.log("🚀 빠른 AI 분석 (텍스트만):", voiceText);
        result = await simpleAnalyzeFoodByText(voiceText.trim());
      }

      console.log("분석 결과:", result);
      console.log("result.data:", result.data);

      // 약물 상호작용 정보 확인
      console.log("====== 약물 상호작용 정보 확인 ======");
      console.log("medicineInteractions:", result.data?.medicineInteractions);
      console.log(
        "analysis.medicineWarnings:",
        result.data?.analysis?.medicineWarnings
      );
      console.log(
        "detailedAnalysis.interactions:",
        result.data?.detailedAnalysis?.interactions
      );

      console.log("result.data?.foodName:", result.data?.foodName);
      console.log("result.data?.score:", result.data?.score);
      console.log("result.data?.analysis:", result.data?.analysis);
      console.log(
        "result.data?.detailedAnalysis:",
        result.data?.detailedAnalysis
      );

      if (result.data?.detailedAnalysis) {
        console.log("✅ detailedAnalysis 존재!");
        console.log("  - pros:", result.data.detailedAnalysis.pros);
        console.log("  - cons:", result.data.detailedAnalysis.cons);
        console.log(
          "  - cookingTips:",
          result.data.detailedAnalysis.cookingTips
        );
      } else {
        console.error("❌ detailedAnalysis 없음!");
      }

      // 분석 결과와 함께 Result01로 이동
      const navigationData = {
        foodName: result.data?.foodName || result.foodName,
        foodImage: selectedImage,
        imageUrl: result.data?.imageUrl || result.imageUrl,
        score: result.data?.score || result.score,
        analysis: result.data?.analysis || result.analysis,
        detailedAnalysis:
          result.data?.detailedAnalysis || result.detailedAnalysis,
        analysisId: result.data?.id || result.id,
        category: result.data?.category || result.category, // 카테고리 추가
      };

      console.log("Result01로 전달할 데이터:", navigationData);
      console.log("전달 데이터 확인 - foodName:", navigationData.foodName);
      console.log("전달 데이터 확인 - score:", navigationData.score);
      console.log("전달 데이터 확인 - analysis:", navigationData.analysis);
      console.log(
        "전달 데이터 확인 - detailedAnalysis:",
        navigationData.detailedAnalysis
      );

      if (navigationData.detailedAnalysis) {
        console.log("✅ navigationData에 detailedAnalysis 포함됨");
        console.log(
          "  - pros 개수:",
          navigationData.detailedAnalysis.pros?.length
        );
        console.log(
          "  - cons 개수:",
          navigationData.detailedAnalysis.cons?.length
        );
      } else {
        console.error("❌ navigationData에 detailedAnalysis 없음!");
      }

      if (!navigationData.foodName || !navigationData.score) {
        console.error("❌ 경고: navigate할 데이터가 불완전합니다!");
        console.error("navigationData:", navigationData);
        alert("분석 데이터가 완전하지 않습니다. 다시 시도해주세요.");
        return;
      }

      navigate("/result01", { state: navigationData });
    } catch (error) {
      console.error("음식 분석 중 오류:", error);
      console.error("에러 상세:", error.response?.data || error.message);

      // 백엔드에서 반환한 에러 메시지 확인
      const errorMessage =
        error.response?.data?.message ||
        error.message ||
        "음식 분석 중 오류가 발생했습니다.";

      if (error.code === "ERR_NETWORK") {
        alert(
          "서버에 연결할 수 없습니다. 백엔드 서버가 실행 중인지 확인해주세요.\n(http://localhost:3001)"
        );
      } else if (
        error.response?.status === 400 &&
        errorMessage.includes("음식이나")
      ) {
        // 이미지 유효성 검증 실패
        alert(errorMessage);
        // 이미지 초기화
        handleClearImage();
      } else {
        alert(`분석 오류: ${errorMessage}\n\n다시 시도해주세요.`);
      }
    } finally {
      stopMessageCycling();
      setIsLoading(false);
      setAnalysisType(null);
    }
  };

  // 모달에서 분석 시작 클릭
  const handleStartAnalysisFromModal = async () => {
    setShowNoMedicineModal(false);
    await startAnalysis();
  };

  // 모달에서 약 등록 클릭
  const handleRegisterMedicine = () => {
    setShowNoMedicineModal(false);
    navigate("/medicine");
  };

  // 분석 가능 여부 체크
  const canAnalyze = voiceText.trim() || selectedImage;

  return (
    <div className="main">
      <div className="main__content">
        <h1 className="main__title">
          먹고 싶은 음식을
          <br />
          지금! 촬영하거나 입력해주셔유~
        </h1>

        <div className="main__action-section">
          {/* 카메라 촬영 영역 */}
          <div className="main__camera-circle">
            {/* SVG 필터 정의 - Goo/Morphing 효과 */}
            <svg style={{ position: "absolute", width: 0, height: 0 }}>
              <defs>
                <filter id="goo-filter">
                  <feGaussianBlur
                    in="SourceGraphic"
                    stdDeviation="10"
                    result="blur"
                  />
                  <feColorMatrix
                    in="blur"
                    mode="matrix"
                    values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 18 -8"
                    result="goo"
                  />
                  <feBlend in="SourceGraphic" in2="goo" />
                </filter>
              </defs>
            </svg>

            <div
              className={`main__camera-outer ${
                previewUrl ? "main__camera-outer--has-image" : ""
              }`}
            >
              {/* 몽환적인 그라데이션 버블들 - 이미지가 없을 때만 표시 */}
              {!previewUrl && (
                <div className="main__gradient-container">
                  <div className="main__gradient-bubble main__gradient-bubble--1"></div>
                  <div className="main__gradient-bubble main__gradient-bubble--2"></div>
                  <div className="main__gradient-bubble main__gradient-bubble--3"></div>
                  <div className="main__gradient-bubble main__gradient-bubble--4"></div>
                  <div className="main__gradient-bubble main__gradient-bubble--5"></div>
                </div>
              )}

              {/* 이미지가 있으면 이미지 표시, 없으면 기존 촬영 버튼 */}
              {previewUrl ? (
                <div className="main__camera-preview">
                  <img
                    src={previewUrl}
                    alt="촬영한 음식"
                    className="main__camera-preview-image"
                  />
                  {/* 닫기 버튼 (우측 상단) */}
                  <button
                    className="main__camera-clear"
                    onClick={handleClearImage}
                  >
                    <span className="material-symbols-rounded">close</span>
                  </button>
                  {/* 재촬영 버튼 (하단 중앙) */}
                  <button
                    className="main__camera-retake"
                    onClick={handleCameraClick}
                  >
                    <span>재촬영</span>
                  </button>
                </div>
              ) : (
                <div className="main__camera-inner">
                  <img src={imgphoto} alt="Pig" className="main__pig-image" />
                  <button
                    className="main__camera-button"
                    onClick={handleCameraClick}
                  >
                    <span className="material-symbols-rounded">
                      photo_camera
                    </span>
                    <span>촬영</span>
                  </button>
                </div>
              )}
              {/* 카메라 촬영용 input */}
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                style={{ display: "none" }}
                onChange={handleFileChange}
              />
              {/* 갤러리 선택용 input (capture 속성 없음) */}
              <input
                ref={galleryInputRef}
                type="file"
                accept="image/*"
                style={{ display: "none" }}
                onChange={handleFileChange}
              />
            </div>
          </div>

          {/* AI 감지 안내 문구 */}
          {isAiDetected && (
            <p className="main__ai-notice">
              ⚠️ AI가 분석한 음식명은 틀릴 수 있습니다. 직접 수정해주세요.
            </p>
          )}

          {/* 음식 이름 입력 영역 */}
          <div className="main__input-wrapper">
            <input
              type="text"
              className="main__input"
              placeholder="음식 이름을 입력하세요"
              value={voiceText}
              onChange={(e) => {
                setVoiceText(e.target.value);
                if (isAiDetected) setIsAiDetected(false); // 수정하면 AI 감지 해제
              }}
            />
            <button
              className={`main__voice-btn ${
                isListening ? "main__voice-btn--listening" : ""
              }`}
              onClick={handleVoiceClick}
              aria-label="음성 입력"
            >
              <span className="material-symbols-rounded">
                {isListening ? "graphic_eq" : "mic"}
              </span>
            </button>
          </div>

          {/* 분석하기 버튼 - 이미지 또는 텍스트가 있을 때만 표시 */}
          {canAnalyze && (
            <button
              className="main__analyze-button"
              onClick={handleAnalyzeClick}
              disabled={isLoading}
            >
              {isLoading ? "분석 중..." : "🐷 분석하기!"}
            </button>
          )}
        </div>

        {/* 분석 중 레이어 팝업 - NoMedicineAlertModal 스타일 */}
        {isLoading && (
          <div className="main__analysis-modal">
            <div className="main__analysis-modal-overlay" />
            <div className="main__analysis-modal-content">
              <img
                src={imgphoto}
                alt="분석중"
                className="main__analysis-modal-image"
              />
              <p className="main__analysis-modal-message">
                {analysisStages[0]?.name ||
                  (analysisType === "image"
                    ? "이미지를 분석중입니다..."
                    : "음식을 분석중입니다...")}
              </p>
              <div className="main__analysis-modal-progress">
                <div
                  className="main__analysis-modal-progress-bar"
                  style={{ width: `${analysisProgress}%` }}
                />
              </div>
              <p className="main__analysis-modal-tip">
                {analysisType === "image"
                  ? "이미지 분석결과는 실제 내용과 다를 수 있습니다."
                  : "잠시만 기다려주세요."}
              </p>
            </div>
          </div>
        )}

        {/* 복용 중인 약 없음 알럿 모달 */}
        <NoMedicineAlertModal
          isOpen={showNoMedicineModal}
          onStartAnalysis={handleStartAnalysisFromModal}
          onRegisterMedicine={handleRegisterMedicine}
        />

        {/* 이미지 소스 선택 모달 */}
        <ImageSourceModal
          isOpen={showImageSourceModal}
          onClose={() => setShowImageSourceModal(false)}
          onSelectCamera={handleSelectCamera}
          onSelectGallery={handleSelectGallery}
        />
      </div>
    </div>
  );
};

export default Main;
