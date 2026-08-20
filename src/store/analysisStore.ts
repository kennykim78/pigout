import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

interface DetailedAnalysis {
  goodPoints?: string[];
  badPoints?: string[];
  pros?: string[];
  cons?: string[];
  nutrition?: Record<string, number>;
  riskFactors?: Record<string, boolean>;
  medicalAnalysis?: {
    drug_food_interactions?: Array<{
      medicine_name: string;
      risk_level: string;
      interaction: string;
      recommendation: string;
    }>;
  };
  timingGuide?: {
    recommendedTime?: string;
    avoidTime?: string;
    reason?: string;
    [key: string]: unknown;
  };
  alternatives?: Array<{
    name: string;
    reason: string;
  }>;
  summary?: string;
  expertAdvice?: string;
  servingSize?: {
    amount: number;
    unit: string;
  };
  [key: string]: unknown;
}

// 캐시 유효 시간: 7일
const CACHE_TTL = 7 * 24 * 60 * 60 * 1000;
// 음식당 최대 캐시 개수 (너무 많이 쌓이는 것 방지)
const MAX_CACHE_PER_FOOD = 5;

interface UserContext {
  age: number;
  gender: string;
  diseases: string[];
  medicines: string[];
}

interface CacheEntry {
  data: DetailedAnalysis;
  timestamp: number;
  context: UserContext;
}

interface AnalysisStore {
  // 음식 이름을 키로 하여 여러 상황(Context)의 분석 결과를 배열로 저장
  cache: Record<string, CacheEntry[]>;

  // Actions
  // 정확히 일치하는 데이터나, 부분적으로 일치하는 데이터를 찾아서 반환
  findAnalysis: (
    foodName: string,
    currentContext: UserContext,
  ) => { exact: DetailedAnalysis | null; partial: DetailedAnalysis | null };

  addAnalysis: (
    foodName: string,
    data: DetailedAnalysis,
    context: UserContext,
  ) => void;

  clearAllCache: () => void;
}

export const useAnalysisStore = create<AnalysisStore>()(
  persist(
    (set, get) => ({
      cache: {},

      findAnalysis: (foodName, currentContext) => {
        const { cache } = get();
        const key = foodName.toLowerCase().trim();
        const entries = cache[key];

        if (!entries || entries.length === 0) {
          return { exact: null, partial: null };
        }

        const now = Date.now();
        // 유효한 캐시만 필터링 (TTL 체크)
        const validEntries = entries.filter(
          (e) => now - e.timestamp <= CACHE_TTL,
        );

        if (validEntries.length === 0) {
          // 만료된 데이터 정리
          set((state) => {
            const newCache = { ...state.cache };
            delete newCache[key];
            return { cache: newCache };
          });
          return { exact: null, partial: null };
        }

        // 1. 완전 일치 찾기 (약물까지 모두 동일)
        const exactMatch = validEntries.find((entry) => {
          return (
            entry.context.age === currentContext.age &&
            entry.context.gender === currentContext.gender &&
            JSON.stringify(entry.context.diseases.sort()) ===
              JSON.stringify(currentContext.diseases.sort()) &&
            JSON.stringify(entry.context.medicines.sort()) ===
              JSON.stringify(currentContext.medicines.sort())
          );
        });

        if (exactMatch) {
          console.log(`[AnalysisStore] 완전 일치 캐시 발견: ${foodName}`);
          return { exact: exactMatch.data, partial: null };
        }

        // 2. 부분 일치 찾기 (기본 프로필+질병은 같지만, 약물이 다른 경우)
        // -> 영양성분, 장단점 등은 재사용 가능
        const partialMatch = validEntries.find((entry) => {
          return (
            entry.context.age === currentContext.age &&
            entry.context.gender === currentContext.gender &&
            JSON.stringify(entry.context.diseases.sort()) ===
              JSON.stringify(currentContext.diseases.sort())
          );
        });

        if (partialMatch) {
          console.log(
            `[AnalysisStore] 부분 일치(약물 변경) 캐시 발견: ${foodName}`,
          );
          return { exact: null, partial: partialMatch.data };
        }

        return { exact: null, partial: null };
      },

      addAnalysis: (foodName, data, context) => {
        const key = foodName.toLowerCase().trim();
        const newEntry: CacheEntry = {
          data,
          timestamp: Date.now(),
          context: {
            ...context,
            diseases: [...context.diseases].sort(),
            medicines: [...context.medicines].sort(),
          },
        };

        console.log(`[AnalysisStore] 캐시 추가: ${foodName}`);

        set((state) => {
          const existingEntries = state.cache[key] || [];

          // 중복 엔트리 제거 (동일 context가 있으면 덮어쓰기 위해)
          const filteredEntries = existingEntries.filter((entry) => {
            const isSameContext =
              entry.context.age === context.age &&
              entry.context.gender === context.gender &&
              JSON.stringify(entry.context.diseases) ===
                JSON.stringify(newEntry.context.diseases) &&
              JSON.stringify(entry.context.medicines) ===
                JSON.stringify(newEntry.context.medicines);
            return !isSameContext;
          });

          // 새 엔트리 추가 (최신이 앞에 오도록)
          const newEntries = [newEntry, ...filteredEntries].slice(
            0,
            MAX_CACHE_PER_FOOD,
          );

          return {
            cache: {
              ...state.cache,
              [key]: newEntries,
            },
          };
        });
      },

      clearAllCache: () => set({ cache: {} }),
    }),
    {
      name: "checkyak-analysis-storage-v3", // 브랜드 통일(pigout→checkyak) 리네임. 로컬 분석 캐시 전용이라 키 변경 시 캐시만 초기화된다.
      storage: createJSONStorage(() => localStorage),
    },
  ),
);
