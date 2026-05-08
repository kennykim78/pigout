import { useRef, useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useMedicineStore } from "../store/medicineStore";
import {
  getMyMedicines,
  deleteMedicine,
  analyzeMedicineImage,
  searchMedicine,
} from "../services/api";
import ImageSourceModal from "../components/ImageSourceModal";
import AnalysisLoadingOverlay from "../components/AnalysisLoadingOverlay";
import checkyakCamera from "../assets/images/checkyak_camera.svg";

const Medicine = () => {
  const navigate = useNavigate();
  const {
    medicines,
    setMedicines,
    deleteMedicine: removeFromStore,
  } = useMedicineStore();

  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);

  const [isListening, setIsListening] = useState(false);
  const [voiceText, setVoiceText] = useState("");
  const [selectedImage, setSelectedImage] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [showImageSourceModal, setShowImageSourceModal] = useState(false);

  const [analysisStages, setAnalysisStages] = useState([]);
  const [analysisProgress, setAnalysisProgress] = useState(0);
  const stageIntervalRef = useRef(null);
  const [recentMedHistory, setRecentMedHistory] = useState([]);

  const TEXT_ANALYSIS_MESSAGES = [
    { name: "입력하신 내용을 확인하고 있습니다.", icon: "📝" },
    { name: "내용을 면밀하게 분석중입니다.", icon: "🔍" },
    { name: "필요한 정보를 매칭하는 중입니다.", icon: "⚙️" },
    { name: "최종 결과를 정리하고 있습니다.", icon: "✨" },
  ];

  const IMAGE_ANALYSIS_MESSAGES = [
    { name: "이미지의 내용을 확인하기 위해", icon: "📸" },
    { name: "이미지를 면밀하게 분석중입니다.", icon: "🔍" },
    { name: "필요한 정보를 매칭하는 중입니다.", icon: "⚙️" },
    { name: "최종 결과를 정리하고 있습니다.", icon: "✨" },
  ];

  const startMessageCycling = useCallback((isImage = true) => {
    const messages = isImage ? IMAGE_ANALYSIS_MESSAGES : TEXT_ANALYSIS_MESSAGES;
    let currentIndex = 0;
    setAnalysisStages([{ key: 0, ...messages[0], status: "loading" }]);
    setAnalysisProgress(10);
    stageIntervalRef.current = setInterval(() => {
      currentIndex = (currentIndex + 1) % messages.length;
      setAnalysisStages([
        {
          key: currentIndex,
          ...messages[currentIndex],
          status: "loading",
        },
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
    const loadMedicines = async () => {
      try {
        const data = await getMyMedicines(true);
        if (Array.isArray(data)) {
          setMedicines(data);
        }
      } catch (error) {
        console.error("Failed to load medicines:", error);
      }
    };
    loadMedicines();

    // #9: localStorage에서 최근 약 분석 이력 로드
    try {
      const stored = JSON.parse(
        localStorage.getItem("checkyak-medicine-history") || "[]",
      );
      setRecentMedHistory(stored.slice(0, 5));
    } catch (e) {}
  }, [setMedicines]);

  const handleDeleteMedicine = async (id) => {
    if (!confirm("이 약을 삭제하시겠습니까?")) return;
    try {
      await deleteMedicine(id);
      removeFromStore(id);
    } catch (error) {
      alert("삭제에 실패했습니다.");
    }
  };

  const handleCameraClick = () => {
    setShowImageSourceModal(true);
  };

  const handleClearImage = (e) => {
    if (e) e.stopPropagation();
    setSelectedImage(null);
    setPreviewUrl(null);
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
          const maxDimension = 1280; // Text recognition works better with slightly higher res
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
                if (blob.size <= maxSizeInBytes || quality <= 0.3) {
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

  const analyzeImageAndNavigate = async (file) => {
    setIsLoading(true);
    startMessageCycling(true);
    try {
      const compressedFile = await compressImage(file, 50 * 1024);
      const preview = URL.createObjectURL(compressedFile);
      setSelectedImage(compressedFile);
      setPreviewUrl(preview);

      const reader = new FileReader();
      const base64Promise = new Promise((resolve) => {
        reader.onloadend = () => resolve(reader.result);
        reader.readAsDataURL(compressedFile);
      });
      const base64Result = await base64Promise;
      const base64Data = base64Result.split(",")[1];
      const mimeType = compressedFile.type || "image/jpeg";

      const result = await analyzeMedicineImage(base64Data, mimeType);

      if (result.success) {
        // navigate 전에 먼저 상태 정리 (메모리 누수 방지)
        stopMessageCycling();
        setIsLoading(false);
        navigate("/medicine/confirm", {
          state: {
            analysisData: result,
            inputImage: preview,
            medicines,
          },
        });
      } else {
        alert(
          result.message || "이미지 분석에 실패했습니다. 다시 시도해주세요.",
        );
        handleClearImage();
        stopMessageCycling();
        setIsLoading(false);
      }
    } catch (error) {
      console.error("Image analysis error:", error);
      alert("이미지 분석 중 오류가 발생했습니다.");
      handleClearImage();
      stopMessageCycling();
      setIsLoading(false);
    }
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (file) {
      await analyzeImageAndNavigate(file);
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
      setIsListening(false);
    };
    recognition.onerror = (event) => {
      setIsListening(false);
      if (event.error === "no-speech") alert("음성이 감지되지 않았습니다.");
      else if (event.error === "not-allowed")
        alert("마이크 권한이 필요합니다.");
    };
    recognition.onend = () => setIsListening(false);
    recognition.start();
  };

  const handleAnalyzeClick = async () => {
    if (!voiceText.trim() && !selectedImage) {
      alert(
        "분석하실 약병, 처방전 사진을 등록하거나 약물 이름을 텍스트로 입력해주세요.",
      );
      return;
    }

    if (selectedImage) {
      // 에러 등으로 페이지에 머물러 있는 경우 직접 분석 함수 호출 (race condition 방지)
      await analyzeImageAndNavigate(selectedImage);
      return;
    }

    setIsLoading(true);
    startMessageCycling(false);

    try {
      // 텍스트 분석: 약 이름으로 실제 검색하여 verifiedMedicines 형식 구성
      const keyword = voiceText.trim();
      const searchResult = await searchMedicine(keyword, 5);

      // 검색 결과에서 최상위 매칭 약 추출
      // searchMedicine API는 배열을 직접 반환하므로 배열 여부를 먼저 확인
      const rawResults = Array.isArray(searchResult)
        ? searchResult
        : searchResult?.results || searchResult?.data || [];
      const topMatch = rawResults[0]; // 첫 번째 결과를 가장 잘 맞는 약으로 사용

      // verifiedMedicines 형식으로 변환
      const verifiedMedicines = topMatch
        ? [
            {
              detectedName: keyword,
              apiMatch: {
                itemName: topMatch.itemName,
                entpName: topMatch.entpName || "",
                itemSeq: topMatch.itemSeq || "",
                _isAIGenerated: topMatch._isAIGenerated === true,
                _source: topMatch._source,
                _isHealthFunctionalFood:
                  topMatch._isHealthFunctionalFood === true,
              },
              _isAIGenerated: topMatch._isAIGenerated === true,
              _source: topMatch._source,
              _isHealthFunctionalFood:
                topMatch._isHealthFunctionalFood === true,
            },
          ]
        : [{ detectedName: keyword, apiMatch: null }];

      const analysisData = {
        success: true,
        verifiedMedicines,
        analysis: null,
        textInput: keyword,
        type: "text",
      };

      navigate("/medicine/confirm", {
        state: {
          analysisData,
          inputImage: null,
          medicines,
        },
      });
    } catch (error) {
      alert(`분석 오류: ${error.message}\n\n다시 시도해주세요.`);
    } finally {
      stopMessageCycling();
      setIsLoading(false);
    }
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
        <h1 className="font-headline text-[26px] font-semibold text-on-surface mb-16 text-center leading-tight tracking-tight">
          어떤 약을 확인하시겠어요?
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
                  <div className="glass-light"></div>
                  <span className="check-text">Check!</span>
                </div>
              )}
            </button>
          </div>

          <p className="mt-5 text-[16px] font-bold text-secondary text-center drop-shadow-sm">
            약봉투, 약라벨, 처방전을 촬영해주세요!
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
        <div className="mb-6 w-full">
          <div className="relative bg-white rounded-2xl flex items-center px-5 h-[60px] border border-surface-container shadow-[0_4px_12px_-2px_rgba(0,0,0,0.04)] focus-within:border-secondary/40 transition-all duration-300">
            <input
              type="text"
              value={voiceText}
              onChange={(e) => setVoiceText(e.target.value)}
              placeholder="약 이름을 입력하세요."
              className="flex-1 bg-transparent border-none focus:ring-0 text-[17px] text-on-surface placeholder:text-on-surface-variant/60 py-0 px-0 h-full w-full"
            />
            <button
              onClick={handleVoiceClick}
              aria-label="Voice Input"
              className={`${
                isListening ? "text-secondary scale-110" : "text-brand-magenta"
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

        {/* Medication List Section */}
        <section className="mt-10">
          <h2 className="text-[15px] font-bold text-on-surface mb-4">
            내 복용약 목록
          </h2>
          <div className="flex flex-wrap gap-2">
            {medicines.map((med) => (
              <div
                key={med.id}
                className="flex items-center gap-1.5 bg-surface-container px-3.5 py-2 rounded-full border border-surface-container-highest transition-colors hover:bg-surface-container-high"
              >
                <span className="text-[14px] font-medium text-on-surface truncate max-w-[120px]">
                  {med.itemName}
                </span>
                <button
                  onClick={() => handleDeleteMedicine(med.id)}
                  className="flex items-center justify-center p-0.5 rounded-full hover:bg-black/5"
                  aria-label="삭제"
                >
                  <span
                    className="material-symbols-outlined"
                    style={{ fontSize: "16px" }}
                  >
                    close
                  </span>
                </button>
              </div>
            ))}

            <button
              onClick={() => navigate("/medicine/add")}
              className="flex items-center gap-1 bg-white px-3.5 py-2 rounded-full border border-dashed border-outline-variant text-on-surface-variant hover:border-secondary/50 transition-colors"
            >
              <span
                className="material-symbols-outlined"
                style={{ fontSize: "18px" }}
              >
                add
              </span>
              <span className="text-[14px] font-semibold">추가</span>
            </button>
          </div>
        </section>

        {/* 최근 약 분석 이력 */}
        {recentMedHistory.length > 0 && (
          <section className="mt-6">
            <h2 className="text-[15px] font-bold text-on-surface mb-3 flex items-center gap-2">
              <span
                className="material-symbols-outlined text-[18px] text-secondary"
                style={{ fontVariationSettings: "'FILL' 1" }}
              >
                history
              </span>
              최근 분석 이력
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
                          quickCheck: item.quickCheck || null,
                        },
                        inputImage: item.inputImage || null,
                        medicines: item.currentMedicines || medicines || [],
                        existingMedicines: (item.currentMedicines || []).map(
                          (med) => ({
                            id: med?.id,
                            name: med?.itemName || med?.name,
                            itemName: med?.itemName || med?.name,
                            apiMatch: {
                              itemName: med?.itemName || med?.name,
                            },
                          }),
                        ),
                        newMedicines:
                          item.verifiedMedicines ||
                          (item.medicines || []).map((name) => ({
                            detectedName: name,
                            apiMatch: { itemName: name },
                          })),
                      },
                    })
                  }
                  className="bg-surface-container-lowest rounded-2xl px-4 py-3 border border-outline-variant/20 flex flex-col gap-1"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex flex-wrap gap-1.5">
                      {item.medicines.map((name, i) => (
                        <span
                          key={i}
                          className="text-[13px] font-semibold text-on-surface bg-surface-container px-2.5 py-1 rounded-full"
                        >
                          {name}
                        </span>
                      ))}
                    </div>
                    <span className="text-[11px] text-on-surface-variant shrink-0 ml-2">
                      {new Date(item.createdAt).toLocaleDateString("ko-KR", {
                        month: "short",
                        day: "numeric",
                      })}
                    </span>
                  </div>
                  {item.analysis && (
                    <p className="text-[13px] text-on-surface-variant leading-snug line-clamp-2 mt-0.5">
                      {item.analysis}
                    </p>
                  )}
                </button>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Loading Overlay */}
      <AnalysisLoadingOverlay
        isOpen={isLoading}
        stages={analysisStages}
        progress={analysisProgress}
      />

      {/* Image Source Modal */}
      <ImageSourceModal
        isOpen={showImageSourceModal}
        onClose={() => setShowImageSourceModal(false)}
        onSelectCamera={() => {
          setShowImageSourceModal(false);
          cameraInputRef.current?.click();
        }}
        onSelectGallery={() => {
          setShowImageSourceModal(false);
          galleryInputRef.current?.click();
        }}
      />
    </>
  );
};

export default Medicine;
