import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  getMyFoodHistory,
  getMedicineAnalysisHistory,
} from "../services/api";

const PAGE_SIZE = 20;

const SettingsHistory = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const initialTab = location.state?.tab === "medicine" ? "medicine" : "food";
  const [activeTab, setActiveTab] = useState(initialTab);

  // 탭별 상태
  const [foodItems, setFoodItems] = useState([]);
  const [foodOffset, setFoodOffset] = useState(0);
  const [foodHasMore, setFoodHasMore] = useState(true);
  const [foodInitLoading, setFoodInitLoading] = useState(false);
  const [foodLoaded, setFoodLoaded] = useState(false);

  const [medItems, setMedItems] = useState([]);
  const [medOffset, setMedOffset] = useState(0);
  const [medHasMore, setMedHasMore] = useState(true);
  const [medInitLoading, setMedInitLoading] = useState(false);
  const [medLoaded, setMedLoaded] = useState(false);

  // 중복요청 가드 (탭 공용)
  const loadingRef = useRef(false);
  const sentinelRef = useRef(null);

  // ---- 음식 이력 로드 ----
  const loadFood = useCallback(
    async (offset) => {
      if (loadingRef.current) return;
      loadingRef.current = true;
      if (offset === 0) setFoodInitLoading(true);
      try {
        const res = await getMyFoodHistory(PAGE_SIZE, offset);
        const data = Array.isArray(res?.data) ? res.data : [];
        setFoodItems((prev) => (offset === 0 ? data : [...prev, ...data]));
        setFoodOffset(offset + data.length);
        setFoodHasMore(data.length === PAGE_SIZE);
      } catch (e) {
        console.warn("[SettingsHistory] 음식 이력 로드 실패:", e);
        setFoodHasMore(false);
      } finally {
        setFoodInitLoading(false);
        setFoodLoaded(true);
        loadingRef.current = false;
      }
    },
    [],
  );

  // ---- 약 이력 로드 (DB 실패 시 localStorage 폴백) ----
  const loadMed = useCallback(
    async (offset) => {
      if (loadingRef.current) return;
      loadingRef.current = true;
      if (offset === 0) setMedInitLoading(true);
      try {
        let data = [];
        try {
          const dbHistory = await getMedicineAnalysisHistory(
            PAGE_SIZE,
            offset,
          );
          data = Array.isArray(dbHistory) ? dbHistory : [];
        } catch (e) {
          console.warn(
            "[SettingsHistory] DB 약 이력 로드 실패, localStorage 폴백:",
            e,
          );
          if (offset === 0) {
            try {
              const stored = JSON.parse(
                localStorage.getItem("checkyak-medicine-history") || "[]",
              );
              data = Array.isArray(stored) ? stored : [];
            } catch {
              data = [];
            }
          }
        }
        setMedItems((prev) => (offset === 0 ? data : [...prev, ...data]));
        setMedOffset(offset + data.length);
        setMedHasMore(data.length === PAGE_SIZE);
      } finally {
        setMedInitLoading(false);
        setMedLoaded(true);
        loadingRef.current = false;
      }
    },
    [],
  );

  // 탭 최초 진입 시 첫 페이지 로드
  useEffect(() => {
    if (activeTab === "food" && !foodLoaded && !loadingRef.current) {
      loadFood(0);
    } else if (activeTab === "medicine" && !medLoaded && !loadingRef.current) {
      loadMed(0);
    }
  }, [activeTab, foodLoaded, medLoaded, loadFood, loadMed]);

  // 무한스크롤 옵저버
  useEffect(() => {
    const node = sentinelRef.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0].isIntersecting) return;
        if (loadingRef.current) return;
        if (activeTab === "food" && foodHasMore) {
          loadFood(foodOffset);
        } else if (activeTab === "medicine" && medHasMore) {
          loadMed(medOffset);
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [
    activeTab,
    foodHasMore,
    foodOffset,
    medHasMore,
    medOffset,
    loadFood,
    loadMed,
  ]);

  // ---- 음식 항목 네비게이트 (Main.jsx 이식) ----
  const goFood = (item) => {
    const hasDetailed = item.detailed_analysis || item.detailed_analysis_json;
    const path = hasDetailed ? "/result2" : "/food/quick-result";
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
        useStreaming: !hasDetailed,
      },
    });
  };

  // ---- 약 항목 네비게이트 (Medicine.jsx 이식) ----
  const goMed = (item) => {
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
        medicines: item.currentMedicines || [],
        existingMedicines: (item.currentMedicines || []).map((med) => ({
          id: med?.id,
          name: med?.itemName || med?.name,
          itemName: med?.itemName || med?.name,
          apiMatch: {
            itemName: med?.itemName || med?.name,
          },
        })),
        newMedicines:
          item.verifiedMedicines ||
          (item.medicines || []).map((name) => ({
            detectedName: name,
            apiMatch: { itemName: name },
          })),
      },
    });
  };

  const isInitLoading =
    activeTab === "food" ? foodInitLoading : medInitLoading;
  const isLoaded = activeTab === "food" ? foodLoaded : medLoaded;
  const items = activeTab === "food" ? foodItems : medItems;
  const hasMore = activeTab === "food" ? foodHasMore : medHasMore;
  const isEmpty = isLoaded && !isInitLoading && items.length === 0;

  return (
    <div className="bg-surface-container-lowest text-on-surface min-h-screen flex flex-col font-body">
      {/* TopAppBar */}
      <header className="bg-surface-container-low/70 backdrop-blur-md sticky top-0 z-50 flex items-center w-full px-6 h-16">
        <div className="flex items-center gap-4 w-full">
          <button
            onClick={() => navigate(-1)}
            aria-label="뒤로가기"
            className="hover:bg-surface-container transition-colors p-2 rounded-full active:scale-95 duration-200"
          >
            <span className="material-symbols-outlined text-primary text-[24px]">
              arrow_back
            </span>
          </button>
          <h1 className="font-headline text-[24px] font-bold text-on-surface">
            분석 이력
          </h1>
        </div>
      </header>

      {/* 탭바 */}
      <div className="sticky top-16 z-40 bg-surface-container-lowest/90 backdrop-blur-md border-b border-outline-variant/20">
        <div className="max-w-lg mx-auto w-full flex">
          {[
            { key: "food", label: "음식" },
            { key: "medicine", label: "약" },
          ].map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`flex-1 py-3.5 text-[16px] font-semibold transition-colors border-b-2 ${
                  active
                    ? "text-secondary border-secondary"
                    : "text-on-surface-variant border-transparent"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <main className="flex-1 max-w-lg mx-auto w-full px-6 py-6">
        {isInitLoading ? (
          <div className="text-center py-20">
            <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-secondary mx-auto" />
          </div>
        ) : isEmpty ? (
          <div className="text-center py-20 text-on-surface-variant text-[15px]">
            아직 분석 이력이 없습니다.
          </div>
        ) : activeTab === "food" ? (
          <div className="flex flex-col gap-2">
            {foodItems.map((item) => {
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
                  onClick={() => goFood(item)}
                  className={`w-full flex items-center justify-between px-4 py-3 rounded-2xl ${bg} border border-surface-container/50 active:scale-[0.98] transition-transform`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="material-symbols-outlined text-on-surface-variant text-[20px]"
                      style={{ fontVariationSettings: "'FILL' 1" }}
                    >
                      restaurant
                    </span>
                    <span className="text-[16px] font-semibold text-on-surface text-left">
                      {item.food_name}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 ml-2">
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
        ) : (
          <div className="flex flex-col gap-2">
            {medItems.map((item, idx) => (
              <button
                key={item.id || idx}
                onClick={() => goMed(item)}
                className="bg-surface-container-lowest rounded-2xl px-4 py-3 border border-outline-variant/20 flex flex-col gap-1 text-left"
              >
                <div className="flex items-center justify-between">
                  <div className="flex flex-wrap gap-1.5">
                    {(Array.isArray(item?.medicines) ? item.medicines : []).map(
                      (name, i) => (
                        <span
                          key={i}
                          className="text-[13px] font-semibold text-on-surface bg-surface-container px-2.5 py-1 rounded-full"
                        >
                          {name}
                        </span>
                      ),
                    )}
                  </div>
                  <span className="text-[11px] text-on-surface-variant shrink-0 ml-2">
                    {(() => {
                      const d = new Date(
                        item.createdAt || item.created_at || item.date,
                      );
                      return isNaN(d.getTime())
                        ? ""
                        : d.toLocaleDateString("ko-KR", {
                            month: "short",
                            day: "numeric",
                          });
                    })()}
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}

        {/* 무한스크롤 sentinel + 추가 로딩 스피너 */}
        {!isEmpty && (
          <div ref={sentinelRef} className="py-4">
            {hasMore && !isInitLoading && items.length > 0 && (
              <div className="flex justify-center">
                <div className="animate-spin rounded-full h-6 w-6 border-t-2 border-secondary" />
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
};

export default SettingsHistory;
