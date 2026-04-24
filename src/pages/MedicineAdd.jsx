import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useMedicineStore } from "../store/medicineStore";
import {
  searchUnified,
  addMedicine as addMedicineAPI,
  getMyMedicines,
  deleteMedicine,
  analyzeMedicineImage,
} from "../services/api";
import ImageSourceModal from "../components/ImageSourceModal";
import AnalysisLoadingOverlay from "../components/AnalysisLoadingOverlay";
import { useRef, useCallback } from "react";

const MedicineAdd = () => {
  const navigate = useNavigate();
  const {
    medicines,
    setMedicines,
    deleteMedicine: removeFromStore,
    invalidateCache,
  } = useMedicineStore();

  const [searchKeyword, setSearchKeyword] = useState("");
  const [medicineResults, setMedicineResults] = useState([]);
  const [healthFoodResults, setHealthFoodResults] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [searchErrorMessage, setSearchErrorMessage] = useState(null);
  const [showImageSourceModal, setShowImageSourceModal] = useState(false);
  const [analysisStages, setAnalysisStages] = useState([]);
  const [analysisProgress, setAnalysisProgress] = useState(0);
  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);
  const stageIntervalRef = useRef(null);

  const HEALTH_FOOD_KEYWORDS = [
    "비타민",
    "영양제",
    "유산균",
    "오메가",
    "프로바이오틱스",
    "루테인",
    "밀크씨슬",
    "칼슘",
    "마그네슘",
    "아연",
    "홍삼",
  ];

  const looksLikeHealthFood = (value) => {
    const text = String(value || "");
    return HEALTH_FOOD_KEYWORDS.some((keyword) => text.includes(keyword));
  };

  const resolveIsHealthFood = (medicine, fallback = false) => {
    if (fallback) return true;
    if (medicine?.isHealthFood === true) return true;
    if (medicine?._isHealthFunctionalFood === true) return true;
    if (medicine?.apiMatch?._isHealthFunctionalFood === true) return true;
    return looksLikeHealthFood(
      medicine?.itemName || medicine?.detectedName || medicine?.name,
    );
  };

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
  }, [setMedicines]);

  const handleSearch = async () => {
    if (!searchKeyword.trim()) return;

    setIsLoading(true);
    setHasSearched(true);
    setSearchErrorMessage(null);
    setMedicineResults([]);
    setHealthFoodResults([]);

    try {
      const response = await searchUnified(searchKeyword);

      if (!response.success || response.type === "unrelated") {
        setSearchErrorMessage(
          response.message || "의약품 또는 건강기능식품만 검색 가능합니다.",
        );
        return;
      }

      setMedicineResults(response.medicineResults || response.results || []);
      if (response.type === "both" || response.type === "healthFood") {
        setHealthFoodResults(response.healthFoodResults || []);
      }
    } catch (error) {
      setSearchErrorMessage("검색에 실패했습니다.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleAddMedicine = async (medicine, isHealthFood) => {
    const TOTAL_MAX = 15;
    if (medicines.length >= TOTAL_MAX) {
      alert(`최대 ${TOTAL_MAX}개까지만 등록 가능합니다.`);
      return;
    }

    try {
      setIsAdding(true);

      await addMedicineAPI({
        itemName: medicine.itemName,
        entpName: medicine.entpName,
        itemSeq: medicine.itemSeq,
        efcyQesitm: medicine.efcyQesitm,
        useMethodQesitm: medicine.useMethodQesitm,
        atpnWarnQesitm: medicine.atpnWarnQesitm,
        intrcQesitm: medicine.intrcQesitm,
        seQesitm: medicine.seQesitm,
        depositMethodQesitm: medicine.depositMethodQesitm,
        isHealthFood: resolveIsHealthFood(medicine, isHealthFood),
        _isAIGenerated: medicine._isAIGenerated === true,
        _source: medicine._source,
      });

      // reload medicines to show in tag list
      invalidateCache();
      const updatedData = await getMyMedicines(true);
      if (Array.isArray(updatedData)) setMedicines(updatedData);

      // Optionally clear search
      // setSearchKeyword("");
      // setHasSearched(false);
    } catch (error) {
      alert(error.response?.data?.message || "약 추가에 실패했습니다.");
    } finally {
      setIsAdding(false);
    }
  };

  const handleDeleteMedicine = async (id) => {
    if (!confirm("이 약을 삭제하시겠습니까?")) return;
    try {
      await deleteMedicine(id);
      removeFromStore(id);
    } catch (error) {
      alert("삭제에 실패했습니다.");
    }
  };

  const handleManualRegister = async () => {
    const itemName = prompt("등록하실 제품명을 입력해주세요.");
    if (!itemName || !itemName.trim()) return;

    const entpName =
      prompt("제조사명을 입력해주세요. (건너뛰려면 취소 또는 공백)") ||
      "(정보 없음)";

    await handleAddMedicine({ itemName, entpName, itemSeq: "" }, false);
    alert(`'${itemName}' 제품이 성공적으로 등록되었습니다.`);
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
          const maxDimension = 1280;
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
        stopMessageCycling();
        setIsLoading(false);
        navigate("/medicine/confirm", {
          state: {
            analysisData: result,
            inputImage: preview,
            medicines,
            hideAnalyze: true, // 분석하기 버튼 숨기기
          },
        });
      } else {
        alert(
          result.message || "이미지 분석에 실패했습니다. 다시 시도해주세요.",
        );
        stopMessageCycling();
        setIsLoading(false);
      }
    } catch (error) {
      console.error("Image analysis error:", error);
      alert("이미지 분석 중 오류가 발생했습니다.");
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

  return (
    <div className="bg-surface-container-low text-on-surface min-h-screen flex flex-col font-body overflow-x-hidden">
      {/* Header */}
      <header className="flex items-center justify-between p-4 bg-surface-container-low sticky top-0 z-10 backdrop-blur-md bg-opacity-70 h-[72px]">
        <button
          onClick={() => navigate(-1)}
          aria-label="Go back"
          className="flex items-center justify-center w-[52px] h-[52px] rounded-full hover:bg-surface-variant transition-colors active:scale-95"
        >
          <span className="material-symbols-outlined text-[28px] text-on-surface">
            arrow_back
          </span>
        </button>
        <h1 className="text-[24px] font-bold leading-tight tracking-[-0.015em] flex-1 text-center font-headline">
          약 검색·등록
        </h1>
        <div className="w-[52px]"></div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col gap-6 pb-32 max-w-md mx-auto w-full">
        {/* Search Section */}
        <section className="px-6 pt-4 flex flex-col gap-4">
          <label className="flex flex-col w-full h-[60px] bg-white border border-surface-variant rounded-[16px] overflow-hidden focus-within:ring-2 focus-within:ring-primary transition-shadow shadow-sm">
            <div className="flex items-center w-full h-full px-4 gap-3">
              <span className="material-symbols-outlined text-outline text-[28px]">
                search
              </span>
              <input
                className="flex-1 bg-transparent border-none text-[18px] text-on-surface placeholder:text-on-surface-variant/60 focus:ring-0 p-0"
                placeholder="약 이름을 검색하세요"
                type="text"
                value={searchKeyword}
                onChange={(e) => setSearchKeyword(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSearch()}
              />
              {isLoading && !analysisStages.length && (
                <span className="text-on-surface-variant text-sm font-bold animate-pulse">
                  검색 중...
                </span>
              )}
            </div>
          </label>

          {/* Camera Registration Button - Always Visible */}
          <button
            onClick={() => setShowImageSourceModal(true)}
            className="w-full h-[58px] bg-white border-2 border-secondary/20 rounded-2xl flex items-center justify-center gap-3 text-[16px] font-bold text-on-surface shadow-sm hover:bg-secondary-fixed-dim/10 transition-all active:scale-95"
          >
            <span
              className="material-symbols-outlined text-secondary text-[24px]"
              style={{ fontVariationSettings: "'FILL' 1" }}
            >
              photo_camera
            </span>
            카메라/이미지로 약 등록하기
          </button>
        </section>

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

        {/* Selected Medicines (moved above results for visibility) */}
        {medicines.length > 0 && (
          <section className="flex flex-col gap-4 px-6 mt-2">
            <h2 className="text-[18px] font-bold text-on-surface mb-1">
              등록된 내 약 ({medicines.length})
            </h2>
            <div className="flex flex-wrap gap-2">
              {medicines.map((med) => (
                <div
                  key={med.id}
                  className="flex items-center gap-2 px-4 py-2 bg-white text-on-surface rounded-full border border-surface-variant shadow-sm shrink-0"
                >
                  <span className="text-[15px] font-medium truncate max-w-[150px]">
                    {med.itemName}
                  </span>
                  <button
                    onClick={() => handleDeleteMedicine(med.id)}
                    aria-label="Remove item"
                    className="w-[24px] h-[24px] flex items-center justify-center rounded-full hover:bg-black/5 transition-colors active:scale-90"
                  >
                    <span className="material-symbols-outlined text-[18px] text-outline">
                      close
                    </span>
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Search Results */}
        {hasSearched && !isLoading && (
          <section className="flex flex-col gap-4 w-full">
            <h2 className="text-[18px] font-bold px-6 mb-1">검색 결과</h2>

            {medicineResults.some((item) => item?._isAIGenerated) && (
              <div className="mx-6 rounded-2xl border border-tertiary/30 bg-tertiary-fixed/25 px-4 py-3 text-[13px] text-on-surface">
                일부 결과는 <span className="font-bold">AI 생성</span>{" "}
                정보입니다. 등록/분석 전에 실제 제품 정보를 한 번 더
                확인해주세요.
              </div>
            )}

            {searchErrorMessage && (
              <p className="px-6 text-error font-medium">
                {searchErrorMessage}
              </p>
            )}

            {!searchErrorMessage &&
              medicineResults.length === 0 &&
              healthFoodResults.length === 0 && (
                <div className="px-6 flex flex-col gap-4">
                  <p className="text-on-surface-variant">
                    검색 결과가 없습니다. 아래 버튼을 통해 제품을 직접
                    등록하거나 촬영하여 등록할 수 있습니다.
                  </p>
                  <div className="flex flex-col gap-3">
                    <button
                      onClick={handleManualRegister}
                      className="w-full h-[56px] bg-white border border-surface-variant rounded-2xl flex items-center justify-center gap-2 text-[15px] font-bold text-on-surface shadow-sm hover:bg-surface-container transition-colors active:scale-95"
                    >
                      <span className="material-symbols-outlined text-secondary">
                        edit_note
                      </span>
                      제품명으로 직접등록 하기
                    </button>
                  </div>
                </div>
              )}

            {/* Medicine Results */}
            {medicineResults.length > 0 && (
              <div className="flex flex-col gap-3">
                {medicineResults.slice(0, 30).map((item, idx) => (
                  <div
                    key={item.itemSeq || `med-${idx}`}
                    className="flex items-center justify-between p-5 bg-surface-container-lowest mx-6 rounded-[20px] shadow-sm border border-surface-container/50"
                  >
                    <div className="flex items-center gap-4 flex-1 pr-4">
                      <div className="flex flex-col justify-center overflow-hidden">
                        <p className="text-[17px] font-bold text-on-surface mb-1 leading-tight break-keep">
                          {item.itemName}
                        </p>
                        <p className="text-[13px] text-on-surface-variant line-clamp-1">
                          {item.entpName}
                        </p>
                        {item?._isAIGenerated && (
                          <span className="mt-2 inline-flex items-center rounded-full bg-tertiary-fixed px-2.5 py-1 text-[11px] font-bold text-on-tertiary-fixed">
                            AI 생성
                          </span>
                        )}
                      </div>
                    </div>
                    <button
                      onClick={() => handleAddMedicine(item, false)}
                      disabled={
                        isAdding ||
                        medicines.some((m) => m.itemName === item.itemName)
                      }
                      aria-label="Add medicine"
                      className={`w-[48px] h-[48px] rounded-full flex items-center justify-center shrink-0 transition-colors ${
                        medicines.some((m) => m.itemName === item.itemName)
                          ? "bg-surface-variant text-outline cursor-not-allowed"
                          : "bg-secondary-fixed text-secondary hover:bg-secondary-fixed-dim active:scale-95"
                      }`}
                    >
                      <span className="material-symbols-outlined text-[26px]">
                        {medicines.some((m) => m.itemName === item.itemName)
                          ? "check"
                          : "add"}
                      </span>
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Health Food Results */}
            {healthFoodResults.length > 0 && (
              <div className="flex flex-col gap-3 mt-4">
                <h3 className="text-sm font-bold text-on-surface-variant uppercase px-6">
                  건강기능식품
                </h3>
                {healthFoodResults.slice(0, 30).map((item, idx) => (
                  <div
                    key={item.itemSeq || `hf-${idx}`}
                    className="flex items-center justify-between p-5 bg-surface-container-lowest mx-6 rounded-[20px] shadow-sm border border-surface-container/50"
                  >
                    <div className="flex items-center gap-4 flex-1 pr-4">
                      <div className="flex flex-col justify-center overflow-hidden">
                        <p className="text-[17px] font-bold text-on-surface mb-1 leading-tight break-keep">
                          {item.itemName}
                        </p>
                        <p className="text-[13px] text-on-surface-variant line-clamp-1">
                          {item.entpName}
                        </p>
                        {item?._isAIGenerated && (
                          <span className="mt-2 inline-flex items-center rounded-full bg-tertiary-fixed px-2.5 py-1 text-[11px] font-bold text-on-tertiary-fixed">
                            AI 생성
                          </span>
                        )}
                      </div>
                    </div>
                    <button
                      onClick={() => handleAddMedicine(item, true)}
                      disabled={
                        isAdding ||
                        medicines.some((m) => m.itemName === item.itemName)
                      }
                      aria-label="Add medicine"
                      className={`w-[48px] h-[48px] rounded-full flex items-center justify-center shrink-0 transition-colors ${
                        medicines.some((m) => m.itemName === item.itemName)
                          ? "bg-surface-variant text-outline cursor-not-allowed"
                          : "bg-tertiary-fixed text-tertiary hover:bg-tertiary-fixed-dim active:scale-95"
                      }`}
                    >
                      <span className="material-symbols-outlined text-[26px]">
                        {medicines.some((m) => m.itemName === item.itemName)
                          ? "check"
                          : "add"}
                      </span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      {/* Bottom Action Area */}
      <div className="fixed bottom-0 left-0 right-0 p-6 bg-gradient-to-t from-surface-container-low via-surface-container-low to-transparent z-40 max-w-md mx-auto w-full pb-safe">
        <button
          onClick={() => {
            if (medicines.length === 0) {
              alert("등록된 복용약이 없습니다. 먼저 약을 추가해주세요.");
              return;
            }
            const verifiedMeds = medicines.map((med) => ({
              detectedName: med.itemName,
              apiMatch: {
                itemName: med.itemName,
                entpName: med.entpName || "",
                itemSeq: med.itemSeq || "",
                _isAIGenerated: med._isAIGenerated === true,
                _source: med._source,
                _isHealthFunctionalFood: med._isHealthFunctionalFood === true,
              },
              _isAIGenerated: med._isAIGenerated === true,
              _source: med._source,
              _isHealthFunctionalFood: med._isHealthFunctionalFood === true,
            }));
            navigate("/medicine/analysis", {
              state: {
                medicines: verifiedMeds,
                inputImage: null,
              },
            });
          }}
          className="w-full h-[56px] bg-[#1A1A1A] text-white rounded-[16px] text-[18px] font-bold shadow-lg flex items-center justify-center hover:bg-black transition-colors active:scale-[0.98]"
        >
          내 복용약 분석하기
        </button>
      </div>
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

      <AnalysisLoadingOverlay
        isOpen={isLoading && analysisStages.length > 0}
        stages={analysisStages}
        progress={analysisProgress}
      />
    </div>
  );
};

export default MedicineAdd;
