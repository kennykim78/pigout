import { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  addMedicine as addMedicineAPI,
  analyzeQuickMedicineCompatibility,
} from "../services/api";
import { useMedicineStore } from "../store/medicineStore";
import AppAlertModal from "../components/AppAlertModal";
import {
  looksLikeHealthFood,
  resolveIsHealthFood,
} from "../utils/medicineUtils";

const MedicineConfirm = () => {
  const location = useLocation();
  const navigate = useNavigate();

  // state: { analysisData, inputImage, medicines }
  const {
    analysisData,
    inputImage,
    medicines: currentMedicines,
  } = location.state || {};
  const { setMedicines } = useMedicineStore();

  const [verifiedList, setVerifiedList] = useState([]);
  const [selectedStates, setSelectedStates] = useState([]);
  const [editingIndex, setEditingIndex] = useState(null);
  const [editName, setEditName] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  // 안내/오류 메시지 (원시 브라우저 alert 대체).
  // { message, next? } — next 가 있으면 모달을 닫은 뒤 실행한다.
  const [alertState, setAlertState] = useState(null);

  useEffect(() => {
    if (!analysisData) {
      navigate(-1);
      return;
    }

    // analysisData.verifiedMedicines = array of { detectedName, apiMatch: {...} }
    const list = analysisData.verifiedMedicines || [];
    setVerifiedList(list);
    setSelectedStates(new Array(list.length).fill(true));
  }, [analysisData, navigate]);

  const toggleSelect = (index) => {
    setSelectedStates((prev) => {
      const nw = [...prev];
      nw[index] = !nw[index];
      return nw;
    });
  };

  const handleEditClick = (index, currentName) => {
    setEditingIndex(index);
    setEditName(currentName);
  };

  const saveEdit = (index) => {
    setVerifiedList((prev) => {
      const nw = [...prev];
      if (nw[index].apiMatch) {
        nw[index].apiMatch.itemName = editName;
      } else {
        nw[index].detectedName = editName;
      }
      return nw;
    });
    setEditingIndex(null);
  };

  const handleSaveToMyMedicines = async () => {
    // Only save the selected ones
    const toRegister = verifiedList.filter((_, idx) => selectedStates[idx]);
    if (toRegister.length === 0) {
      setAlertState({ message: "추가할 약을 선택해주세요." });
      return;
    }

    setIsAdding(true);
    let successCount = 0;

    for (const med of toRegister) {
      try {
        const itemName = med.apiMatch?.itemName || med.detectedName;
        const entpName =
          med.apiMatch?.entpName || med.manufacturer || "(정보 없음)";
        const itemSeq = med.apiMatch?.itemSeq || "";

        await addMedicineAPI({
          itemName,
          entpName,
          itemSeq,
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

    setIsAdding(false);
    if (successCount > 0) {
      // 모달은 브라우저 alert 와 달리 흐름을 멈추지 않으므로, 이동은 모달을 닫은 뒤에 한다.
      // (여기서 바로 navigate 하면 모달이 뜨자마자 언마운트돼 메시지를 못 본다)
      // 약 체크 탭(/medicine)이 아니라 약 검색·등록(/medicine/add)으로 돌아간다.
      // 탭으로 빠져나가면 한 번에 한 묶음만 등록하고 흐름이 끊겨서, 약을 여러 개
      // 등록하려면 매번 처음부터 다시 들어와야 했다. 등록 화면은 현재 복용약 목록도
      // 함께 보여주므로 방금 추가한 약을 확인하면서 이어서 더 추가할 수 있다.
      setAlertState({
        message: `${successCount}개의 약이 추가되었습니다.`,
        next: () => navigate("/medicine/add"),
      });
    } else {
      setAlertState({ message: "약 추가에 실패했습니다." });
    }
  };

  const handleAnalyze = async () => {
    const toAnalyze = verifiedList.filter((_, idx) => selectedStates[idx]);
    if (toAnalyze.length === 0) {
      setAlertState({ message: "분석할 약을 선택해주세요." });
      return;
    }

    setIsAnalyzing(true);

    const medicineNames = toAnalyze
      .map((m) => m.apiMatch?.itemName || m.detectedName)
      .filter(Boolean);

    let quickCheck = null;
    try {
      const result = await analyzeQuickMedicineCompatibility(medicineNames);
      quickCheck = {
        status: result?.status || "good",
        message:
          result?.message ||
          "현재 복용약과 신규 약 사이에서 확인된 병용주의 정보가 없습니다.",
      };
    } catch {
      quickCheck = {
        status: "unknown",
        message: "빠른 분석에 실패했습니다. 상세분석에서 다시 확인해주세요.",
      };
    }

    setIsAnalyzing(false);

    navigate("/medicine/quick-result", {
      state: {
        analysisData: {
          ...analysisData,
          verifiedMedicines: toAnalyze,
          quickCheck,
        },
        inputImage,
        medicines: currentMedicines,
        existingMedicines: currentMedicines || [],
        newMedicines: toAnalyze,
      },
    });
  };

  return (
    <div className="bg-surface-container-low text-on-surface min-h-screen flex flex-col items-center font-body">
      {/* TopAppBar */}
      <header className="bg-surface/70 backdrop-blur-md sticky top-0 z-50 w-full flex items-center justify-between px-6 py-4 border-b border-surface-container/30">
        <div className="flex items-center gap-4">
          <button
            onClick={() => navigate(-1)}
            className="hover:bg-surface-container transition-colors p-2 rounded-full active:scale-95 duration-150 ease-in-out"
          >
            <span className="material-symbols-outlined text-primary">
              arrow_back
            </span>
          </button>
          <h1 className="text-2xl font-bold text-on-surface leading-none">
            약 확인
          </h1>
        </div>
        <div className="w-10"></div>
      </header>

      <main className="w-full max-w-md px-6 pt-4 pb-40 flex flex-col gap-8 flex-grow">
        {/* Image Preview Section */}
        {inputImage && (
          <section className="w-full">
            <div className="aspect-[16/9] w-full rounded-3xl overflow-hidden bg-surface-container shadow-sm border border-outline-variant/10">
              <img
                src={inputImage}
                alt="Medicine preview"
                className="w-full h-full object-cover"
              />
            </div>
          </section>
        )}

        {/* Recognition List Section */}
        <section className="flex flex-col gap-6">
          <h2 className="text-[18px] font-bold text-on-surface flex items-center gap-2">
            <span
              className="material-symbols-outlined text-secondary"
              style={{ fontVariationSettings: "'FILL' 1" }}
            >
              psychology
            </span>
            AI가 인식한 약 목록:
          </h2>

          <div className="flex flex-col gap-3">
            {verifiedList.map((med, idx) => {
              const name = med.apiMatch?.itemName || med.detectedName;
              const isChecked = selectedStates[idx];
              const isWarning = !med.apiMatch; // If no API match, it's a warning state

              if (editingIndex === idx) {
                return (
                  <div
                    key={idx}
                    className="bg-surface-container-lowest p-4 rounded-2xl flex items-center justify-between shadow-sm"
                  >
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="border-b border-secondary bg-transparent focus:ring-0 text-lg font-bold text-on-surface w-full p-1 mr-2"
                      autoFocus
                    />
                    <button
                      onClick={() => saveEdit(idx)}
                      className="bg-secondary text-white px-4 py-1.5 rounded-full font-bold text-sm shrink-0"
                    >
                      저장
                    </button>
                  </div>
                );
              }

              return (
                <div
                  key={idx}
                  onClick={() => toggleSelect(idx)}
                  className={`${isWarning ? "bg-[#FFF8E1] border-caution" : "bg-surface-container-lowest"} border ${isChecked ? "border-solid" : "border-transparent opacity-60"} p-4 rounded-2xl flex items-center justify-between cursor-pointer transition-all active:scale-[0.98]`}
                >
                  <div className="flex items-center gap-4">
                    <div
                      className={`w-6 h-6 rounded-md border-2 flex items-center justify-center shrink-0 ${isChecked ? (isWarning ? "bg-caution border-caution" : "bg-secondary border-secondary") : "border-surface-variant"}`}
                    >
                      {isChecked && (
                        <span
                          className="material-symbols-outlined text-white text-sm"
                          style={{ fontVariationSettings: "'wght' 700" }}
                        >
                          check
                        </span>
                      )}
                    </div>
                    <div className="flex flex-col">
                      <span
                        className={`text-lg ${isWarning ? "font-bold text-caution" : "font-medium text-on-surface"}`}
                      >
                        {name}
                      </span>
                      {isWarning && (
                        <span className="text-xs text-caution font-medium">
                          인식이 불분명합니다
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleEditClick(idx, name);
                    }}
                    className={`flex items-center gap-1 px-3 py-1.5 rounded-full font-bold text-sm shrink-0 ${isWarning ? "bg-caution/10 text-caution border border-caution/20" : "text-on-surface-variant hover:bg-surface-container"}`}
                  >
                    <span className="material-symbols-outlined text-sm">
                      {isWarning ? "edit_note" : "edit"}
                    </span>
                    {isWarning ? "수정" : ""}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Informational Prompt */}
        <section className="bg-secondary-fixed/30 p-5 rounded-3xl flex items-start gap-4">
          <p className="text-on-surface-variant text-[15px] leading-relaxed">
            인식된 정보가 실제 약품과 다를 경우 수정 버튼을 눌러 직접
            변경해주세요.
          </p>
        </section>
      </main>

      {/* Bottom CTA Action Area */}
      <div className="fixed bottom-0 left-0 right-0 bg-gradient-to-t from-surface-container-low via-surface-container-low to-transparent flex justify-center pointer-events-none flex-col gap-3 p-6 pb-safe z-40 max-w-md mx-auto">
        <button
          onClick={handleSaveToMyMedicines}
          disabled={isAdding}
          className="pointer-events-auto w-full h-[48px] border-2 border-[#B82886] text-[#B82886] font-bold text-[17px] rounded-[12px] bg-white/80 backdrop-blur-sm flex items-center justify-center gap-2 active:scale-95 transition-transform shadow-sm disabled:opacity-50"
        >
          {isAdding ? (
            "추가 중..."
          ) : (
            <>
              <span className="material-symbols-outlined text-[20px]">
                save
              </span>
              내 복용약에 추가
            </>
          )}
        </button>
        {!location.state?.hideAnalyze && (
          <button
            onClick={handleAnalyze}
            disabled={isAnalyzing}
            className="pointer-events-auto w-full h-[52px] bg-[#1C1B1B] text-surface-container-lowest font-bold text-lg rounded-2xl shadow-xl flex items-center justify-center gap-2 active:scale-95 transition-transform disabled:opacity-70"
          >
            {isAnalyzing ? (
              <>
                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                빠른 분석 중...
              </>
            ) : (
              <>
                <span className="material-symbols-outlined">analytics</span>이
                약들로 분석하기
              </>
            )}
          </button>
        )}
      </div>

      <AppAlertModal
        isOpen={!!alertState}
        message={alertState?.message || ""}
        onClose={() => {
          const next = alertState?.next;
          setAlertState(null);
          next?.();
        }}
      />
    </div>
  );
};

export default MedicineConfirm;
