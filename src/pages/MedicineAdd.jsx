import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useMedicineStore } from "../store/medicineStore";
import {
  searchUnified,
  addMedicine as addMedicineAPI,
  getMyMedicines,
  deleteMedicine,
} from "../services/api";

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
        isHealthFood: isHealthFood,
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
        <section className="px-6 pt-4">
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
              {isLoading && (
                <span className="text-on-surface-variant text-sm font-bold animate-pulse">
                  검색 중...
                </span>
              )}
            </div>
          </label>
        </section>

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

            {searchErrorMessage && (
              <p className="px-6 text-error font-medium">
                {searchErrorMessage}
              </p>
            )}

            {!searchErrorMessage &&
              medicineResults.length === 0 &&
              healthFoodResults.length === 0 && (
                <p className="px-6 text-on-surface-variant">
                  검색 결과가 없습니다.
                </p>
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
              },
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
    </div>
  );
};

export default MedicineAdd;
