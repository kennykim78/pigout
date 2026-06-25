import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

// 전면 광고 빈도 카운터. 타입별 호출 카운트를 영속화하고, 규칙에 맞는 호출에서만 true.
//   quick: 3회 중 1회 (KO 현행 빈도 유지)
// (deep/otc는 빈도 카운터를 쓰지 않음 — 상세 결과는 보상형 전면 게이트가 처리)
const EVERY: Record<string, number> = { quick: 3 };

interface AdState {
  quickCount: number;
  shouldShowInterstitial: (type: string) => boolean;
}

export const useAdStore = create<AdState>()(
  persist(
    (set, get) => ({
      quickCount: 0,
      shouldShowInterstitial: (type) => {
        const every = EVERY[type];
        if (!every) return false;
        const key = `${type}Count` as keyof AdState;
        const next = ((get()[key] as number) || 0) + 1;
        set({ [key]: next } as Partial<AdState>);
        return next % every === 0;
      },
    }),
    {
      name: "checkyak_ad_counters",
      storage: createJSONStorage(() => localStorage),
    },
  ),
);
