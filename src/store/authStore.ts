import { create } from "zustand";
import { loginSocial } from "../services/api";

interface UserProfile {
  id: string;
  username?: string;
  full_name?: string;
  avatar_url?: string;
  diseases: string[];
  current_points: number;
}

interface AuthStore {
  user: UserProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;

  // Actions
  setUser: (user: UserProfile | null) => void;
  updateDiseases: (diseases: string[]) => void;
  login: (provider: string, token: string) => Promise<void>;
  logout: () => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
}

export const useAuthStore = create<AuthStore>((set) => ({
  user: null,
  isAuthenticated: false,
  isLoading: false,
  error: null,

  setUser: (user) =>
    set({
      user,
      isAuthenticated: !!user,
    }),

  updateDiseases: (diseases) =>
    set((state) => ({
      user: state.user ? { ...state.user, diseases } : null,
    })),

  login: async (provider, token) => {
    set({ isLoading: true, error: null });
    try {
      const response = await loginSocial(provider, token);
      if (response && response.user) {
        set({ user: response.user, isAuthenticated: true, isLoading: false });
      } else {
        throw new Error("Login failed: No user data");
      }
    } catch (error: any) {
      set({ error: error.message || "Login failed", isLoading: false });
      throw error;
    }
  },

  logout: () =>
    set({
      user: null,
      isAuthenticated: false,
    }),

  setLoading: (isLoading) => set({ isLoading }),
  setError: (error) => set({ error }),
}));
