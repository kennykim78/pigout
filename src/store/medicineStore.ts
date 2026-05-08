import { create } from "zustand";

interface Medicine {
  id: string;
  name: string;
  itemName: string;
  entpName?: string;
  drugClass?: string;
  dosage?: string;
  frequency?: string;
  efcyQesitm?: string | null;
  useMethodQesitm?: string | null;
  atpnWarnQesitm?: string | null;
  seQesitm?: string | null;
  intrcQesitm?: string | null;
  isActive: boolean;
  createdAt: string;
  _isHealthFunctionalFood?: boolean;
  _isAIGenerated?: boolean;
  _source?: string | null;
  _hasDetailedInfo?: boolean;
  [key: string]: any; // 추가 필드 유연성
}

// 캐시 유효 시간: 10분
const CACHE_TTL = 10 * 60 * 1000;

interface MedicineStore {
  medicines: Medicine[];
  activeMedicines: Medicine[];
  isLoading: boolean;
  error: string | null;
  lastFetchTime: number | null;

  // Actions
  setMedicines: (medicines: Medicine[]) => void;
  addMedicine: (medicine: Medicine) => void;
  updateMedicine: (id: string, updates: Partial<Medicine>) => void;
  deleteMedicine: (id: string) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;

  // 캐시 관련
  shouldRefetch: () => boolean;
  invalidateCache: () => void;

  // Helpers
  getMedicinesNames: () => string[];
}

export const useMedicineStore = create<MedicineStore>((set, get) => ({
  medicines: [],
  activeMedicines: [],
  isLoading: false,
  error: null,
  lastFetchTime: null,

  setMedicines: (medicines) =>
    set({
      medicines,
      activeMedicines: medicines.filter((m) => m.isActive),
      lastFetchTime: Date.now(),
    }),

  addMedicine: (medicine) =>
    set((state) => ({
      medicines: [medicine, ...state.medicines],
      activeMedicines: medicine.isActive
        ? [medicine, ...state.activeMedicines]
        : state.activeMedicines,
    })),

  updateMedicine: (id, updates) =>
    set((state) => {
      const updated = state.medicines.map((m) =>
        m.id === id ? { ...m, ...updates } : m
      );
      return {
        medicines: updated,
        activeMedicines: updated.filter((m) => m.isActive),
      };
    }),

  deleteMedicine: (id) =>
    set((state) => ({
      medicines: state.medicines.filter((m) => m.id !== id),
      activeMedicines: state.activeMedicines.filter((m) => m.id !== id),
    })),

  setLoading: (isLoading) => set({ isLoading }),
  setError: (error) => set({ error }),

  // 캐시 만료 여부 확인 (true = 새로 fetch 필요)
  shouldRefetch: () => {
    const { medicines, lastFetchTime } = get();
    if (medicines.length === 0) return true;
    if (!lastFetchTime) return true;
    return Date.now() - lastFetchTime > CACHE_TTL;
  },

  // 캐시 무효화 (약 추가/삭제 시 호출)
  invalidateCache: () => set({ lastFetchTime: null }),

  getMedicinesNames: () => {
    const { activeMedicines } = get();
    return activeMedicines
      .map((m) => m.itemName || m.name)
      .filter(Boolean);
  },
}));

