import { useRef, useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import NoMedicineAlertModal from "../components/NoMedicineAlertModal";
import ImageSourceModal from "../components/ImageSourceModal";
import AppAlertModal from "../components/AppAlertModal";
import AnalysisLoadingOverlay from "../components/AnalysisLoadingOverlay";
import { compressImage } from "../utils/imageUtils";
import { useAnalysisMessages } from "../hooks/useAnalysisMessages";
import { Capacitor } from "@capacitor/core";
import { Camera, CameraResultType, CameraSource } from "@capacitor/camera";
import { useAdMob } from "../hooks/useAdMob";
import { SpeechRecognition } from "@capacitor-community/speech-recognition";
import {
  simpleAnalyzeFoodWithImage,
  simpleAnalyzeFoodByText,
  getMyMedicines,
  getMyFoodHistory,
  API_BASE_URL,
} from "../services/api";
import { useMedicineStore } from "../store/medicineStore";
import { useAnalysisStore } from "../store/analysisStore";
import { getUserProfile } from "../utils/deviceId";
import { saveLocalFoodImage } from "../services/localFoodImages";
import medieatSymbol from "../assets/images/medieat_symbol_white.png";

const Main = () => {
  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);
  const analyzingRef = useRef(false);
  const { setMedicines } = useMedicineStore();
  const { maybeShowInterstitial } = useAdMob();

  // 퀵 분석 광고: 빈도 카운팅·노출은 adStore("quick")가 담당(3회당 1회).
  // 비차단·예외 안전. 웹/미초기화면 no-op.
  const checkAndTriggerQuickAd = async () => {
    await maybeShowInterstitial("quick");
  };

  const base64ToBlob = (base64, mimeType = "image/jpeg") => {
    const byteCharacters = atob(base64);
    const byteArrays = [];
    for (let offset = 0; offset < byteCharacters.length; offset += 512) {
      const slice = byteCharacters.slice(offset, offset + 512);
      const byteNumbers = new Array(slice.length);
      for (let i = 0; i < slice.length; i++) {
        byteNumbers[i] = slice.charCodeAt(i);
      }
      const byteArray = new Uint8Array(byteNumbers);
      byteArrays.push(byteArray);
    }
    return new Blob(byteArrays, { type: mimeType });
  };

  const [isListening, setIsListening] = useState(false);
  const [voiceText, setVoiceText] = useState("");
  const [selectedImage, setSelectedImage] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [showNoMedicineModal, setShowNoMedicineModal] = useState(false);
  const [showImageSourceModal, setShowImageSourceModal] = useState(false);
  const [savedMedicinesCount, setSavedMedicinesCount] = useState(0);
  const [isAiDetected, setIsAiDetected] = useState(false);
  const [analysisType, setAnalysisType] = useState(null);

  const [isInputModalOpen, setIsInputModalOpen] = useState(false);
  const [modalInputType, setModalInputType] = useState("text"); // "text" | "voice"
  const modalInputRef = useRef(null);
  const [alertMsg, setAlertMsg] = useState(null);
  const webRecognitionRef = useRef(null);

  const {
    analysisStages,
    analysisProgress,
    startMessageCycling,
    stopMessageCycling,
  } = useAnalysisMessages();
  const navigate = useNavigate();
  const [recentHistory, setRecentHistory] = useState([]);

  useEffect(() => {
    if (isInputModalOpen && modalInputType === "text" && modalInputRef.current) {
      const timer = setTimeout(() => {
        modalInputRef.current?.focus();
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [isInputModalOpen, modalInputType]);

  useEffect(() => {
    const checkMedicines = async () => {
      try {
        const medicines = await getMyMedicines(true);
        if (Array.isArray(medicines)) {
          setSavedMedicinesCount(medicines.length);
          setMedicines(medicines);
        } else {
          setSavedMedicinesCount(0);
        }
      } catch (error) {
        setSavedMedicinesCount(0);
      }
    };
    checkMedicines();

    // 최근 음식 분석 이력 로드
    getMyFoodHistory(5)
      .then((res) => {
        if (res?.data && Array.isArray(res.data)) {
          setRecentHistory(res.data);
        }
      })
      .catch(() => {});
  }, [setMedicines]);

  const handleCameraClick = () => {
    setShowImageSourceModal(true);
  };

  const handleSelectCamera = async () => {
    setShowImageSourceModal(false);
    if (Capacitor.isNativePlatform()) {
      try {
        const image = await Camera.getPhoto({
          quality: 90,
          allowEditing: false,
          resultType: CameraResultType.Base64,
          source: CameraSource.Camera,
        });
        if (image && image.base64String) {
          const blob = base64ToBlob(image.base64String, `image/${image.format}`);
          const file = new File([blob], `camera_image.${image.format}`, { type: `image/${image.format}` });
          await processImageFile(file);
        }
      } catch (error) {
        console.error("Camera error:", error);
      }
    } else {
      cameraInputRef.current?.click();
    }
  };

  const handleSelectGallery = async () => {
    setShowImageSourceModal(false);
    if (Capacitor.isNativePlatform()) {
      try {
        const image = await Camera.getPhoto({
          quality: 90,
          allowEditing: false,
          resultType: CameraResultType.Base64,
          source: CameraSource.Photos,
        });
        if (image && image.base64String) {
          const blob = base64ToBlob(image.base64String, `image/${image.format}`);
          const file = new File([blob], `gallery_image.${image.format}`, { type: `image/${image.format}` });
          await processImageFile(file);
        }
      } catch (error) {
        console.error("Gallery error:", error);
      }
    } else {
      galleryInputRef.current?.click();
    }
  };

  const handleClearImage = (e) => {
    e.stopPropagation();
    setSelectedImage(null);
    setPreviewUrl(null);
    setVoiceText("");
    setIsAiDetected(false);
    if (cameraInputRef.current) cameraInputRef.current.value = "";
    if (galleryInputRef.current) galleryInputRef.current.value = "";
  };

  // compressImage는 ../utils/imageUtils.js에서 import

  const processImageFile = async (file) => {
    if (!file) return;

    // 재진입 가드: ref는 동기라 버튼 연타/병렬 흐름에서 이중 호출 차단
    if (analyzingRef.current) return;
    analyzingRef.current = true;

    // 1차 즉시 로딩 오버레이 및 배너 광고 활성화
    setIsLoading(true);
    startMessageCycling(true);
    let base64Image = null;
    try {
      const compressedFile = await compressImage(file, 50 * 1024, {
        maxDimension: 800,
        minQuality: 0.1,
      });
      setSelectedImage(compressedFile);
      setPreviewUrl(URL.createObjectURL(compressedFile));

      const reader = new FileReader();
      const base64Promise = new Promise((resolve) => {
        reader.onloadend = () => resolve(reader.result);
        reader.readAsDataURL(compressedFile);
      });
      base64Image = await base64Promise;

      const response = await fetch(`${API_BASE_URL}/food/quick-analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageBase64: base64Image.split(",")[1] }),
      });

      if (response.ok) {
        const data = await response.json();
        if (data.success && data.foodName) {
          // 결과 수신 후 화면 이동 직전에 3회당 1회 전면 광고 노출
          await checkAndTriggerQuickAd();

          // 이미지와 추출된 음식명을 가지고 바로 Confirm 페이지로 이동
          navigate("/food/confirm", {
            state: {
              imageBase64: base64Image.split(",")[1],
              initialFoodName: data.foodName,
            },
          });
        } else if (!data.success) {
          setAlertMsg(data.message || "유효한 음식 이미지가 아닙니다.");
          handleClearImage({ stopPropagation: () => {} });
          return;
        }
      } else {
        // 실패 시 빈칸으로 넘어감
        await checkAndTriggerQuickAd();
        navigate("/food/confirm", {
          state: {
            imageBase64: base64Image.split(",")[1],
            initialFoodName: "",
          },
        });
      }
    } catch (error) {
      await checkAndTriggerQuickAd();
      navigate("/food/confirm", {
        state: {
          imageBase64: base64Image?.split(",")[1] || null, // Ensure safety if failed earlier
          initialFoodName: "",
        },
      });
    } finally {
      stopMessageCycling();
      setIsLoading(false);
      analyzingRef.current = false;
    }
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (file) {
      await processImageFile(file);
    }
  };

  const startVoiceRecognition = async () => {
    try {
      if (Capacitor.isNativePlatform()) {
        const permResult = await SpeechRecognition.checkPermissions();
        if (permResult.speechRecognition !== "granted") {
          const reqResult = await SpeechRecognition.requestPermissions();
          if (reqResult.speechRecognition !== "granted") {
            setAlertMsg("마이크 권한이 필요합니다. 설정에서 마이크 권한을 허용해 주세요.");
            return;
          }
        }
        await SpeechRecognition.removeAllListeners();
        
        SpeechRecognition.addListener("partialResults", (data) => {
          if (data.matches && data.matches.length > 0) {
            setVoiceText(data.matches[0]);
          }
        });

        SpeechRecognition.addListener("listeningState", (data) => {
          console.log("Speech listeningState changed:", data.status);
          setIsListening(data.status === "started");
        });

        setIsListening(true);
        await SpeechRecognition.start({
          language: "ko-KR",
          maxResults: 1,
          prompt: "음식 이름을 말씀해 주세요",
          partialResults: true,
          popup: false,
        });
      } else {
        const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SR) {
          setAlertMsg("음성 인식이 지원되지 않는 환경입니다.");
          return;
        }
        const recognition = new SR();
        recognition.lang = "ko-KR";
        recognition.continuous = false;
        recognition.interimResults = false;
        recognition.onstart = () => setIsListening(true);
        recognition.onresult = (event) => {
          setVoiceText(event.results[0][0].transcript);
          setIsAiDetected(false);
          setIsListening(false);
        };
        recognition.onerror = () => setIsListening(false);
        recognition.onend = () => setIsListening(false);
        recognition.start();
        webRecognitionRef.current = recognition;
      }
    } catch (err) {
      console.error("Voice recognition error:", err);
      setIsListening(false);
      setAlertMsg("음성 인식 중 오류가 발생했습니다. 다시 시도해 주세요.");
    }
  };

  const toggleVoiceRecognition = async () => {
    try {
      if (isListening) {
        if (Capacitor.isNativePlatform()) {
          SpeechRecognition.stop().catch((e) => {
            console.error("SpeechRecognition.stop() failed:", e);
          });
        } else if (webRecognitionRef.current) {
          try {
            webRecognitionRef.current.stop();
          } catch (e) {
            console.error("Web Speech stop failed:", e);
          }
        }
        setIsListening(false);
      } else {
        await startVoiceRecognition();
      }
    } catch (err) {
      console.error("Toggle voice recognition error:", err);
      setIsListening(false);
    }
  };

  const openInputModal = (type) => {
    setVoiceText("");
    setIsListening(false);
    setModalInputType(type);
    setIsInputModalOpen(true);
    if (type === "voice") {
      setTimeout(() => {
        startVoiceRecognition();
      }, 300);
    }
  };

  const closeInputModal = async () => {
    setIsInputModalOpen(false);
    if (isListening) {
      if (Capacitor.isNativePlatform()) {
        SpeechRecognition.stop().catch((e) => {
          console.error("SpeechRecognition.stop() failed on close:", e);
        });
      } else if (webRecognitionRef.current) {
        try {
          webRecognitionRef.current.stop();
        } catch (e) {
          console.error("Web Speech stop failed on close:", e);
        }
      }
      setIsListening(false);
    }
  };

  const hasSavedMedicines = () => savedMedicinesCount > 0;

  const handleAnalyzeClick = async () => {
    if (!voiceText.trim() && !selectedImage) {
      setAlertMsg("음식 이름을 입력하거나 사진을 선택해주세요.");
      return;
    }
    if (!hasSavedMedicines()) {
      setShowNoMedicineModal(true);
      return;
    }
    await startAnalysis();
  };

  const startAnalysis = async () => {
    // 재진입 가드: ref는 동기라 캐시 히트 즉시 navigate 경로의 중복 호출도 차단
    if (analyzingRef.current) return;
    analyzingRef.current = true;

    setIsLoading(true);
    const isImageAnalysis = !!selectedImage;
    setAnalysisType(isImageAnalysis ? "image" : "text");
    startMessageCycling(isImageAnalysis);

    try {
      const foodNameKey = voiceText.trim();
      const profile = getUserProfile();
      const savedDiseasesStr = localStorage.getItem("selectedDiseases");
      const diseases = savedDiseasesStr ? JSON.parse(savedDiseasesStr) : [];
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

      if (cached) {
        let base64Data = null;
        if (selectedImage) {
          const reader = new FileReader();
          const base64Promise = new Promise((resolve) => {
            reader.onloadend = () => resolve(reader.result);
            reader.readAsDataURL(selectedImage);
          });
          const base64Result = await base64Promise;
          base64Data = base64Result.split(",")[1];
        }

        // 캐시 히트 시에도 화면 이동 직전에 3회당 1회 전면 광고 노출
        await checkAndTriggerQuickAd();

        navigate("/food/quick-result", {
          state: {
            foodName: foodNameKey,
            score: cached.score,
            analysis: cached.analysis,
            detailedAnalysis: cached,
            analysisId: cached.id,
            category: cached.category,
            imageBase64: base64Data,
          },
        });
        setIsLoading(false);
        return;
      }

      let result = await simpleAnalyzeFoodByText(voiceText.trim());

      const navigationData = {
        foodName: result.data?.foodName || result.foodName,
        imageUrl: result.data?.imageUrl || result.imageUrl,
        imageBase64: isImageAnalysis
          ? await (async () => {
              const reader = new FileReader();
              const base64Promise = new Promise((resolve) => {
                reader.onloadend = () => resolve(reader.result);
                reader.readAsDataURL(selectedImage);
              });
              const res = await base64Promise;
              return res.split(",")[1];
            })()
          : null,
        score: result.data?.score || result.score,
        analysis: result.data?.analysis || result.analysis,
        detailedAnalysis:
          result.data?.detailedAnalysis || result.detailedAnalysis,
        analysisId: result.data?.id || result.id,
        category: result.data?.category || result.category,
      };

      if (!navigationData.foodName || !navigationData.score) {
        setAlertMsg("분석 데이터가 완전하지 않습니다. 다시 시도해주세요.");
        return;
      }

      // 이미지 기반 분석에 한해, 사용자가 촬영/선택한 사진을 analysisId 기준으로 기기에 로컬 저장.
      // (텍스트/음성 검색은 사진이 없으므로 건너뜀) 저장 실패가 화면 이동을 막지 않도록 try/catch 가드.
      if (
        isImageAnalysis &&
        navigationData.analysisId &&
        navigationData.imageBase64
      ) {
        try {
          await saveLocalFoodImage(
            navigationData.analysisId,
            navigationData.imageBase64,
          );
        } catch (e) {
          console.warn("[Main] 로컬 음식 사진 저장 실패(무시):", e);
        }
      }

      // AI 분석 완료 후 결과 페이지 진입 바로 직전에 3회당 1회 전면 광고 노출
      await checkAndTriggerQuickAd();

      navigate("/food/quick-result", { state: navigationData });
    } catch (error) {
      const errorMessage =
        error.response?.data?.message ||
        error.message ||
        "음식 분석 중 오류가 발생했습니다.";
      if (error.code === "ERR_NETWORK") {
        setAlertMsg(
          "서버에 연결할 수 없습니다. 백엔드 서버가 실행 중인지 확인해주세요.",
        );
      } else if (
        error.response?.status === 400 &&
        errorMessage.includes("음식이나")
      ) {
        setAlertMsg(errorMessage);
        handleClearImage({ stopPropagation: () => {} });
      } else {
        setAlertMsg(`분석 오류: ${errorMessage}\n\n다시 시도해주세요.`);
      }
    } finally {
      stopMessageCycling();
      setIsLoading(false);
      setAnalysisType(null);
      analyzingRef.current = false;
    }
  };

  const handleStartAnalysisFromModal = async () => {
    setShowNoMedicineModal(false);
    await startAnalysis();
  };

  const handleRegisterMedicine = () => {
    setShowNoMedicineModal(false);
    navigate("/medicine/add");
  };


  return (
    <>
      <style>{`
        .lens-glow {
            box-shadow: 0 0 0 1px rgba(173, 29, 125, 0.1), 
                        inset 0 0 20px rgba(173, 29, 125, 0.05);
        }
        .background-rings {
          position: absolute;
          top: -430px;
          left: 50%;
          width: 1360px;
          height: 1360px;
          transform: translateX(-50%);
          border-radius: 50%;
          pointer-events: none;
          opacity: 0.8;
          background: radial-gradient(
            circle,
            transparent 0 108px,
            rgba(133, 140, 160, 0.11) 108px 109.5px,
            transparent 109.5px 170px,
            rgba(133, 140, 160, 0.098) 170px 171.5px,
            transparent 171.5px 242px,
            rgba(133, 140, 160, 0.088) 242px 243.5px,
            transparent 243.5px 328px,
            rgba(133, 140, 160, 0.076) 328px 329.5px,
            transparent 329.5px 430px,
            rgba(133, 140, 160, 0.064) 430px 431.5px,
            transparent 431.5px 552px,
            rgba(133, 140, 160, 0.052) 552px 553.5px,
            transparent 553.5px 698px,
            rgba(133, 140, 160, 0.042) 698px 699.5px,
            transparent 699.5px 870px,
            rgba(133, 140, 160, 0.034) 870px 871.5px,
            transparent 871.5px 100%
          );
        }
        @keyframes spin-glow {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
        }
        .rotating-shadow {
            position: absolute;
            inset: -6px;
            border-radius: 50%;
            background: conic-gradient(
                from 0deg,
                #FD8003,
                #FF9800,
                #ED9E5B,
                #FD8003
            );
            filter: blur(10px);
            opacity: 0.75;
            animation: spin-glow 4s linear infinite;
        }
        .animated-camera-circle {
          width: 140px;
          height: 140px;
          border-radius: 50%;
          background: linear-gradient(135deg, #FD8803 0%, #FA7503 100%);
          display: flex;
          align-items: center;
          justify-content: center;
          position: relative;
          box-shadow: 0 10px 25px rgba(253, 128, 3, 0.4);
          transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
        }
      `}</style>
      {/* Header */}
      <header className="flex justify-end p-4 h-16 items-center sticky top-0 z-30 bg-surface/70 backdrop-blur-[12px] border-b border-surface-container/30">
        <button
          onClick={() => navigate("/settings")}
          className="text-on-surface-variant p-2 rounded-full hover:bg-surface-container/50 transition-colors"
          aria-label="Settings"
        >
          <span
            className="material-symbols-outlined"
            style={{ fontSize: "28px" }}
          >
            settings
          </span>
        </button>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col px-8 pt-12 pb-10 relative z-10 w-full h-full min-h-[calc(100vh-140px)]">
        <div className="background-rings"></div>
        {/* Section Greeting */}
        <h1 className="font-headline text-[26px] font-semibold text-on-surface mb-16 text-center leading-tight tracking-tight">
          무엇을 드시려고 하세요?
        </h1>

        {/* Camera Lens Area */}
        <div className="flex flex-col items-center mb-12">
          <div
            className="relative group cursor-pointer"
            onClick={handleCameraClick}
          >
            <div className="rotating-shadow"></div>
            <button
              aria-label="Open Camera"
              className="relative w-[210px] h-[210px] rounded-full bg-white lens-glow flex items-center justify-center overflow-hidden transition-all duration-500 hover:scale-[1.02] active:scale-95"
            >
              <div className="absolute top-4 left-10 w-16 h-8 bg-white/40 blur-xl rounded-full rotate-[-30deg] z-20"></div>

              {previewUrl ? (
                <>
                  <img
                    src={previewUrl}
                    alt="Preview"
                    className="w-full h-full object-cover z-10 relative rounded-full"
                  />
                  {/* Delete Badge Overlay */}
                  <div
                    className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity z-30"
                    onClick={handleClearImage}
                  >
                    <div className="bg-error text-on-error p-3 rounded-full flex shadow-lg hover:bg-error/90 active:scale-95 transition-transform">
                      <span
                        className="material-symbols-outlined"
                        style={{
                          fontSize: "32px",
                          fontVariationSettings: "'FILL' 1",
                        }}
                      >
                        delete
                      </span>
                    </div>
                  </div>
                </>
              ) : (
                <div className="animated-camera-circle">
                  <img
                    src={medieatSymbol}
                    alt="메디잇 음식 체크"
                    className="w-[76px] h-[76px] object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.18)] transition-transform duration-300 group-hover:scale-110"
                  />
                </div>
              )}
            </button>
          </div>

          <p className="mt-5 text-center drop-shadow-sm">
            <span className="block text-[14px] font-bold text-on-surface-variant">
              위의 버튼을 클릭해서
            </span>
            <span className="block text-[16px] font-bold text-[#FD8003]">
              음식이나, 약을 촬영해주세요!
            </span>
          </p>

          <p className="mt-8 text-[13px] text-on-surface-variant font-medium bg-surface-container-low/50 px-5 py-2.5 rounded-full border border-surface-container">
            <span className="text-caution mr-1.5">⚠️</span> AI 분석 결과는 다를
            수 있습니다
          </p>

          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            style={{ display: "none" }}
            onChange={handleFileChange}
          />
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            style={{ display: "none" }}
            onChange={handleFileChange}
          />
        </div>

        {/* 입력 방식 선택 버튼 (2가지 버튼형) */}
        <div className="flex gap-4 w-full mb-10">
          {/* 음성으로 입력 버튼 */}
          <button
            onClick={() => openInputModal("voice")}
            className="flex-1 bg-white border border-surface-container rounded-[24px] p-4 flex items-center gap-3.5 shadow-[0_4px_12px_-2px_rgba(0,0,0,0.04)] active:scale-[0.98] transition-all text-left"
          >
            <div className="w-[46px] h-[46px] rounded-[16px] bg-[#f5efe6] flex items-center justify-center text-[#4a3e3d] shrink-0">
              <span
                className="material-symbols-outlined"
                style={{ fontSize: "24px", fontVariationSettings: "'FILL' 1" }}
              >
                mic
              </span>
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-bold text-[16px] text-[#2c201f] leading-tight whitespace-nowrap">
                음성
              </span>
              <span className="text-[12px] text-[#8e8281] mt-0.5 font-medium whitespace-nowrap">
                말로 입력
              </span>
            </div>
          </button>

          {/* 직접 입력 버튼 */}
          <button
            onClick={() => openInputModal("text")}
            className="flex-1 bg-white border border-surface-container rounded-[24px] p-4 flex items-center gap-3.5 shadow-[0_4px_12px_-2px_rgba(0,0,0,0.04)] active:scale-[0.98] transition-all text-left"
          >
            <div className="w-[46px] h-[46px] rounded-[16px] bg-[#f5efe6] flex items-center justify-center text-[#4a3e3d] shrink-0">
              <span
                className="material-symbols-outlined"
                style={{ fontSize: "24px", fontVariationSettings: "'FILL' 1" }}
              >
                keyboard
              </span>
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-bold text-[16px] text-[#2c201f] leading-tight whitespace-nowrap">
                텍스트
              </span>
              <span className="text-[12px] text-[#8e8281] mt-0.5 font-medium whitespace-nowrap">
                이름 검색
              </span>
            </div>
          </button>
        </div>
        {/* 최근 분석 이력 섹션 */}
        {recentHistory.length > 0 && (
          <section className="px-6 pb-6 w-full">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-[14px] font-bold text-on-surface-variant uppercase tracking-wider flex items-center gap-2">
                <span
                  className="material-symbols-outlined text-[18px] text-secondary"
                  style={{ fontVariationSettings: "'FILL' 1" }}
                >
                  history
                </span>
                최근 분석 이력
              </h2>
              <button
                onClick={() =>
                  navigate("/settings/history", { state: { tab: "food" } })
                }
                className="flex items-center gap-0.5 text-[13px] font-semibold text-secondary active:opacity-70 transition-opacity"
              >
                더보기
                <span className="material-symbols-outlined text-[16px]">
                  chevron_right
                </span>
              </button>
            </div>
            <div className="flex flex-col gap-2">
              {recentHistory.map((item) => {
                const score = item.score || 0;
                const color =
                  score >= 70
                    ? "text-[#22c55e]"
                    : score >= 40
                      ? "text-caution"
                      : "text-error";
                const bg =
                  score >= 70
                    ? "bg-[#f0fdf4]"
                    : score >= 40
                      ? "bg-[#FFFBEB]"
                      : "bg-[#FEF2F2]";
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      const hasDetailed =
                        item.detailed_analysis || item.detailed_analysis_json;
                      const path = hasDetailed
                        ? "/result2"
                        : "/food/quick-result";
                      navigate(path, {
                        state: {
                          foodName: item.food_name,
                          score: item.score,
                          analysis: item.analysis,
                          imageUrl: item.image_url,
                          analysisId: item.id,
                          detailedAnalysis: hasDetailed
                            ? typeof hasDetailed === "string"
                              ? JSON.parse(hasDetailed)
                              : hasDetailed
                            : null,
                          useStreaming: !hasDetailed, // 이미 있으면 스트리밍 안 함
                        },
                      });
                    }}
                    className={`w-full flex items-center justify-between px-4 py-3 rounded-2xl ${bg} border border-surface-container/50 active:scale-[0.98] transition-transform`}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className="material-symbols-outlined text-on-surface-variant text-[20px]"
                        style={{ fontVariationSettings: "'FILL' 1" }}
                      >
                        restaurant
                      </span>
                      <span className="text-[16px] font-semibold text-on-surface">
                        {item.food_name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`text-[15px] font-bold ${color}`}>
                        {score}점
                      </span>
                      <span className="material-symbols-outlined text-outline text-[18px]">
                        chevron_right
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </main>

      {/* Analysis Loading Overlay */}
      <AnalysisLoadingOverlay
        isOpen={isLoading}
        stages={analysisStages}
        progress={analysisProgress}
      />

      {/* Modals */}
      <NoMedicineAlertModal
        isOpen={showNoMedicineModal}
        onStartAnalysis={handleStartAnalysisFromModal}
        onRegisterMedicine={handleRegisterMedicine}
      />
      <ImageSourceModal
        isOpen={showImageSourceModal}
        onClose={() => setShowImageSourceModal(false)}
        onSelectCamera={handleSelectCamera}
        onSelectGallery={handleSelectGallery}
      />
      <AppAlertModal
        isOpen={!!alertMsg}
        message={alertMsg}
        onClose={() => setAlertMsg(null)}
      />

      {/* 입력 레이어 팝업 */}
      {isInputModalOpen && (
        <>
          {/* 오버레이 */}
          <div
            className="fixed inset-0 bg-on-surface/50 backdrop-blur-[2px] z-[100]"
            onClick={closeInputModal}
          />
          {/* 팝업 */}
          <div className="fixed inset-x-4 top-[20%] z-[101] max-w-sm mx-auto">
            <div className="bg-surface-container-lowest rounded-[28px] p-6 shadow-[0_8px_40px_rgba(0,0,0,0.15)] flex flex-col gap-4">
              <div className="flex justify-between items-center">
                <h3 className="font-headline text-[18px] font-bold text-on-surface">
                  {modalInputType === "voice" ? "음성으로 음식 검색" : "음식 이름 직접 입력"}
                </h3>
                <button
                  onClick={closeInputModal}
                  className="text-on-surface-variant p-1 rounded-full hover:bg-surface-container transition-colors"
                >
                  <span className="material-symbols-outlined" style={{ fontSize: "20px" }}>
                    close
                  </span>
                </button>
              </div>

              {modalInputType === "text" ? (
                <div className="relative bg-white rounded-2xl flex items-center px-4 h-[56px] border border-surface-container shadow-[inset_0_1px_2px_rgba(0,0,0,0.05)] focus-within:border-secondary/40 transition-all duration-300">
                  <input
                    ref={modalInputRef}
                    type="text"
                    value={voiceText}
                    onChange={(e) => setVoiceText(e.target.value)}
                    placeholder="음식 이름을 입력하세요."
                    className="flex-1 bg-transparent border-none focus:ring-0 text-[16px] text-on-surface placeholder:text-on-surface-variant/40 py-0 px-0 h-full w-full"
                  />
                </div>
              ) : (
                <div className="flex flex-col items-center gap-6 py-2">
                  {/* 마이크 비주얼 영역 */}
                  <div className="relative w-28 h-28 flex items-center justify-center">
                    {isListening && (
                      <>
                        <div className="absolute inset-0 bg-[#FF3D00]/20 rounded-full animate-ripple-1" />
                        <div className="absolute inset-0 bg-[#FF3D00]/20 rounded-full animate-ripple-2" />
                        <div className="absolute inset-0 bg-[#FF3D00]/20 rounded-full animate-ripple-3" />
                      </>
                    )}
                    <button
                      onClick={toggleVoiceRecognition}
                      aria-label="Toggle Voice Input"
                      className={`relative z-10 w-20 h-20 rounded-full flex items-center justify-center transition-all duration-300 shadow-md ${
                        isListening
                          ? "bg-[#FF3D00] text-white scale-105"
                          : "bg-surface text-[#4a3e3d] border border-surface-container hover:bg-surface-variant"
                      }`}
                    >
                      <span
                        className="material-symbols-outlined"
                        style={{ fontSize: "36px", fontVariationSettings: "'FILL' 1" }}
                      >
                        {isListening ? "graphic_eq" : "mic"}
                      </span>
                    </button>
                  </div>

                  {/* 상태 메시지 및 가이드 */}
                  <div className="text-center flex flex-col gap-1">
                    <p className={`text-[15px] font-bold transition-all duration-300 ${isListening ? "text-[#FF3D00] animate-pulse" : "text-on-surface-variant"}`}>
                      {isListening ? "음성을 듣고 있어요..." : "음성 인식이 일시정지됨"}
                    </p>
                    <p className="text-[12px] text-on-surface-variant/60">
                      {isListening ? "음식 이름을 말씀해 주세요." : "마이크 버튼을 눌러 다시 말하기"}
                    </p>
                  </div>

                  {/* 실시간 / 최종 인식 텍스트 편집 영역 */}
                  <div className="w-full flex flex-col gap-1.5">
                    <label className="text-[12px] font-bold text-on-surface-variant/70 px-1 self-start">인식 결과</label>
                    <div className="relative bg-white rounded-2xl flex items-center px-4 w-full h-[56px] border border-surface-container shadow-[inset_0_1px_2px_rgba(0,0,0,0.05)] focus-within:border-secondary/40 transition-all duration-300">
                      <input
                        type="text"
                        value={voiceText}
                        onChange={(e) => setVoiceText(e.target.value)}
                        disabled={isListening}
                        placeholder={isListening ? "듣고 있는 중입니다..." : "이곳을 터치하여 수정 가능"}
                        className="flex-1 bg-transparent border-none focus:ring-0 text-[16px] text-on-surface placeholder:text-on-surface-variant/40 py-0 px-0 h-full w-full"
                      />
                      {voiceText && !isListening && (
                        <button
                          onClick={() => setVoiceText("")}
                          className="text-on-surface-variant/60 p-1 hover:text-on-surface transition-colors"
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: "20px" }}>
                            cancel
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              <button
                onClick={async () => {
                  if (!voiceText.trim()) return;
                  closeInputModal();
                  await handleAnalyzeClick();
                }}
                disabled={!voiceText.trim() || isLoading}
                className="w-full h-[52px] bg-gradient-to-b from-on-surface to-primary text-surface-container-lowest rounded-2xl font-bold text-[16px] flex items-center justify-center shadow active:scale-[0.98] transition-all disabled:opacity-50 disabled:active:scale-100"
              >
                {isLoading ? "분석 중..." : "분석하기"}
              </button>
            </div>
          </div>
        </>
      )}
    </>
  );
};

export default Main;
