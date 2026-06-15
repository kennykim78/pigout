import { create } from "zustand";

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
  logout: () => void;
  initializeAuth: () => void;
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

  logout: () => {
    localStorage.removeItem("auth_token");
    localStorage.removeItem("auth_provider");
    localStorage.removeItem("user_data");
    sessionStorage.removeItem("auth_token");
    sessionStorage.removeItem("auth_provider");
    sessionStorage.removeItem("user_data");
    set({
      user: null,
      isAuthenticated: false,
    });
  },

  initializeAuth: () => {
    // Check both storages
    const token =
      localStorage.getItem("auth_token") ||
      sessionStorage.getItem("auth_token");
    const provider =
      localStorage.getItem("auth_provider") ||
      sessionStorage.getItem("auth_provider");
    const userData =
      localStorage.getItem("user_data") || sessionStorage.getItem("user_data");

    if (token && userData) {
      try {
        set({
          user: JSON.parse(userData),
          isAuthenticated: true,
          isLoading: false,
        });
        // Optional: Validate token with backend in background
      } catch (e) {
        console.error("Failed to restore auth session", e);
      }
    }
  },

  setLoading: (isLoading) => set({ isLoading }),
  setError: (error) => set({ error }),
}));
