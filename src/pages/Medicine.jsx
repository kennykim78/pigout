import { useRef, useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAnalysisMessages } from "../hooks/useAnalysisMessages";
import { useMedicineStore } from "../store/medicineStore";
import {
  getMyMedicines,
  deleteMedicine,
  analyzeMedicineImage,
  searchMedicine,
  getMedicineAnalysisHistory,
  analyzeQuickMedicineCompatibility,
  addMedicine as addMedicineAPI,
  saveMedicineAnalysisHistory,
} from "../services/api";
import { compressImage } from "../utils/imageUtils";
import { resolveIsHealthFood } from "../utils/medicineUtils";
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

  // 텍스트 퀵 분석 바텀시트 팝업
  const [quickPopup, setQuickPopup] = useState({
    show: false,
    loading: false,
    status: null, // 'good' | 'bad' | 'caution' | 'unknown'
    message: "",
    verifiedMedicines: [],
    analysisData: null,
    isAdding: false,
  });

  const {
    analysisStages,
    analysisProgress,
    startMessageCycling,
    stopMessageCycling,
  } = useAnalysisMessages();
  const [recentMedHistory, setRecentMedHistory] = useState([]);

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

    // DB에서 최근 약 분석 이력 로드 (localStorage 폴백)
    const loadHistory = async () => {
      try {
        const dbHistory = await getMedicineAnalysisHistory(5);
        if (Array.isArray(dbHistory) && dbHistory.length > 0) {
          setRecentMedHistory(dbHistory.slice(0, 5));
          return;
        }
      } catch (e) {
        console.warn("[Medicine] DB 이력 로드 실패, localStorage 폴백:", e);
      }
      // DB 실패 시 localStorage 폴백
      try {
        const stored = JSON.parse(
          localStorage.getItem("checkyak-medicine-history") || "[]",
        );
        setRecentMedHistory(stored.slice(0, 5));
      } catch (e) {}
    };
    loadHistory();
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

  // compressImage는 ../utils/imageUtils.js에서 import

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

      const rawResults = Array.isArray(searchResult)
        ? searchResult
        : searchResult?.results || searchResult?.data || [];
      const topMatch = rawResults[0];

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

      // ── confirm 페이지 건너뛰고 바로 퀵 분석 팝업 열기 ──
      stopMessageCycling();
      setIsLoading(false);

      const medicineNames = verifiedMedicines
        .map((m) => m.apiMatch?.itemName || m.detectedName)
        .filter(Boolean);

      setQuickPopup({
        show: true,
        loading: true,
        status: null,
        message: "",
        verifiedMedicines,
        analysisData,
        isAdding: false,
      });

      try {
        const result = await analyzeQuickMedicineCompatibility(medicineNames);
        const resolvedStatus = result?.status || "good";
        const resolvedMessage =
          result?.message ||
          "현재 복용약과 신규 약 사이에서 확인된 병용주의 정보가 없습니다.";

        setQuickPopup((prev) => ({
          ...prev,
          loading: false,
          status: resolvedStatus,
          message: resolvedMessage,
          analysisData: {
            ...analysisData,
            quickCheck: { status: resolvedStatus, message: resolvedMessage },
          },
        }));

        // 이력 저장 (백그라운드)
        saveMedicineAnalysisHistory({
          medicineNames,
          verifiedMedicines,
          existingMedicineNames: (medicines || [])
            .map((m) => m.name || m.itemName)
            .filter(Boolean),
          newMedicineNames: medicineNames,
          quickCheck: { status: resolvedStatus, message: resolvedMessage },
        }).catch(() => {});
      } catch {
        setQuickPopup((prev) => ({
          ...prev,
          loading: false,
          status: "unknown",
          message:
            "간단 분석에 실패했습니다. 자세히 보기에서 다시 확인해주세요.",
        }));
      }
    } catch (error) {
      stopMessageCycling();
      setIsLoading(false);
      alert(`분석 오류: ${error.message}\n\n다시 시도해주세요.`);
    }
  };

  const handleQuickPopupAddMedicine = async () => {
    setQuickPopup((prev) => ({ ...prev, isAdding: true }));
    let successCount = 0;
    for (const med of Array.isArray(quickPopup?.verifiedMedicines)
      ? quickPopup.verifiedMedicines
      : []) {
      try {
        const itemName = med.apiMatch?.itemName || med.detectedName;
        await addMedicineAPI({
          itemName,
          entpName: med.apiMatch?.entpName || "(정보 없음)",
          itemSeq: med.apiMatch?.itemSeq || "",
          isHealthFood: resolveIsHealthFood(med, itemName),
          _isAIGenerated:
            med._isAIGenerated === true ||
            med?.apiMatch?._isAIGenerated === true,
          _source: med._source || med?.apiMatch?._source,
        });
        successCount++;
      } catch (err) {
        console.error(err);
      }
    }
    setQuickPopup((prev) => ({ ...prev, isAdding: false }));
    if (successCount > 0) {
      setQuickPopup({
        show: false,
        loading: false,
        status: null,
        message: "",
        verifiedMedicines: [],
        analysisData: null,
        isAdding: false,
      });
      // 목록 갱신
      const data = await getMyMedicines(true).catch(() => []);
      if (Array.isArray(data)) setMedicines(data);
    }
  };

  const handleQuickPopupDetail = () => {
    setQuickPopup({
      show: false,
      loading: false,
      status: null,
      message: "",
      verifiedMedicines: [],
      analysisData: null,
      isAdding: false,
    });
    navigate("/medicine/analysis", {
      state: {
        analysisResult: null,
        existingMedicines: medicines || [],
        newMedicines: quickPopup.verifiedMedicines,
        inputImage: null,
        useStreaming: true,
      },
    });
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
            {(Array.isArray(medicines) ? medicines : []).map((med) => (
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
                      {(Array.isArray(item?.medicines)
                        ? item.medicines
                        : []
                      ).map((name, i) => (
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

      {/* 약 텍스트 퀵 분석 바텀시트 팝업 */}
      {quickPopup.show && (
        <div className="fixed inset-0 z-[60] flex flex-col justify-end">
          {/* 배경 딤 */}
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() =>
              !quickPopup.loading &&
              setQuickPopup({
                show: false,
                loading: false,
                status: null,
                message: "",
                verifiedMedicines: [],
                analysisData: null,
                isAdding: false,
              })
            }
          />
          {/* 시트 본체 */}
          <div className="relative bg-surface rounded-t-[28px] px-6 pt-5 pb-safe flex flex-col gap-5 max-w-md mx-auto w-full shadow-2xl">
            {/* 핸들 바 */}
            <div className="flex justify-center mb-1">
              <div className="w-10 h-1 bg-outline-variant rounded-full" />
            </div>

            {/* 약 이름 칩 */}
            <div className="flex flex-wrap gap-2">
              {(Array.isArray(quickPopup?.verifiedMedicines)
                ? quickPopup.verifiedMedicines
                : []
              ).map((med, i) => (
                <span
                  key={i}
                  className="bg-surface-container-lowest border border-outline-variant/30 px-4 py-2 rounded-full text-[15px] font-bold text-on-surface flex items-center gap-2"
                >
                  <span className="w-2.5 h-2.5 rounded-full bg-secondary inline-block" />
                  {med.apiMatch?.itemName || med.detectedName}
                </span>
              ))}
            </div>

            {/* 분석 결과 카드 */}
            {quickPopup.loading ? (
              <div className="bg-surface-container rounded-3xl p-6 flex items-center gap-4">
                <div className="w-8 h-8 border-4 border-secondary border-t-transparent rounded-full animate-spin shrink-0" />
                <div>
                  <p className="font-bold text-on-surface text-[16px]">
                    퀵 분석 중...
                  </p>
                  <p className="text-on-surface-variant text-[14px] mt-0.5">
                    현재 복용약과 병용 여부를 확인하고 있습니다.
                  </p>
                </div>
              </div>
            ) : quickPopup.status === "bad" ? (
              <div className="bg-[#FFF9C4] rounded-3xl p-6 border-l-8 border-[#FFD600]">
                <div className="flex items-center gap-2 mb-3">
                  <span className="text-2xl">⚠️</span>
                  <p className="font-extrabold text-on-surface text-[18px]">
                    주의 필요
                  </p>
                </div>
                <p className="text-[15px] leading-relaxed font-semibold text-on-surface whitespace-pre-line">
                  {quickPopup.message}
                </p>
              </div>
            ) : quickPopup.status === "caution" ? (
              <div className="bg-orange-50 rounded-3xl p-6 border-l-8 border-orange-400">
                <div className="flex items-center gap-2 mb-3">
                  <span className="text-2xl">🔶</span>
                  <p className="font-extrabold text-on-surface text-[18px]">
                    경미한 주의
                  </p>
                </div>
                <p className="text-[15px] leading-relaxed font-semibold text-on-surface whitespace-pre-line">
                  {quickPopup.message}
                </p>
              </div>
            ) : quickPopup.status === "unknown" ? (
              <div className="bg-surface-container rounded-3xl p-6 border-l-8 border-outline-variant">
                <div className="flex items-center gap-2 mb-3">
                  <span className="text-2xl">❓</span>
                  <p className="font-extrabold text-on-surface text-[18px]">
                    분석 불가
                  </p>
                </div>
                <p className="text-[15px] leading-relaxed text-on-surface-variant whitespace-pre-line">
                  {quickPopup.message}
                </p>
              </div>
            ) : (
              <div className="bg-tertiary-fixed/30 rounded-3xl p-6 border-l-8 border-tertiary">
                <div className="flex items-center gap-2 mb-3">
                  <span className="text-2xl">✅</span>
                  <p className="font-extrabold text-on-surface text-[18px]">
                    이상 없음
                  </p>
                </div>
                <p className="text-[15px] leading-relaxed font-semibold text-on-surface whitespace-pre-line">
                  {quickPopup.message}
                </p>
              </div>
            )}

            {/* 액션 버튼 */}
            {!quickPopup.loading && (
              <div className="flex flex-col gap-3 pb-2">
                <button
                  onClick={handleQuickPopupAddMedicine}
                  disabled={quickPopup.isAdding}
                  className="w-full h-[50px] border-2 border-secondary bg-white text-secondary font-bold text-[16px] rounded-xl flex items-center justify-center gap-2 active:scale-95 transition-all hover:bg-secondary/5 disabled:opacity-50"
                >
                  <span className="material-symbols-outlined text-[20px]">
                    save
                  </span>
                  {quickPopup.isAdding ? "추가 중..." : "내 복용약에 추가"}
                </button>
                <button
                  onClick={handleQuickPopupDetail}
                  className="w-full h-[54px] bg-gradient-to-r from-[#1C1B1B] to-[#4F4E4E] text-white font-extrabold text-[18px] rounded-2xl flex items-center justify-center gap-2 shadow-lg active:scale-95 transition-all"
                >
                  <span
                    className="material-symbols-outlined text-[20px]"
                    style={{ fontVariationSettings: "'FILL' 1" }}
                  >
                    search
                  </span>
                  상세분석하기
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};

export default Medicine;
