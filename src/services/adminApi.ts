/// <reference types="vite/client" />
/**
 * Admin API 서비스
 * 관리자 페이지 전용 API 함수 모음
 */
import axios from "axios";

// 환경에 따라 API URL 동적 선택
// - 로컬 개발 (localhost, 127.0.0.1, 192.168.0.4): 로컬 백엔드 사용
// - 프로덕션: Koyeb 운영 백엔드 사용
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

  // 그 외 모든 환경은 Koyeb 운영 백엔드 사용
  return "https://crooked-rhianon-wemeet-7ada3c05.koyeb.app/api";
};

export const API_BASE_URL = getApiBaseUrl();

const adminClient = axios.create({
  baseURL: `${API_BASE_URL}/admin`,
  headers: {
    "Content-Type": "application/json",
  },
});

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

// ==================== 게시글 관리 ====================
export const getPosts = async (
  page: number = 1,
  limit: number = 20,
  search?: string,
) => {
  const response = await adminClient.get("/posts", {
    params: { page, limit, search },
  });
  return response.data;
};

export const updatePostVisibility = async (
  postId: string,
  isPublic: boolean,
) => {
  const response = await adminClient.put(`/posts/${postId}/visibility`, {
    isPublic,
  });
  return response.data;
};

export const deletePost = async (postId: string) => {
  const response = await adminClient.delete(`/posts/${postId}`);
  return response.data;
};

// ==================== 댓글 관리 ====================
export const getComments = async (
  page: number = 1,
  limit: number = 30,
  postId?: string,
) => {
  const response = await adminClient.get("/comments", {
    params: { page, limit, postId },
  });
  return response.data;
};

export const deleteComment = async (commentId: string) => {
  const response = await adminClient.delete(`/comments/${commentId}`);
  return response.data;
};

// ==================== 신고 관리 ====================
export const getReports = async (status?: string) => {
  const response = await adminClient.get("/reports", {
    params: { status },
  });
  return response.data;
};

export const updateReportStatus = async (reportId: string, status: string) => {
  const response = await adminClient.put(`/reports/${reportId}/status`, {
    status,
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

// ==================== 추천 관리 ====================
export const getRecommendations = async (
  page: number = 1,
  limit: number = 20,
  search?: string,
) => {
  const response = await adminClient.get("/recommendations", {
    params: { page, limit, search },
  });
  return response.data;
};

export const deleteRecommendation = async (id: string) => {
  const response = await adminClient.delete(`/recommendations/${id}`);
  return response.data;
};

export const getRecommendationCache = async (search?: string) => {
  const response = await adminClient.get("/recommendation-cache", {
    params: { search },
  });
  return response.data;
};

export const deleteRecommendationCache = async (id: string) => {
  const response = await adminClient.delete(`/recommendation-cache/${id}`);
  return response.data;
};

export const clearExpiredRecommendationCache = async () => {
  const response = await adminClient.delete("/recommendation-cache/expired");
  return response.data;
};

export const getBalanceGames = async () => {
  const response = await adminClient.get("/balance-games");
  return response.data;
};

export const createBalanceGame = async (gameData: any) => {
  const response = await adminClient.post("/balance-games", gameData);
  return response.data;
};

export const updateBalanceGame = async (gameId: string, gameData: any) => {
  const response = await adminClient.put(`/balance-games/${gameId}`, gameData);
  return response.data;
};

export const deleteBalanceGame = async (gameId: string) => {
  const response = await adminClient.delete(`/balance-games/${gameId}`);
  return response.data;
};

// ==================== 게시글/댓글 수정 ====================
export const updatePost = async (
  postId: string,
  updateData: { comment?: string; food_name?: string },
) => {
  const response = await adminClient.put(`/posts/${postId}`, updateData);
  return response.data;
};

export const updateComment = async (commentId: string, content: string) => {
  const response = await adminClient.put(`/comments/${commentId}`, { content });
  return response.data;
};

export const getCommentsByPostId = async (postId: string) => {
  const response = await adminClient.get(`/posts/${postId}/comments`);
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

export default adminClient;
