/// <reference types="vite/client" />
/**
 * Admin API 서비스
 * 관리자 페이지 전용 API 함수 모음
 */
import axios from "axios";

// 환경에 따라 API URL 동적 선택
// - 로컬 개발 (localhost, 127.0.0.1, 192.168.0.4): 로컬 백엔드 사용
// - 프로덕션: 자체 호스팅 백엔드 (checkyak.wemeet.co.kr) 사용
const getApiBaseUrl = () => {
  if (import.meta.env.VITE_API_URL) {
    return import.meta.env.VITE_API_URL;
  }

  if (typeof window !== "undefined") {
    const hostname = window.location.hostname;

    // 로컬 개발 환경 (localhost, 127.0.0.1, 네트워크 IP)은 로컬 백엔드 사용
    if (
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      hostname === "192.168.0.4"
    ) {
      return "http://192.168.0.4:3001/api";
    }
  }

  // 그 외 모든 환경은 자체 호스팅 백엔드 사용
  return "https://checkyak.wemeet.co.kr/api";
};

export const API_BASE_URL = getApiBaseUrl();

const adminClient = axios.create({
  baseURL: `${API_BASE_URL}/admin`,
  headers: {
    "Content-Type": "application/json",
  },
});

// 요청 인터셉터: 저장된 어드민 키를 모든 요청 헤더(x-admin-key)에 첨부
adminClient.interceptors.request.use((config) => {
  const adminKey =
    typeof window !== "undefined"
      ? sessionStorage.getItem("adminKey")
      : null;
  if (adminKey) {
    config.headers.set("x-admin-key", adminKey);
  }
  return config;
});

// 응답 인터셉터: 401 발생 시 키를 비우고 로그인으로 리다이렉트
adminClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error?.response?.status === 401 && typeof window !== "undefined") {
      sessionStorage.removeItem("adminKey");
      if (window.location.pathname !== "/admin/login") {
        window.location.href = "/admin/login";
      }
    }
    return Promise.reject(error);
  },
);

// ==================== 대시보드 ====================
export const getDashboard = async () => {
  const response = await adminClient.get("/dashboard");
  return response.data;
};

// ==================== 사용자 관리 ====================
export const getUsers = async (
  page: number = 1,
  limit: number = 20,
  search?: string,
) => {
  const response = await adminClient.get("/users", {
    params: { page, limit, search },
  });
  return response.data;
};

export const updateUser = async (userId: string, updateData: any) => {
  const response = await adminClient.put(`/users/${userId}`, updateData);
  return response.data;
};

export const deleteUser = async (userId: string) => {
  const response = await adminClient.delete(`/users/${userId}`);
  return response.data;
};

export const getUserStatus = async (userId: string) => {
  const response = await adminClient.get(`/users/${userId}/status`);
  return response.data;
};

export const getUserHistory = async (
  userId: string,
  page: number = 1,
  limit: number = 20,
) => {
  const response = await adminClient.get(`/users/${userId}/history`, {
    params: { page, limit },
  });
  return response.data;
};

// ==================== 음식 룰베이스 관리 ====================
export const getFoodRules = async (search?: string) => {
  const response = await adminClient.get("/food-rules", {
    params: { search },
  });
  return response.data;
};

export const createFoodRule = async (ruleData: any) => {
  const response = await adminClient.post("/food-rules", ruleData);
  return response.data;
};

export const updateFoodRule = async (ruleId: string, ruleData: any) => {
  const response = await adminClient.put(`/food-rules/${ruleId}`, ruleData);
  return response.data;
};

export const deleteFoodRule = async (ruleId: string) => {
  const response = await adminClient.delete(`/food-rules/${ruleId}`);
  return response.data;
};

// ==================== 캐시 관리 ====================
export const getFoodCache = async (search?: string) => {
  const response = await adminClient.get("/food-cache", {
    params: { search },
  });
  return response.data;
};

export const deleteFoodCache = async (cacheId: string) => {
  const response = await adminClient.delete(`/food-cache/${cacheId}`);
  return response.data;
};

export const clearAllFoodCache = async () => {
  const response = await adminClient.delete("/food-cache");
  return response.data;
};

export const getAnalysisCache = async (search?: string) => {
  const response = await adminClient.get("/analysis-cache", {
    params: { search },
  });
  return response.data;
};

export const deleteAnalysisCache = async (id: string) => {
  const response = await adminClient.delete(`/analysis-cache/${id}`);
  return response.data;
};

export const updateAnalysisCache = async (id: string, updateData: any) => {
  const response = await adminClient.put(`/analysis-cache/${id}`, updateData);
  return response.data;
};

export const bulkDeleteAnalysisCache = async (ids: string[]) => {
  const response = await adminClient.post("/analysis-cache/bulk-delete", {
    ids,
  });
  return response.data;
};

export const clearExpiredAnalysisCache = async () => {
  const response = await adminClient.delete("/analysis-cache/expired");
  return response.data;
};

export const clearAllAnalysisCache = async () => {
  const response = await adminClient.delete("/analysis-cache-all");
  return response.data;
};

export const getMedicineCache = async () => {
  const response = await adminClient.get("/medicine-cache");
  return response.data;
};

export const deleteMedicineCache = async (cacheId: string) => {
  const response = await adminClient.delete(`/medicine-cache/${cacheId}`);
  return response.data;
};

export const getMedicineAnalysisCache = async () => {
  const response = await adminClient.get("/medicine-analysis-cache");
  return response.data;
};

// ==================== 분석 기록 관리 ====================
export const getFoodAnalysis = async (
  page: number = 1,
  limit: number = 20,
  search?: string,
) => {
  const response = await adminClient.get("/food-analysis", {
    params: { page, limit, search },
  });
  return response.data;
};

export const deleteFoodAnalysis = async (analysisId: string) => {
  const response = await adminClient.delete(`/food-analysis/${analysisId}`);
  return response.data;
};

export const getAnalysisCacheDetail = async (cacheKey: string) => {
  const response = await adminClient.get(`/analysis-cache/detail/${cacheKey}`);
  return response.data;
};

export const clearAllMedicineCache = async () => {
  const response = await adminClient.delete("/medicine-cache-all");
  return response.data;
};

export const clearAllMedicineAnalysisCache = async () => {
  const response = await adminClient.delete("/medicine-analysis-cache-all");
  return response.data;
};

export const clearAllFoodAnalysis = async () => {
  const response = await adminClient.delete("/food-analysis-all");
  return response.data;
};

// ==================== 캐시 이벤트 통계 (GAP-1) ====================
export const getCacheEventStats = async (days = 7) =>
  (await adminClient.get("/cache-stats", { params: { days } })).data;

// ==================== 운영지표 (Phase 4) ====================
// AI 토큰/비용 집계 — 일/모델/기능별 그룹 + 기간 합계
export const getAiUsage = async (params: {
  from?: string;
  to?: string;
  groupBy?: "day" | "model" | "feature";
}) => {
  const response = await adminClient.get("/metrics/ai-usage", { params });
  return response.data;
};

// 광고 노출량 — 일자별 카운트(+ad_type 분리)
export const getAdImpressions = async (params: {
  from?: string;
  to?: string;
}) => {
  const response = await adminClient.get("/metrics/ad-impressions", { params });
  return response.data;
};

export default adminClient;
