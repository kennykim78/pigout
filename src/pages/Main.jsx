import { useRef, useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import NoMedicineAlertModal from "../components/NoMedicineAlertModal";
import ImageSourceModal from "../components/ImageSourceModal";
import AnalysisLoadingOverlay from "../components/AnalysisLoadingOverlay";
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
import checkyakCamera from "../assets/images/checkyak_camera.svg";

const TEXT_ANALYSIS_MESSAGES = [
  { name: "데이터 분석중입니다.", icon: "📊" },
  { name: "PigAI가 열심히 분석중입니다.", icon: "🐷" },
  { name: "영양 성분을 확인하고 있습니다.", icon: "🥗" },
  { name: "건강 정보를 수집하고 있습니다.", icon: "🏥" },
  { name: "최종 결과를 정리합니다.", icon: "✨" },
];

const IMAGE_ANALYSIS_MESSAGES = [
  { name: "요청하신 이미지를 분석중입니다.", icon: "📸" },
  { name: "PigAI가 분석중입니다.", icon: "🐷" },
  { name: "이미지에서 음식을 인식하고 있습니다.", icon: "🔍" },
  { name: "영양 정보를 분석합니다.", icon: "🥗" },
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
  const [isAiDetected, setIsAiDetected] = useState(false);
  const [analysisType, setAnalysisType] = useState(null);
  const [analysisStages, setAnalysisStages] = useState([]);
  const [analysisProgress, setAnalysisProgress] = useState(0);
  const stageIntervalRef = useRef(null);
  const navigate = useNavigate();
  const [recentHistory, setRecentHistory] = useState([]);
  const [recentMedHistory, setRecentMedHistory] = useState([]);

  const startMessageCycling = useCallback((isImage) => {
    const messages = isImage ? IMAGE_ANALYSIS_MESSAGES : TEXT_ANALYSIS_MESSAGES;
    let currentIndex = 0;
    setAnalysisStages([{ key: 0, ...messages[0], status: "loading" }]);
    setAnalysisProgress(10);
    stageIntervalRef.current = setInterval(() => {
      currentIndex = (currentIndex + 1) % messages.length;
      setAnalysisStages([
        { key: currentIndex, ...messages[currentIndex], status: "loading" },
      ]);
      setAnalysisProgress((prev) => Math.min(prev + 10, 95));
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

    try {
      const stored = JSON.parse(
        localStorage.getItem("checkyak-medicine-history") || "[]",
      );
      setRecentMedHistory(stored.slice(0, 5));
    } catch (e) {
      setRecentMedHistory([]);
    }
  }, [setMedicines]);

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

  const handleClearImage = (e) => {
    e.stopPropagation();
    setSelectedImage(null);
    setPreviewUrl(null);
    setVoiceText("");
    setIsAiDetected(false);
    if (cameraInputRef.current) cameraInputRef.current.value = "";
    if (galleryInputRef.current) galleryInputRef.current.value = "";
  };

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

          let quality = 0.9;
          const tryCompress = () => {
            canvas.toBlob(
              (blob) => {
                if (blob.size <= maxSizeInBytes || quality <= 0.1) {
                  resolve(
                    new File([blob], file.name, {
                      type: "image/jpeg",
                      lastModified: Date.now(),
                    }),
                  );
                } else {
                  quality -= 0.1;
                  tryCompress();
                }
              },
              "image/jpeg",
              quality,
            );
          };
          tryCompress();
        };
        img.onerror = reject;
      };
      reader.onerror = reject;
    });
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (file) {
      setIsLoading(true);
      try {
        const compressedFile = await compressImage(file, 50 * 1024);
        setSelectedImage(compressedFile);
        setPreviewUrl(URL.createObjectURL(compressedFile));

        const reader = new FileReader();
        const base64Promise = new Promise((resolve) => {
          reader.onloadend = () => resolve(reader.result);
          reader.readAsDataURL(compressedFile);
        });
        const base64Image = await base64Promise;

        const response = await fetch(`${API_BASE_URL}/food/quick-analyze`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ imageBase64: base64Image.split(",")[1] }),
        });

        if (response.ok) {
          const data = await response.json();
          if (data.success && data.foodName) {
            // 이미지와 추출된 음식명을 가지고 바로 Confirm 페이지로 이동
            navigate("/food/confirm", {
              state: {
                imageBase64: base64Image.split(",")[1],
                initialFoodName: data.foodName,
              },
            });
          } else if (!data.success) {
            alert(data.message || "유효한 음식 이미지가 아닙니다.");
            handleClearImage({ stopPropagation: () => {} });
            return;
          }
        } else {
          // 실패 시 빈칸으로 넘어감
          navigate("/food/confirm", {
            state: {
              imageBase64: base64Image.split(",")[1],
              initialFoodName: "",
            },
          });
        }
      } catch (error) {
        navigate("/food/confirm", {
          state: {
            imageBase64: base64Image?.split(",")[1] || null, // Ensure safety if failed earlier
            initialFoodName: "",
          },
        });
      } finally {
        setIsLoading(false);
      }
    }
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

    recognition.onstart = () => setIsListening(true);
    recognition.onresult = (event) => {
      setVoiceText(event.results[0][0].transcript);
      setIsAiDetected(false);
      setIsListening(false);
    };
    recognition.onerror = (event) => {
      setIsListening(false);
      if (event.error === "no-speech") {
        alert("음성이 감지되지 않았습니다.");
      } else if (event.error === "not-allowed") {
        alert("마이크 권한이 필요합니다.");
      }
    };
    recognition.onend = () => setIsListening(false);
    recognition.start();
  };

  const hasSavedMedicines = () => savedMedicinesCount > 0;

  const handleAnalyzeClick = async () => {
    if (!voiceText.trim() && !selectedImage) {
      alert("음식 이름을 입력하거나 사진을 선택해주세요.");
      return;
    }
    if (!hasSavedMedicines()) {
      setShowNoMedicineModal(true);
      return;
    }
    await startAnalysis();
  };

  const startAnalysis = async () => {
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
        navigate("/food/quick-result", {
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

      let result = await simpleAnalyzeFoodByText(voiceText.trim());

      const navigationData = {
        foodName: result.data?.foodName || result.foodName,
        imageUrl: result.data?.imageUrl || result.imageUrl,
        score: result.data?.score || result.score,
        analysis: result.data?.analysis || result.analysis,
        detailedAnalysis:
          result.data?.detailedAnalysis || result.detailedAnalysis,
        analysisId: result.data?.id || result.id,
        category: result.data?.category || result.category,
      };

      if (!navigationData.foodName || !navigationData.score) {
        alert("분석 데이터가 완전하지 않습니다. 다시 시도해주세요.");
        return;
      }
      navigate("/food/quick-result", { state: navigationData });
    } catch (error) {
      const errorMessage =
        error.response?.data?.message ||
        error.message ||
        "음식 분석 중 오류가 발생했습니다.";
      if (error.code === "ERR_NETWORK") {
        alert(
          "서버에 연결할 수 없습니다. 백엔드 서버가 실행 중인지 확인해주세요.",
        );
      } else if (
        error.response?.status === 400 &&
        errorMessage.includes("음식이나")
      ) {
        alert(errorMessage);
        handleClearImage({ stopPropagation: () => {} });
      } else {
        alert(`분석 오류: ${errorMessage}\n\n다시 시도해주세요.`);
      }
    } finally {
      stopMessageCycling();
      setIsLoading(false);
      setAnalysisType(null);
    }
  };

  const handleStartAnalysisFromModal = async () => {
    setShowNoMedicineModal(false);
    await startAnalysis();
  };

  const handleRegisterMedicine = () => {
    setShowNoMedicineModal(false);
    navigate("/medicine");
  };

  const canAnalyze = voiceText.trim() || selectedImage;

  return (
    <>
      <style>{`
        .lens-glow {
            box-shadow: 0 0 0 1px rgba(173, 29, 125, 0.1), 
                        inset 0 0 20px rgba(173, 29, 125, 0.05);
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
                #ad1d7d,
                #ff9800,
                #3b82f6,
                #ad1d7d
            );
            filter: blur(10px);
            opacity: 0.7;
            animation: spin-glow 4s linear infinite;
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
                <img
                  src={checkyakCamera}
                  alt="Camera"
                  className="w-[84px] h-[84px] relative z-10 opacity-90"
                  style={{
                    filter: "drop-shadow(0 4px 6px rgba(173, 29, 125, 0.15))",
                  }}
                />
              )}
            </button>
          </div>

          <p className="mt-5 text-[16px] font-bold text-secondary text-center drop-shadow-sm">
            음식이나, 약을 촬영해주세요!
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

        {/* Text Input */}
        <div className="mt-auto mb-8 w-full">
          {isAiDetected && (
            <p className="text-secondary text-sm font-semibold mb-2 ml-1 animate-pulse">
              * AI 인식명: 수정 가능합니다
            </p>
          )}
          <div className="relative bg-white rounded-2xl flex items-center px-5 h-[60px] border border-surface-container shadow-[0_4px_12px_-2px_rgba(0,0,0,0.04)] focus-within:border-secondary/40 transition-all duration-300">
            <input
              type="text"
              value={voiceText}
              onChange={(e) => {
                setVoiceText(e.target.value);
                if (isAiDetected) setIsAiDetected(false);
              }}
              placeholder="음식 이름을 입력하세요"
              className="flex-1 bg-transparent border-none focus:ring-0 text-[17px] text-on-surface placeholder:text-on-surface-variant/60 py-0 px-0 h-full w-full"
            />
            <button
              onClick={handleVoiceClick}
              aria-label="Voice Input"
              className={`${
                isListening ? "text-secondary scale-110" : "text-secondary/80"
              } p-2 -mr-1 hover:text-secondary transition-all`}
            >
              <span
                className="material-symbols-outlined"
                style={{ fontSize: "26px", fontVariationSettings: "'FILL' 1" }}
              >
                {isListening ? "graphic_eq" : "mic"}
              </span>
            </button>
          </div>
        </div>

        {/* CTA Button */}
        {canAnalyze && (
          <button
            onClick={handleAnalyzeClick}
            disabled={isLoading}
            className="w-full h-[58px] bg-gradient-to-b from-on-surface to-primary text-surface-container-lowest rounded-2xl font-semibold text-[18px] flex items-center justify-center shadow-lg hover:shadow-xl transition-all duration-300 active:scale-[0.98] disabled:opacity-70 disabled:active:scale-100"
          >
            {isLoading ? "분석 중..." : "분석하기"}
          </button>
        )}
      </main>

      {/* 최근 분석 이력 섹션 */}
      {recentHistory.length > 0 && (
        <section className="px-6 pb-6 w-full">
          <h2 className="text-[14px] font-bold text-on-surface-variant uppercase tracking-wider mb-3 flex items-center gap-2">
            <span
              className="material-symbols-outlined text-[18px] text-secondary"
              style={{ fontVariationSettings: "'FILL' 1" }}
            >
              history
            </span>
            최근 분석 이력
          </h2>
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
                  onClick={() =>
                    navigate("/food/quick-result", {
                      state: {
                        foodName: item.food_name,
                        score: item.score,
                        analysis: item.analysis,
                        imageUrl: item.image_url,
                        analysisId: item.id,
                        detailedAnalysis: item.detailed_analysis || null,
                        useStreaming: false,
                      },
                    })
                  }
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

      {/* 최근 약 분석 이력 섹션 */}
      {recentMedHistory.length > 0 && (
        <section className="px-6 pb-6 w-full">
          <h2 className="text-[14px] font-bold text-on-surface-variant uppercase tracking-wider mb-3 flex items-center gap-2">
            <span
              className="material-symbols-outlined text-[18px] text-secondary"
              style={{ fontVariationSettings: "'FILL' 1" }}
            >
              history
            </span>
            최근 약 분석 이력
          </h2>
          <div className="flex flex-col gap-2">
            {recentMedHistory.map((item) => (
              <button
                key={item.id}
                onClick={() =>
                  navigate("/medicine/quick-result", {
                    state: {
                      analysisData: {
                        success: true,
                        verifiedMedicines:
                          item.verifiedMedicines ||
                          (item.medicines || []).map((name) => ({
                            detectedName: name,
                            apiMatch: {
                              itemName: name,
                              entpName: "",
                              itemSeq: "",
                            },
                          })),
                        analysis: item.analysis || "",
                        detailedAnalysis: item.detailedAnalysis || null,
                      },
                      inputImage: item.inputImage || null,
                      medicines: item.currentMedicines || [],
                    },
                  })
                }
                className="w-full flex items-center justify-between px-4 py-3 rounded-2xl bg-surface-container-lowest border border-surface-container/50 active:scale-[0.98] transition-transform"
              >
                <div className="flex items-center gap-3 overflow-hidden">
                  <span
                    className="material-symbols-outlined text-on-surface-variant text-[20px]"
                    style={{ fontVariationSettings: "'FILL' 1" }}
                  >
                    medication
                  </span>
                  <span className="text-[14px] font-semibold text-on-surface truncate">
                    {(item.medicines || []).join(", ")}
                  </span>
                </div>
                <span className="material-symbols-outlined text-outline text-[18px]">
                  chevron_right
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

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
    </>
  );
};

export default Main;
