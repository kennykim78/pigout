import { useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useMedicineStore } from "../store/medicineStore";
import {
  searchUnified,
  addMedicine as addMedicineAPI,
  analyzeMedicineImage,
} from "../services/api";
import MedicineDetailPopup from "../components/MedicineDetailPopup";
import MedicineSelectPopup from "../components/MedicineSelectPopup"; // 추가됨
import ImageSourceModal from "../components/ImageSourceModal";
import "./MedicineAdd.scss";

const MedicineAdd = () => {
  const navigate = useNavigate();
  const { medicines, setLoading, isLoading, setError, invalidateCache } =
    useMedicineStore();

  // 통합 검색 상태
  const [searchKeyword, setSearchKeyword] = useState("");
  const [searchResults, setSearchResults] = useState([]); // 기존 호환성 유지
  const [medicineResults, setMedicineResults] = useState([]); // 🆕 의약품 결과
  const [healthFoodResults, setHealthFoodResults] = useState([]); // 🆕 건강기능식품 결과
  const [searchResultType, setSearchResultType] = useState(null); // 'medicine' | 'healthFood' | 'both' | 'unrelated'
  const [searchErrorMessage, setSearchErrorMessage] = useState(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [displayCount, setDisplayCount] = useState(30);

  // AI 이미지 분석
  const [showImageSourceModal, setShowImageSourceModal] = useState(false);
  const [capturedImage, setCapturedImage] = useState(null);
  const [isAnalyzingImage, setIsAnalyzingImage] = useState(false);
  const [imageAnalysisResult, setImageAnalysisResult] = useState(null);
  const [selectedMedicines, setSelectedMedicines] = useState([]);
  const [showMedicineSelectPopup, setShowMedicineSelectPopup] = useState(false);
  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);

  // 상세 팝업
  const [selectedMedicineDetail, setSelectedMedicineDetail] = useState(null);
  const [showMedicineDetailPopup, setShowMedicineDetailPopup] = useState(false);

  // 약 추가 진행 상태
  const [isAdding, setIsAdding] = useState(false);

  // 이미지 압축 함수
  const compressImage = (file, maxSizeInBytes = 100 * 1024) => {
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
                  const compressedFile = new File([blob], file.name, {
                    type: "image/jpeg",
                    lastModified: Date.now(),
                  });
                  resolve(compressedFile);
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

  // 🆕 통합 검색 핸들러
  const handleSearch = async () => {
    if (!searchKeyword.trim()) return;

    setLoading(true);
    setHasSearched(true);
    setDisplayCount(30);
    setSearchErrorMessage(null);
    setSearchResultType(null);
    setMedicineResults([]);
    setHealthFoodResults([]);

    try {
      console.log("[통합 검색] 키워드:", searchKeyword);
      const response = await searchUnified(searchKeyword);
      console.log("[통합 검색] 결과:", response);

      // 비관련 키워드
      if (!response.success || response.type === "unrelated") {
        setSearchErrorMessage(
          response.message || "의약품 또는 건강기능식품만 검색 가능합니다.",
        );
        setSearchResults([]);
        setSearchResultType("unrelated");
        setMedicineResults([]);
        setHealthFoodResults([]);
        return;
      }

      // 🆕 두 카테고리 모두 반환된 경우 (both)
      if (response.type === "both") {
        setMedicineResults(response.medicineResults || []);
        setHealthFoodResults(response.healthFoodResults || []);
        setSearchResults([]); // deprecated
        setSearchResultType("both");
        return;
      }

      // 단일 카테고리 결과 (기존 로직)
      setSearchResults(response.results || []);
      setMedicineResults(response.medicineResults || response.results || []);
      setHealthFoodResults(response.healthFoodResults || []);
      setSearchResultType(response.type); // 'medicine' or 'healthFood'

      // 100개 이상 결과 알럿
      const totalCount =
        (response.medicineResults?.length || 0) +
        (response.healthFoodResults?.length || 0) +
        (response.results?.length || 0);
      if (totalCount >= 100) {
        alert(
          "검색결과가 100개 이상입니다.\n정확한 명칭이나, 제조사 등 세부적으로 검색바랍니다.",
        );
      }
    } catch (error) {
      console.error("Search failed:", error);
      setError("검색에 실패했습니다.");
      setSearchResults([]);
    } finally {
      setLoading(false);
    }
  };

  // 약 추가 핸들러 (Fast Track - 즉시 등록)
  const handleAddMedicine = async (medicine) => {
    const isHealthFood =
      searchResultType === "healthFood" || medicine._isHealthFunctionalFood;

    // 제한 체크
    const TOTAL_MAX = 15;
    if (medicines.length >= TOTAL_MAX) {
      alert(`최대 ${TOTAL_MAX}개까지만 등록 가능합니다.`);
      return;
    }

    try {
      setIsAdding(true);

      const result = await addMedicineAPI({
        itemName: medicine.itemName,
        entpName: medicine.entpName,
        itemSeq: medicine.itemSeq,
        efcyQesitm: medicine.efcyQesitm,
        useMethodQesitm: medicine.useMethodQesitm,
        atpnWarnQesitm: medicine.atpnWarnQesitm,
        intrcQesitm: medicine.intrcQesitm,
        seQesitm: medicine.seQesitm,
        depositMethodQesitm: medicine.depositMethodQesitm,
        isHealthFood: isHealthFood,
      });

      console.log("✅ 약 추가 성공:", result);

      // 캐시 무효화 후 목록 페이지로 이동
      invalidateCache();
      navigate("/medicine");
    } catch (error) {
      console.error("Add medicine failed:", error);
      alert(error.response?.data?.message || "약 추가에 실패했습니다.");
    } finally {
      setIsAdding(false);
    }
  };

  // 선택된 약 일괄 등록 (추가됨)
  const handleSelectedMedicinesAdd = async (selectedList) => {
    setShowMedicineSelectPopup(false);
    setIsAdding(true);

    let successCount = 0;
    let failCount = 0;

    for (const item of selectedList) {
      // apiMatch가 있으면 해당 정보를 사용, 없으면 상위 정보 사용
      const medicine = item.apiMatch ? { ...item.apiMatch } : item;
      const itemName = medicine.itemName || item.detectedName;
      const entpName = medicine.entpName || item.manufacturer;

      try {
        await addMedicineAPI({
          itemName: itemName,
          entpName: entpName,
          itemSeq: medicine.itemSeq,
          efcyQesitm: medicine.efcyQesitm,
          useMethodQesitm: medicine.useMethodQesitm,
          atpnWarnQesitm: medicine.atpnWarnQesitm,
          intrcQesitm: medicine.intrcQesitm,
          seQesitm: medicine.seQesitm,
          depositMethodQesitm: medicine.depositMethodQesitm,
          isHealthFood: false, // 이미지 분석은 기본적으로 의약품 DB 조회
        });
        successCount++;
      } catch (error) {
        console.error(`Failed to add ${itemName}:`, error);
        failCount++;
      }
    }

    setIsAdding(false);
    invalidateCache();

    if (successCount > 0) {
      alert(
        `${successCount}개의 약이 등록되었습니다.${failCount > 0 ? ` (${failCount}개 실패)` : ""}`,
      );
      navigate("/medicine");
    } else if (failCount > 0) {
      alert("약 등록에 실패했습니다.");
    }
  };

  // 이미지 파일 선택 핸들러
  const handleImageFileSelect = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    let processedFile = file;
    try {
      processedFile = await compressImage(file, 100 * 1024);
    } catch (error) {
      console.error("이미지 압축 실패:", error);
      alert("이미지 압축에 실패했습니다.");
      return;
    }

    const reader = new FileReader();
    reader.onloadend = async () => {
      const base64Data = reader.result.split(",")[1];
      const mimeType = processedFile.type || "image/jpeg";
      setCapturedImage(reader.result);
      await analyzeImageWithAI(base64Data, mimeType);
    };
    reader.readAsDataURL(processedFile);
  };

  // AI 이미지 분석
  const analyzeImageWithAI = async (base64Data, mimeType) => {
    setIsAnalyzingImage(true);
    setImageAnalysisResult(null);

    try {
      const result = await analyzeMedicineImage(base64Data, mimeType);
      console.log("이미지 분석 결과:", result);

      setIsAnalyzingImage(false); // 로딩 종료 즉시 처리

      if (result.success && result.verifiedMedicines?.length > 0) {
        setImageAnalysisResult(result);
        setSelectedMedicines(result.verifiedMedicines.map(() => true));
        setShowMedicineSelectPopup(true);
      } else {
        // UI에 에러 메시지 표시
        const msg =
          result.message ||
          "이미지에서 의약품이나 건강기능식품을 식별할 수 없습니다.";
        setSearchErrorMessage(msg);

        // 알럿 표시 (UI 렌더링 후 실행되도록 약간의 지연 없이 동기 호출 시도, 실패 시 확인용)
        alert(msg);
      }
    } catch (error) {
      setIsAnalyzingImage(false);
      console.error("이미지 분석 실패:", error);

      const errorMsg =
        error.response?.data?.message || "이미지 분석 중 오류가 발생했습니다.";

      setSearchErrorMessage(errorMsg);
      alert(errorMsg);

      setImageAnalysisResult({
        success: false,
        message: errorMsg,
        verifiedMedicines: [],
      });
    }
  };

  const handleResetImageCapture = () => {
    setCapturedImage(null);
    setImageAnalysisResult(null);
    setSelectedMedicines([]);
    setShowMedicineSelectPopup(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (cameraInputRef.current) cameraInputRef.current.value = "";
  };

  // 결과 페이지네이션
  const displayedResults = searchResults.slice(0, displayCount);

  return (
    <div className="medicine-page medicine-add-page">
      {/* 헤더 */}
      <div className="medicine__add-header">
        <button className="medicine__back-btn" onClick={() => navigate(-1)}>
          <span className="material-symbols-rounded">arrow_back</span>
        </button>
        <h1>약 등록</h1>
      </div>

      <div className="medicine__add-content">
        {/* 이미지 분석 섹션 */}
        <div className="medicine__image-section">
          <button
            className="medicine__camera-btn"
            onClick={() => setShowImageSourceModal(true)}
            disabled={isAnalyzingImage}
          >
            <span className="material-symbols-rounded">photo_camera</span>
            {isAnalyzingImage ? "분석 중..." : "사진으로 약 등록"}
          </button>
          <p className="medicine__camera-desc">
            약 봉지/알약 촬영하여 자동 인식
          </p>
        </div>

        {/* 검색 섹션 */}
        <div className="medicine__search-section">
          <h3>🔍 약 검색</h3>
          <div className="medicine__search-box">
            <input
              type="text"
              className="medicine__search-input"
              placeholder="의약품 또는 건강기능식품 이름을 입력하세요"
              value={searchKeyword}
              onChange={(e) => setSearchKeyword(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSearch()}
            />
            <button
              className="medicine__search-btn"
              onClick={handleSearch}
              disabled={isLoading}
            >
              {isLoading ? "..." : "검색"}
            </button>
          </div>

          {/* 검색 결과 타입 표시 제거됨 */}

          {/* 에러 메시지 */}
          {searchErrorMessage && (
            <div className="medicine__search-error">
              <span className="material-symbols-rounded">warning</span>
              {searchErrorMessage}
            </div>
          )}
        </div>

        {/* 검색 결과 리스트 */}
        {hasSearched && !searchErrorMessage && (
          <div className="medicine__results">
            {isLoading ? (
              <p className="medicine__loading">검색 중...</p>
            ) : searchResultType === "both" ? (
              /* 🆕 두 카테고리 모두 표시 (제조사/질병 검색) */
              <>
                {/* 의약품 섹션 */}
                {medicineResults.length > 0 && (
                  <div className="medicine__section">
                    <h3 className="medicine__section-title">
                      💊 의약품 ({medicineResults.length}건)
                    </h3>
                    <ul className="medicine__result-list">
                      {medicineResults
                        .slice(0, displayCount)
                        .map((item, idx) => (
                          <li
                            key={item.itemSeq || `med-${idx}`}
                            className="medicine__result-item"
                            onClick={() => handleAddMedicine(item)}
                          >
                            <div className="medicine__result-info">
                              <h4>{item.itemName}</h4>
                              <p>{item.entpName}</p>
                            </div>
                            <button
                              className="medicine__add-item-btn"
                              disabled={isAdding}
                            >
                              {isAdding ? "..." : "+"}
                            </button>
                          </li>
                        ))}
                    </ul>
                    {displayCount < medicineResults.length && (
                      <button
                        className="medicine__load-more"
                        onClick={() => setDisplayCount((prev) => prev + 30)}
                      >
                        더보기 ({medicineResults.length - displayCount}개 남음)
                      </button>
                    )}
                  </div>
                )}

                {/* 건강기능식품 섹션 */}
                {healthFoodResults.length > 0 && (
                  <div className="medicine__section">
                    <h3 className="medicine__section-title">
                      💚 건강기능식품 ({healthFoodResults.length}건)
                    </h3>
                    <div className="medicine__card-grid">
                      {healthFoodResults
                        .slice(0, displayCount)
                        .map((item, idx) => (
                          <div
                            key={item.itemSeq || `hf-${idx}`}
                            className="medicine__card"
                            onClick={() => handleAddMedicine(item)}
                          >
                            {item.image && (
                              <img
                                src={item.image}
                                alt={item.itemName}
                                className="medicine__card-image"
                              />
                            )}
                            <div className="medicine__card-info">
                              <h4>{item.itemName}</h4>
                              <p>{item.entpName}</p>
                            </div>
                          </div>
                        ))}
                    </div>
                    {displayCount < healthFoodResults.length && (
                      <button
                        className="medicine__load-more"
                        onClick={() => setDisplayCount((prev) => prev + 30)}
                      >
                        더보기 ({healthFoodResults.length - displayCount}개
                        남음)
                      </button>
                    )}
                  </div>
                )}

                {/* 둘 다 없으면 */}
                {medicineResults.length === 0 &&
                  healthFoodResults.length === 0 && (
                    <p className="medicine__no-results">
                      검색 결과가 없습니다.
                    </p>
                  )}
              </>
            ) : searchResults.length === 0 &&
              medicineResults.length === 0 &&
              healthFoodResults.length === 0 ? (
              <p className="medicine__no-results">검색 결과가 없습니다.</p>
            ) : (
              <>
                {/* 검색 결과 타입 표시 제거됨 */}

                {/* 건강기능식품: 이미지 카드 형태 */}
                {searchResultType === "healthFood" ? (
                  <div className="medicine__card-grid">
                    {healthFoodResults
                      .slice(0, displayCount)
                      .map((item, idx) => (
                        <div
                          key={item.itemSeq || idx}
                          className="medicine__card"
                          onClick={() => handleAddMedicine(item)}
                        >
                          {item.image && (
                            <img
                              src={item.image}
                              alt={item.itemName}
                              className="medicine__card-image"
                            />
                          )}
                          <div className="medicine__card-info">
                            <h4>{item.itemName}</h4>
                            <p>{item.entpName}</p>
                          </div>
                        </div>
                      ))}
                  </div>
                ) : (
                  /* 의약품: 텍스트 리스트 형태 */
                  <ul className="medicine__result-list">
                    {medicineResults.slice(0, displayCount).map((item, idx) => (
                      <li
                        key={item.itemSeq || idx}
                        className="medicine__result-item"
                        onClick={() => handleAddMedicine(item)}
                      >
                        <div className="medicine__result-info">
                          <h4>{item.itemName}</h4>
                          <p>{item.entpName}</p>
                        </div>
                        <button
                          className="medicine__add-item-btn"
                          disabled={isAdding}
                        >
                          {isAdding ? "..." : "+"}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                {/* 더보기 버튼 */}
                {displayCount <
                  (searchResultType === "healthFood"
                    ? healthFoodResults.length
                    : medicineResults.length) && (
                  <button
                    className="medicine__load-more"
                    onClick={() => setDisplayCount((prev) => prev + 30)}
                  >
                    더보기 (
                    {(searchResultType === "healthFood"
                      ? healthFoodResults.length
                      : medicineResults.length) - displayCount}
                    개 남음)
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* 이미지 소스 모달 */}
      {showImageSourceModal && (
        <ImageSourceModal
          isOpen={true}
          onClose={() => setShowImageSourceModal(false)}
          onSelectCamera={() => {
            setShowImageSourceModal(false);
            cameraInputRef.current?.click();
          }}
          onSelectGallery={() => {
            setShowImageSourceModal(false);
            fileInputRef.current?.click();
          }}
        />
      )}

      {/* 숨겨진 파일 input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleImageFileSelect}
        style={{ display: "none" }}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleImageFileSelect}
        style={{ display: "none" }}
      />

      {/* 약 선택 팝업 (이미지 분석 결과) - 추가됨 */}
      {showMedicineSelectPopup && imageAnalysisResult?.verifiedMedicines && (
        <MedicineSelectPopup
          medicines={imageAnalysisResult.verifiedMedicines}
          onClose={handleResetImageCapture}
          onAdd={handleSelectedMedicinesAdd}
        />
      )}

      {/* 상세 팝업 */}
      {showMedicineDetailPopup && selectedMedicineDetail && (
        <MedicineDetailPopup
          medicine={selectedMedicineDetail}
          onClose={() => {
            setShowMedicineDetailPopup(false);
            setSelectedMedicineDetail(null);
          }}
          onAdd={() => {
            handleAddMedicine(selectedMedicineDetail);
            setShowMedicineDetailPopup(false);
          }}
        />
      )}
    </div>
  );
};

export default MedicineAdd;
