import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useMedicineStore } from "../store/medicineStore";
import {
  searchUnified,
  addMedicine as addMedicineAPI,
  getMyMedicines,
  deleteMedicine,
  analyzeMedicineImage,
} from "../services/api";
import { looksLikeHealthFood } from "../utils/medicineUtils";
import { compressImage } from "../utils/imageUtils";
import { useAnalysisMessages } from "../hooks/useAnalysisMessages";
import ImageSourceModal from "../components/ImageSourceModal";
import AnalysisLoadingOverlay from "../components/AnalysisLoadingOverlay";
import { Capacitor } from "@capacitor/core";
import { Camera, CameraResultType, CameraSource } from "@capacitor/camera";
import { useAdMob } from "../hooks/useAdMob";
import AppAlertModal from "../components/AppAlertModal";
import ConfirmModal from "../components/ConfirmModal";
import ManualMedicineModal from "../components/ManualMedicineModal";

const MedicineAdd = () => {
  const navigate = useNavigate();
  const { showBanner, removeBanner } = useAdMob();
  const {
    medicines,
    setMedicines,
    deleteMedicine: removeFromStore,
    invalidateCache,
  } = useMedicineStore();

  // 진입 시 배너 광고 표시, 이탈 시 제거
  useEffect(() => {
    showBanner();
    return () => {
      removeBanner();
    };
  }, []);


  const [searchKeyword, setSearchKeyword] = useState("");
  // 삭제 확인 대기 중인 약 id (ConfirmModal 용)
  const [pendingDeleteId, setPendingDeleteId] = useState(null);
  // 직접 등록 폼 모달 (브라우저 기본 prompt 대체)
  const [showManualModal, setShowManualModal] = useState(false);
  const [medicineResults, setMedicineResults] = useState([]);
  const [healthFoodResults, setHealthFoodResults] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [searchErrorMessage, setSearchErrorMessage] = useState(null);
  // 안내/오류 메시지 (원시 브라우저 alert 대체)
  const [alertMsg, setAlertMsg] = useState(null);
  const [showImageSourceModal, setShowImageSourceModal] = useState(false);
  const [isSearchInputFocused, setIsSearchInputFocused] = useState(false);
  const {
    analysisStages,
    analysisProgress,
    startMessageCycling,
    stopMessageCycling,
  } = useAnalysisMessages();
  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);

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
          await analyzeImageAndNavigate(file);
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
          await analyzeImageAndNavigate(file);
        }
      } catch (error) {
        console.error("Gallery error:", error);
      }
    } else {
      galleryInputRef.current?.click();
    }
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
      setAlertMsg(`최대 ${TOTAL_MAX}개까지만 등록 가능합니다.`);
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
      setAlertMsg(error.response?.data?.message || "약 추가에 실패했습니다.");
    } finally {
      setIsAdding(false);
    }
  };

  // 삭제 확인은 브라우저 기본 confirm 대신 ConfirmModal 로 받는다.
  // (WebView 에서 기본 다이얼로그는 스타일도 어긋나고 동작이 기기마다 다르다)
  const handleDeleteMedicine = (id) => {
    setPendingDeleteId(id);
  };

  const confirmDeleteMedicine = async () => {
    const id = pendingDeleteId;
    setPendingDeleteId(null);
    if (!id) return;
    try {
      await deleteMedicine(id);
      removeFromStore(id);
    } catch (error) {
      setAlertMsg("삭제에 실패했습니다.");
    }
  };

  const handleManualRegister = () => {
    setShowManualModal(true);
  };

  // ManualMedicineModal 이 검증(제품명 필수)을 끝낸 값을 넘겨준다.
  const handleManualSubmit = async ({ itemName, entpName }) => {
    setShowManualModal(false);
    await handleAddMedicine({ itemName, entpName, itemSeq: "" }, false);
    setAlertMsg(`'${itemName}' 제품이 성공적으로 등록되었습니다.`);
  };

  // compressImage는 ../utils/imageUtils.js에서 import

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
        setAlertMsg(
          result.message || "이미지 분석에 실패했습니다. 다시 시도해주세요.",
        );
        stopMessageCycling();
        setIsLoading(false);
      }
    } catch (error) {
      console.error("Image analysis error:", error);
      setAlertMsg("이미지 분석 중 오류가 발생했습니다.");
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
          <div className="flex gap-2 w-full">
            <label className="flex flex-col flex-1 h-[60px] bg-white border border-surface-variant rounded-[16px] overflow-hidden focus-within:ring-2 focus-within:ring-primary transition-shadow shadow-sm">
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
                  onFocus={() => setIsSearchInputFocused(true)}
                  onBlur={() => setIsSearchInputFocused(false)}
                  onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                />
                {isLoading && !analysisStages.length && (
                  <span className="text-on-surface-variant text-sm font-bold animate-pulse">
                    검색 중...
                  </span>
                )}
              </div>
            </label>
            <button
              onClick={handleSearch}
              disabled={isLoading || !searchKeyword.trim()}
              className={`w-[60px] h-[60px] rounded-[16px] flex items-center justify-center shrink-0 transition-all active:scale-95 ${
                searchKeyword.trim()
                  ? "bg-primary text-on-primary hover:bg-primary-focus"
                  : "bg-surface-variant text-outline-variant cursor-not-allowed"
              }`}
            >
              {isLoading ? (
                <svg
                  className="animate-spin h-6 w-6 text-on-primary"
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                >
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  ></circle>
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                  ></path>
                </svg>
              ) : (
                <span className="material-symbols-outlined text-[26px]">
                  search
                </span>
              )}
            </button>
          </div>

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

      {/* Bottom Action Area (Now in general flow, below the main content) */}
      <div className="p-6 pb-24 bg-surface-container-low max-w-md mx-auto w-full">
        <button
          onClick={() => {
            if (medicines.length === 0) {
              setAlertMsg("등록된 복용약이 없습니다. 먼저 약을 추가해주세요.");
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
          disabled={medicines.length === 0}
          className={`w-full h-[56px] rounded-[16px] text-[18px] font-bold shadow-lg flex items-center justify-center transition-all active:scale-[0.98] ${
            medicines.length === 0
              ? "bg-surface-variant text-outline-variant cursor-not-allowed opacity-50"
              : "bg-[#1A1A1A] text-white hover:bg-black"
          }`}
        >
          내 복용약 분석하기
        </button>
        {/* 온보딩(질병 선택 → 약 등록)으로 진입하면 이 화면이 마지막 단계라
            메인으로 빠져나갈 경로가 없었다. 분석을 건너뛰고 홈으로 갈 수단 제공. */}
        <button
          onClick={() => navigate("/main")}
          className="mt-3 w-full h-[52px] rounded-[16px] border-2 border-surface-variant bg-white text-[18px] font-bold text-on-surface-variant flex items-center justify-center gap-2 transition-all active:scale-[0.98] hover:bg-surface-container"
        >
          <span
            className="material-symbols-outlined text-[22px]"
            style={{ fontVariationSettings: "'FILL' 1" }}
          >
            home
          </span>
          홈으로
        </button>
      </div>
      <ImageSourceModal
        isOpen={showImageSourceModal}
        onClose={() => setShowImageSourceModal(false)}
        onSelectCamera={handleSelectCamera}
        onSelectGallery={handleSelectGallery}
      />

      <AnalysisLoadingOverlay
        isOpen={isLoading && analysisStages.length > 0}
        stages={analysisStages}
        progress={analysisProgress}
      />

      <AppAlertModal
        isOpen={!!alertMsg}
        message={alertMsg || ""}
        onClose={() => setAlertMsg(null)}
      />

      <ConfirmModal
        open={!!pendingDeleteId}
        title="이 약을 삭제할까요?"
        message="등록된 복용약 목록에서 제거됩니다."
        confirmText="삭제"
        danger
        onConfirm={confirmDeleteMedicine}
        onCancel={() => setPendingDeleteId(null)}
      />

      <ManualMedicineModal
        isOpen={showManualModal}
        busy={isAdding}
        onSubmit={handleManualSubmit}
        onClose={() => setShowManualModal(false)}
      />
    </div>
  );
};

export default MedicineAdd;
