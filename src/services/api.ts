import axios from "axios";
import { getDeviceId, getUserProfile } from "../utils/deviceId";

// 환경에 따라 API URL 동적 선택
// - 로컬 개발 (localhost, 127.0.0.1, 192.168.0.4): 로컬 백엔드 사용
// - 프로덕션 (Vercel 등): Koyeb 운영 백엔드 사용
const getApiBaseUrl = () => {
  // 환경변수가 설정되어 있으면 우선 사용
  if (import.meta.env.VITE_API_URL) {
    return import.meta.env.VITE_API_URL;
  }

  // 브라우저 환경에서 호스트 기반 판별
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

  // 그 외 모든 환경 (Vercel 프로덕션 등)은 Koyeb 운영 백엔드 사용
  return "https://crooked-rhianon-wemeet-7ada3c05.koyeb.app/api";
};

export const API_BASE_URL = getApiBaseUrl();

// ============================================
// SSE 스트림 무이벤트(stall) 타임아웃 헬퍼
// ============================================
// 스트림이 일정 시간 동안 어떤 SSE 이벤트도 보내지 않으면(stall) 연결을 중단한다.
// fetch + ReadableStream 기반 스트림(analyzeFoodByTextStream / analyzeAllMedicinesStream)에서
// AbortController와 함께 사용. 통(전체) 타임아웃이 아니라 "마지막 이벤트 이후 경과 시간" 타임아웃이므로
// 분석이 오래 걸려도 이벤트가 꾸준히 오면 중단되지 않는다.
const STREAM_STALL_TIMEOUT_MS = 45000; // 45초 무이벤트 시 stall 처리

interface StreamStallTimer {
  /** 타이머 시작/연장 (이벤트 수신 시마다 호출) */
  bump: () => void;
  /** 타이머 정리 (정상 complete/result 또는 에러 종료 시 반드시 호출) */
  clear: () => void;
}

const createStreamStallTimer = (
  onStall: () => void,
  label: string,
): StreamStallTimer => {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let stalled = false;

  const clear = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const bump = () => {
    if (stalled) return; // 이미 stall 처리됨 - 재시작 방지
    clear();
    timer = setTimeout(() => {
      stalled = true;
      timer = null;
      console.warn(
        `[${label}] ${STREAM_STALL_TIMEOUT_MS}ms 동안 이벤트 없음 - stall 중단`,
      );
      onStall();
    }, STREAM_STALL_TIMEOUT_MS);
  };

  return { bump, clear };
};

const STREAM_STALL_MESSAGE =
  "응답이 지연되어 중단되었습니다. 다시 시도해주세요.";

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000, // 일반 REST 호출 무한 대기 방지 (30초). SSE 스트림은 이 인스턴스를 쓰지 않음.
  headers: {
    "Content-Type": "application/json",
  },
});

// 모든 요청에 Device ID 헤더 추가
apiClient.interceptors.request.use((config) => {
  const deviceId = getDeviceId();
  config.headers["X-Device-Id"] = deviceId;
  console.log(
    "[API Request]",
    config.method?.toUpperCase(),
    config.baseURL + config.url,
    "| Device ID:",
    deviceId,
  );
  return config;
});

// ============================================
// 사용자/기기 관리 API
// ============================================

// 소셜 로그인 (카카오, 네이버, 구글)
export const loginSocial = async (provider: string, token: string) => {
  const deviceId = getDeviceId();
  const response = await apiClient.post("/auth/login/social", {
    provider,
    token,
    deviceId,
  });
  console.log("[API] Social Login Response:", response.data);
  return response.data;
};

// 기기 등록 또는 조회 (첫 접속 시 자동 호출)
export const registerDevice = async () => {
  const deviceId = getDeviceId();
  const response = await apiClient.post("/users/register-device", { deviceId });
  return response.data;
};

// 현재 기기의 사용자 정보 조회
export const getCurrentUser = async () => {
  const response = await apiClient.get("/users/me");
  return response.data;
};

// 사용자 프로필 업데이트 (닉네임, 질병, 나이, 성별)
export const updateUserProfile = async (profile: {
  nickname?: string;
  diseases?: string[];
  age?: number;
  gender?: string;
}) => {
  const response = await apiClient.patch("/users/me", profile);
  return response.data;
};

// 분석 히스토리 조회
export const getAnalysisHistory = async (
  limit: number = 20,
  offset: number = 0,
) => {
  const response = await apiClient.get("/users/history", {
    params: { limit, offset },
  });
  return response.data;
};

// 사용자 약물 기록 조회
export const getUserMedicines = async (activeOnly: boolean = true) => {
  const response = await apiClient.get("/users/medicines", {
    params: { activeOnly },
  });
  return response.data;
};

// ============================================
// 음식 분석 API
// ============================================

// 전체 분석 (이미지 포함, 공공데이터 포함) - 자세히 보기용
export const analyzeFoodWithImage = async (
  foodName: string,
  imageFile: File,
) => {
  const savedDiseases = localStorage.getItem("selectedDiseases");
  const diseases = savedDiseases ? JSON.parse(savedDiseases) : [];

  const formData = new FormData();
  formData.append("foodName", foodName);
  formData.append("image", imageFile);
  formData.append("diseases", JSON.stringify(diseases));

  const response = await apiClient.post("/food/analyze", formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });

  console.log("API 응답 (analyzeFoodWithImage):", response.data);
  return response.data;
};

// 전체 분석 (텍스트만, 공공데이터 포함) - 자세히 보기용
export const analyzeFoodByText = async (foodName: string) => {
  const savedDiseases = localStorage.getItem("selectedDiseases");
  const diseases = savedDiseases ? JSON.parse(savedDiseases) : [];

  // 나이/성별 정보 가져오기
  const userProfile = getUserProfile();

  const requestBody: any = { foodName, diseases };
  if (userProfile && userProfile.age && userProfile.gender) {
    requestBody.age = userProfile.age;
    requestBody.gender = userProfile.gender;
  }

  const response = await apiClient.post("/food/text-analyze", requestBody);

  console.log("API 응답 (analyzeFoodByText):", response.data);
  return response.data;
};

// 빠른 AI 분석 (텍스트만, 공공데이터 없음) - Result01용
export const simpleAnalyzeFoodByText = async (foodName: string) => {
  const savedDiseases = localStorage.getItem("selectedDiseases");
  const diseases = savedDiseases ? JSON.parse(savedDiseases) : [];

  // 나이/성별 정보 가져오기
  const userProfile = getUserProfile();

  const requestBody: any = { foodName, diseases };
  if (userProfile && userProfile.age && userProfile.gender) {
    requestBody.age = userProfile.age;
    requestBody.gender = userProfile.gender;
  }

  const response = await apiClient.post(
    "/food/simple-text-analyze",
    requestBody,
  );
  console.log("API 응답 (simpleAnalyzeFoodByText):", response.data);
  return response.data;
};

// 빠른 AI 분석 (이미지 포함, 공공데이터 없음) - Result01용
export const simpleAnalyzeFoodWithImage = async (
  foodName: string,
  imageFile: File,
) => {
  const savedDiseases = localStorage.getItem("selectedDiseases");
  const diseases = savedDiseases ? JSON.parse(savedDiseases) : [];

  const formData = new FormData();
  formData.append("foodName", foodName);
  formData.append("image", imageFile);
  formData.append("diseases", JSON.stringify(diseases));

  const response = await apiClient.post("/food/simple-analyze", formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });

  console.log("API 응답 (simpleAnalyzeFoodWithImage):", response.data);
  return response.data;
};

// 음식 분석 결과 조회
export const getFoodAnalysis = async (id: string) => {
  const response = await apiClient.get(`/food/${id}`);
  return response.data;
};

// ============================================
// 대표 이미지 (representative image) 조회 + 기기 로컬 URL 캐시
// ============================================
// foodName 기준으로 백엔드 대표 이미지 URL을 1회 조회하고, 결과를 localStorage 에 캐싱한다.
// (기기당 음식별 1회만 네트워크 호출 → 캐시 히트 시 네트워크 생략)
// @capacitor/preferences 미설치이므로 프로젝트 관행대로 localStorage 사용 (예: utils/deviceId.ts).
const REP_IMAGE_CACHE_PREFIX = "repImg:";
const REP_IMAGE_CACHE_TTL = 1000 * 60 * 60 * 24 * 30; // 30일

// foodName 키 정규화 (trim + 소문자)
const normalizeFoodKey = (foodName: string): string =>
  (foodName || "").trim().toLowerCase();

const readRepImageCache = (key: string): { url: string | null } | undefined => {
  try {
    const raw = localStorage.getItem(REP_IMAGE_CACHE_PREFIX + key);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw);
    // TTL 만료 시 캐시 무시 (재조회)
    if (
      typeof parsed?.ts === "number" &&
      Date.now() - parsed.ts > REP_IMAGE_CACHE_TTL
    ) {
      return undefined;
    }
    return { url: typeof parsed?.url === "string" ? parsed.url : null };
  } catch {
    return undefined;
  }
};

const writeRepImageCache = (key: string, url: string | null): void => {
  try {
    localStorage.setItem(
      REP_IMAGE_CACHE_PREFIX + key,
      JSON.stringify({ url, ts: Date.now() }),
    );
  } catch {
    // 저장 실패(용량/시크릿 모드 등)는 무시 — 캐시는 best-effort
  }
};

// foodName 의 대표 이미지 URL 조회. 없으면 null.
// 기기 로컬 캐시(localStorage)에 음식별로 한 번만 결과를 저장하여 재호출을 방지한다.
export const getRepresentativeImage = async (
  foodName: string,
): Promise<string | null> => {
  const key = normalizeFoodKey(foodName);
  if (!key) return null;

  // 캐시 히트 시 네트워크 호출 생략 (null 결과도 캐싱되어 반복 호출 방지)
  const cached = readRepImageCache(key);
  if (cached !== undefined) return cached.url;

  try {
    const response = await apiClient.get("/food/representative-image", {
      params: { foodName },
    });
    const url =
      typeof response.data?.imageUrl === "string" ? response.data.imageUrl : null;
    writeRepImageCache(key, url);
    return url;
  } catch (error) {
    console.warn("[API] getRepresentativeImage 실패:", foodName, error);
    return null;
  }
};

// 최근 내 음식 분석 이력 조회
export const getMyFoodHistory = async (limit: number = 10) => {
  try {
    const response = await apiClient.get(`/food/my-history`, {
      params: { limit },
    });
    return response.data;
  } catch (error) {
    console.error("[API] getMyFoodHistory 에러:", error);
    return { success: true, data: [] };
  }
};

// ============================================
// 약 관리 API
// ============================================

// 약품 검색 (일반/전문 의약품)
export const searchMedicine = async (keyword: string, limit?: number) => {
  console.log("[API] searchMedicine 호출:", { keyword, limit });
  try {
    const response = await apiClient.post("/medicine/search", {
      keyword,
      ...(limit && { limit }),
    });
    console.log("[API] searchMedicine 응답:", response);
    console.log("[API] searchMedicine 데이터:", response.data);
    return response.data;
  } catch (error) {
    console.error("[API] searchMedicine 에러:", error);
    throw error;
  }
};

// 건강기능식품 전용 검색
export const searchHealthFood = async (keyword: string, limit?: number) => {
  console.log("[API] searchHealthFood 호출:", { keyword, limit });
  try {
    const response = await apiClient.post("/medicine/search-health-food", {
      keyword,
      ...(limit && { limit }),
    });
    console.log("[API] searchHealthFood 응답:", response);
    console.log("[API] searchHealthFood 데이터:", response.data);
    return response.data;
  } catch (error) {
    console.error("[API] searchHealthFood 에러:", error);
    throw error;
  }
};

// 통합 검색 (의약품 + 건강기능식품)
// AI가 키워드를 자동 분류하여 적절한 검색 전략 적용
export const searchUnified = async (keyword: string, limit?: number) => {
  console.log("[API] searchUnified 호출:", { keyword, limit });
  try {
    const response = await apiClient.post("/medicine/search-unified", {
      keyword,
      ...(limit && { limit }),
    });
    console.log("[API] searchUnified 응답:", response.data);
    return response.data;
  } catch (error) {
    console.error("[API] searchUnified 에러:", error);
    throw error;
  }
};

// 약물 목록 요청 캐시 (짧은 페이지 이동 구간 중복 요청 방지)
let medicineListCache: {
  activeOnly: boolean;
  data: any;
  timestamp: number;
} | null = null;
const MEDICINE_LIST_CACHE_TTL = 30_000;

export const invalidateMedicineCache = () => {
  medicineListCache = null;
};

// 내 약 목록 조회
export const getMyMedicines = async (activeOnly: boolean = true) => {
  if (
    medicineListCache &&
    medicineListCache.activeOnly === activeOnly &&
    Date.now() - medicineListCache.timestamp < MEDICINE_LIST_CACHE_TTL
  ) {
    return medicineListCache.data;
  }

  const response = await apiClient.get("/medicine/my-list", {
    params: { active: activeOnly },
  });

  medicineListCache = {
    activeOnly,
    data: response.data,
    timestamp: Date.now(),
  };

  return response.data;
};

// 약-음식 상호작용 분석
export const analyzeMedicineInteraction = async (
  medicineIds: string[],
  foodName: string,
) => {
  const response = await apiClient.post("/medicine/analyze-interaction", {
    medicineIds,
    foodName,
  });
  return response.data;
};

// 현재 복용약 + 신규 약 간단 호환성 진단 (good/bad)
export const analyzeQuickMedicineCompatibility = async (
  newMedicineNames: string[],
) => {
  const userProfile = getUserProfile();
  const payload: any = { newMedicineNames };

  if (userProfile && userProfile.age && userProfile.gender) {
    payload.age = userProfile.age;
    payload.gender = userProfile.gender;
  }

  const response = await apiClient.post(
    "/medicine/analyze-quick-compatibility",
    payload,
  );
  return response.data;
};

// 약 기록 수정
export const updateMedicine = async (id: string, updates: any) => {
  const response = await apiClient.patch(`/medicine/${id}`, updates);
  invalidateMedicineCache();
  return response.data;
};

// 약 기록 삭제
export const deleteMedicine = async (id: string) => {
  const response = await apiClient.delete(`/medicine/${id}`);
  invalidateMedicineCache();
  return response.data;
};

// 검색한 약 직접 추가
export const addMedicine = async (medicineData: {
  itemName: string;
  entpName: string;
  itemSeq?: string;
  efcyQesitm?: string;
  dosage?: string;
  frequency?: string;
  useMethodQesitm?: string;
  atpnWarnQesitm?: string;
  intrcQesitm?: string;
  seQesitm?: string;
  depositMethodQesitm?: string;
  isHealthFood?: boolean;
  _isAIGenerated?: boolean;
  _source?: string | null;
}) => {
  const response = await apiClient.post("/medicine/add", medicineData);
  invalidateMedicineCache();
  return response.data;
};

// 약 분석 이력 저장
export const saveMedicineAnalysisHistory = async (data: {
  medicineNames: string[];
  verifiedMedicines?: any[];
  existingMedicineNames?: string[];
  newMedicineNames?: string[];
  quickCheck?: { status: string; message: string };
  detailedAnalysis?: any;
  overallScore?: number;
  overallSafety?: string;
  inputImageUrl?: string;
}) => {
  try {
    const response = await apiClient.post(
      "/medicine/save-analysis-history",
      data,
    );
    return response.data;
  } catch (error) {
    console.error("[API] 약 분석 이력 저장 실패:", error);
    throw error;
  }
};

// 약 분석 이력 조회
export const getMedicineAnalysisHistory = async (limit: number = 10) => {
  try {
    const response = await apiClient.get("/medicine/analysis-history", {
      params: { limit },
    });
    return response.data;
  } catch (error) {
    console.error("[API] 약 분석 이력 조회 실패:", error);
    return [];
  }
};

// 복용 시간대별 상호작용 분석 (Helper 함수)
export const analyzeInteractionByTiming = (medicines, interactions) => {
  if (!medicines || !interactions) return {};

  const timeSlots = ["morning", "afternoon", "evening"];
  const timingAnalysis = {};

  timeSlots.forEach((slot) => {
    // 해당 시간대에 복용하는 약품들 필터링
    const medicinesInSlot = medicines.filter((m) => {
      const useMethod = (m.useMethodQesitm || m.dosage || "").toLowerCase();

      const slotKeywordMap = {
        morning: ["아침", "기상", "아침 식사"],
        afternoon: ["점심", "오후", "점심 식사"],
        evening: ["저녁", "취침", "저녁 식사"],
      };

      const keywords = slotKeywordMap[slot] || [];
      return (
        keywords.some((kw) => useMethod.includes(kw)) ||
        useMethod.includes("1일")
      );
    });

    // 해당 시간대 약품들 간의 상호작용 찾기
    const slotInteractions = interactions.filter((interaction) => {
      const med1InSlot = medicinesInSlot.some(
        (m) => m.itemSeq === interaction.medicines?.[0],
      );
      const med2InSlot = medicinesInSlot.some(
        (m) => m.itemSeq === interaction.medicines?.[1],
      );
      return med1InSlot && med2InSlot;
    });

    if (medicinesInSlot.length > 0 || slotInteractions.length > 0) {
      timingAnalysis[slot] = {
        medicines: medicinesInSlot,
        interactions: slotInteractions,
        riskLevel:
          slotInteractions.length > 0
            ? slotInteractions.some((i) => i.riskLevel === "danger")
              ? "danger"
              : "caution"
            : "safe",
      };
    }
  });

  return timingAnalysis;
};

// 🆕 복용 중인 모든 약물 상관관계 종합 분석 (스트리밍)
export const analyzeAllMedicinesStream = (
  callbacks: StreamingCallbacks,
  medicineContext?: {
    medicineNames?: string[];
    existingMedicineNames?: string[];
    newMedicineNames?: string[];
  },
): { abort: () => void } => {
  console.log("[analyzeAllMedicinesStream] 함수 호출됨");

  const deviceId = getDeviceId();
  const abortController = new AbortController();

  // 무이벤트(stall) 타임아웃: 일정 시간 SSE 이벤트가 없으면 abort + onError 통지
  let stallNotified = false;
  const stallTimer = createStreamStallTimer(() => {
    stallNotified = true;
    abortController.abort();
    callbacks.onError?.({ message: STREAM_STALL_MESSAGE });
  }, "Medicine SSE");

  // 나이/성별 정보 가져오기
  const userProfile = getUserProfile();

  const requestBody: any = {};
  if (userProfile && userProfile.age && userProfile.gender) {
    requestBody.age = userProfile.age;
    requestBody.gender = userProfile.gender;
  }
  try {
    const diseases = JSON.parse(
      localStorage.getItem("selectedDiseases") || "[]",
    );
    if (Array.isArray(diseases) && diseases.length > 0) {
      requestBody.diseases = diseases;
    }
  } catch (e) {
    // ignore parse failure
  }
  if (
    medicineContext?.medicineNames &&
    medicineContext.medicineNames.length > 0
  ) {
    requestBody.medicineNames = medicineContext.medicineNames;
  }
  if (
    medicineContext?.existingMedicineNames &&
    medicineContext.existingMedicineNames.length > 0
  ) {
    requestBody.existingMedicineNames = medicineContext.existingMedicineNames;
  }
  if (
    medicineContext?.newMedicineNames &&
    medicineContext.newMedicineNames.length > 0
  ) {
    requestBody.newMedicineNames = medicineContext.newMedicineNames;
  }

  console.log("[Medicine SSE] 스트리밍 분석 요청:", { deviceId, userProfile });
  console.log(
    "[Medicine SSE] fetch 요청 시작:",
    `${API_BASE_URL}/medicine/analyze-all-stream`,
  );

  fetch(`${API_BASE_URL}/medicine/analyze-all-stream`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Device-Id": deviceId,
    },
    body: JSON.stringify(requestBody),
    signal: abortController.signal,
  })
    .then(async (response) => {
      // 응답 헤더 수신 = 스트림 시작. stall 타이머 가동.
      stallTimer.bump();
      console.log(
        "[Medicine SSE] Response status:",
        response.status,
        response.ok,
      );

      if (!response.ok) {
        const errorText = await response.text();
        console.error("[Medicine SSE] HTTP 오류 응답:", errorText);
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      console.log("[Medicine SSE] 연결 성공, 스트림 시작");

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error("ReadableStream not supported");
      }

      const decoder = new TextDecoder();
      let buffer = "";

      let currentEvent = "";
      let currentData = "";

      const processEvent = () => {
        if (currentEvent && currentData) {
          try {
            if (import.meta.env.DEV) {
              console.log(
                `[Medicine SSE] Raw event: "${currentEvent}", data: "${currentData.substring(
                  0,
                  100,
                )}..."`,
              );
            }
            const parsedData = JSON.parse(currentData);
            if (import.meta.env.DEV) {
              console.log(
                `[Medicine SSE] 이벤트 수신: ${currentEvent}`,
                parsedData,
              );
            }

            // 어떤 이벤트든 수신 시 stall 타이머 연장
            stallTimer.bump();

            switch (currentEvent) {
              case "start":
                callbacks.onStart?.(parsedData);
                break;
              case "stage":
                callbacks.onStage?.(parsedData);
                break;
              case "partial":
                callbacks.onPartial?.(parsedData);
                break;
              case "result":
                stallTimer.clear();
                callbacks.onResult?.(parsedData);
                break;
              case "error":
                stallTimer.clear();
                callbacks.onError?.(parsedData);
                break;
              case "complete":
                stallTimer.clear();
                callbacks.onComplete?.();
                break;
            }
          } catch (e) {
            console.warn("[Medicine SSE] 데이터 파싱 실패:", currentData, e);
          }
          currentEvent = "";
          currentData = "";
        }
      };

      while (true) {
        const { done, value } = await reader.read();

        if (done) {
          processEvent();
          stallTimer.clear();
          if (import.meta.env.DEV) console.log("[Medicine SSE] 스트림 종료");
          callbacks.onComplete?.();
          break;
        }

        const chunk = decoder.decode(value, { stream: true });
        if (import.meta.env.DEV)
          console.log("[Medicine SSE] 청크 수신:", chunk.length, "bytes");

        buffer += chunk;
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (import.meta.env.DEV) console.log("[Medicine SSE] 라인:", line);

          if (line.startsWith("event:")) {
            processEvent();
            currentEvent = line.slice(6).trim();
          } else if (line.startsWith("data:")) {
            const dataChunk = line.slice(5).trim();
            currentData = currentData
              ? currentData + "\n" + dataChunk
              : dataChunk;
          } else if (line === "") {
            processEvent();
          }
        }
      }
    })
    .catch((error) => {
      stallTimer.clear();
      // stall에 의한 abort는 이미 onError를 보냈으므로 중복 통지 방지
      if (error.name !== "AbortError" && !stallNotified) {
        console.error("[Medicine SSE] 연결 오류:", error);
        callbacks.onError?.({ message: error.message });
      }
    });

  return {
    abort: () => abortController.abort(),
  };
};

// 📸 약품 이미지 분석 (AI 기반)
// 약 봉지, 처방전, 알약 촬영하여 약품명 인식
export const analyzeMedicineImage = async (
  imageBase64: string,
  mimeType: string = "image/jpeg",
) => {
  console.log("[API] analyzeMedicineImage 호출");
  try {
    const response = await apiClient.post("/medicine/analyze-image", {
      imageBase64,
      mimeType,
    });
    console.log("[API] analyzeMedicineImage 응답:", response.data);
    return response.data;
  } catch (error) {
    console.error("[API] analyzeMedicineImage 에러:", error);
    throw error;
  }
};

// ============================================
// 리워드 API
// ============================================

// 포인트 조회
export const getRewardPoints = async () => {
  const response = await apiClient.get("/reward/points");
  return response.data;
};

// 교환 가능 상품 목록
export const getRewardItems = async () => {
  const response = await apiClient.get("/reward/items");
  return response.data;
};

// 리워드 교환
export const claimReward = async (rewardId: string) => {
  const response = await apiClient.post("/reward/claim", { rewardId });
  return response.data;
};

// 통계 및 상태 API
// ============================================

// 월별 통계 리포트 조회
export const getMonthlyReport = async (year: number, month: number) => {
  const response = await apiClient.get("/stats/monthly", {
    params: { year, month },
  });
  return response.data;
};

// [NEW] 내 상태 (My Status) 조회
export const getMyStatus = async (userProfile?: {
  age?: number;
  gender?: string;
  diseases?: string[];
}) => {
  const params: any = {};
  if (userProfile?.age) params.age = userProfile.age;
  if (userProfile?.gender) params.gender = userProfile.gender;
  if (userProfile?.diseases)
    params.diseases = JSON.stringify(userProfile.diseases);

  const response = await apiClient.get("/stats/my-status", { params });
  return response.data;
};

// [NEW] 활동 로그 기록 (보너스 포인트)
export const logActivity = async (
  activityType: string,
  referenceId?: string,
  referenceName?: string,
  lifeChangeDays?: number,
) => {
  const response = await apiClient.post("/stats/log-activity", {
    activityType,
    referenceId,
    referenceName,
    lifeChangeDays,
  });
  return response.data;
};

// [NEW] 활동 히스토리 조회 (페이지네이션)
export const getActivityHistory = async (
  limit: number = 30,
  offset: number = 0,
) => {
  const response = await apiClient.get("/stats/activity-history", {
    params: { limit, offset },
  });
  return response.data;
};

// [NEW] 내 추천 (Daily Recommendation) 조회
export const getDailyRecommendation = async () => {
  // 백엔드에서 X-Device-Id 헤더로 사용자 식별 (다른 API와 일관성 유지)
  const response = await apiClient.get("/recommendation/daily");
  return response.data;
};

// [NEW] 🔥 음식 랭킹 조회 (최근 7일 인기 음식)
export const getFoodRanking = async (limit: number = 5) => {
  const response = await apiClient.get("/recommendation/ranking", {
    params: { limit },
  });
  return response.data;
};

// [NEW] ⚖️ 주간 밸런스 게임 조회
export const getBalanceGame = async () => {
  const response = await apiClient.get("/recommendation/balance-game");
  return response.data;
};

// [NEW] ⚖️ 밸런스 게임 투표
export const submitBalanceVote = async (gameId: string, option: "A" | "B") => {
  const response = await apiClient.post("/recommendation/balance-game/vote", {
    gameId,
    option,
  });
  return response.data;
};

// ============================================
// AI 종합 분석 API (신규)
// ============================================

// 음식+약+영양제 종합 분석
export const analyzeCombined = async (data: {
  foodName: string;
  medicines?: string[];
  supplements?: string[];
  diseases: string[];
  imageUrl?: string;
}) => {
  const response = await apiClient.post("/ai/analyze-combined", data);
  return response.data;
};

// ============================================
// 🆕 스트리밍 분석 API (SSE)
// ============================================

export interface StreamingCallbacks {
  onStart?: (data: {
    foodName: string;
    message: string;
    stages: string[];
  }) => void;
  onStage?: (data: {
    stage: number;
    name: string;
    status: string;
    message: string;
    data?: any;
  }) => void;
  onPartial?: (data: { type: string; data: any }) => void;
  onResult?: (data: { success: boolean; data: any }) => void;
  onError?: (error: { message: string }) => void;
  onComplete?: () => void;
}

// 스트리밍 분석 (SSE) - Result02용
export const analyzeFoodByTextStream = (
  foodName: string,
  callbacks: StreamingCallbacks,
  analysisId?: string,
): { abort: () => void } => {
  console.log("[analyzeFoodByTextStream] 함수 호출됨");
  console.log("[analyzeFoodByTextStream] foodName:", foodName);

  const savedDiseases = localStorage.getItem("selectedDiseases");
  const diseases = savedDiseases ? JSON.parse(savedDiseases) : [];
  const deviceId = getDeviceId();

  // 🆕 프로필 정보 가져오기
  const userProfile = getUserProfile();
  const age = userProfile?.age;
  const gender = userProfile?.gender;

  console.log("[analyzeFoodByTextStream] diseases:", diseases);
  console.log("[analyzeFoodByTextStream] deviceId:", deviceId);
  console.log("[analyzeFoodByTextStream] 프로필:", { age, gender });

  const abortController = new AbortController();

  // 무이벤트(stall) 타임아웃: 일정 시간 SSE 이벤트가 없으면 abort + onError 통지
  let stallNotified = false;
  const stallTimer = createStreamStallTimer(() => {
    stallNotified = true;
    abortController.abort();
    callbacks.onError?.({ message: STREAM_STALL_MESSAGE });
  }, "SSE");

  console.log("[SSE] 스트리밍 분석 요청:", {
    foodName,
    diseases,
    deviceId,
    age,
    gender,
  });
  console.log(
    "[SSE] fetch 요청 시작:",
    `${API_BASE_URL}/food/text-analyze-stream`,
  );

  // fetch로 SSE 연결
  fetch(`${API_BASE_URL}/food/text-analyze-stream`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Device-Id": deviceId,
    },
    body: JSON.stringify({ foodName, diseases, age, gender, analysisId }),
    signal: abortController.signal,
  })
    .then(async (response) => {
      // 응답 헤더 수신 = 스트림 시작. stall 타이머 가동.
      stallTimer.bump();
      console.log("[SSE] Response status:", response.status, response.ok);

      if (!response.ok) {
        const errorText = await response.text();
        console.error("[SSE] HTTP 오류 응답:", errorText);
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      console.log("[SSE] 연결 성공, 스트림 시작");

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error("ReadableStream not supported");
      }

      const decoder = new TextDecoder();
      let buffer = "";

      // 이벤트 상태를 루프 내에서 유지
      let currentEvent = "";
      let currentData = "";

      const processEvent = () => {
        if (currentEvent && currentData) {
          try {
            console.log(
              `[SSE] Raw event: "${currentEvent}", data: "${currentData.substring(
                0,
                100,
              )}..."`,
            );
            const parsedData = JSON.parse(currentData);
            console.log(`[SSE] 이벤트 수신: ${currentEvent}`, parsedData);

            // 어떤 이벤트든 수신 시 stall 타이머 연장
            stallTimer.bump();

            switch (currentEvent) {
              case "start":
                callbacks.onStart?.(parsedData);
                break;
              case "stage":
                callbacks.onStage?.(parsedData);
                break;
              case "partial":
                callbacks.onPartial?.(parsedData);
                break;
              case "result":
                stallTimer.clear();
                callbacks.onResult?.(parsedData);
                break;
              case "error":
                stallTimer.clear();
                callbacks.onError?.(parsedData);
                break;
              case "complete":
                stallTimer.clear();
                callbacks.onComplete?.();
                break;
            }
          } catch (e) {
            console.warn("[SSE] 데이터 파싱 실패:", currentData, e);
          }
          currentEvent = "";
          currentData = "";
        }
      };

      while (true) {
        const { done, value } = await reader.read();

        if (done) {
          // 남은 이벤트 처리
          processEvent();
          stallTimer.clear();
          console.log("[SSE] 스트림 종료");
          callbacks.onComplete?.();
          break;
        }

        const chunk = decoder.decode(value, { stream: true });
        console.log("[SSE] 청크 수신:", chunk.length, "bytes");

        buffer += chunk;
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          console.log("[SSE] 라인:", line);

          if (line.startsWith("event:")) {
            // 새 이벤트 시작 전 이전 이벤트 처리
            processEvent();
            currentEvent = line.slice(6).trim();
          } else if (line.startsWith("data:")) {
            const dataChunk = line.slice(5).trim();
            currentData = currentData
              ? currentData + "\n" + dataChunk
              : dataChunk;
          } else if (line === "") {
            // 빈 줄은 SSE 메시지 구분자 - 이벤트 처리
            processEvent();
          }
        }
      }
    })
    .catch((error) => {
      stallTimer.clear();
      // stall에 의한 abort는 이미 onError를 보냈으므로 중복 통지 방지
      if (error.name !== "AbortError" && !stallNotified) {
        console.error("[SSE] 연결 오류:", error);
        callbacks.onError?.({ message: error.message });
      }
    });

  return {
    abort: () => abortController.abort(),
  };
};

// ============================================
// 🆕 피그라운지 (Lounge) API
// ============================================

// 피드 목록 조회
export const getFeed = async (
  limit: number = 20,
  offset: number = 0,
  sort: string = "latest",
) => {
  const response = await apiClient.get("/lounge/feed", {
    params: { limit, offset, sort },
  });
  return response.data;
};

// 게시글 작성
export const createPost = async (postData: {
  foodName: string;
  score: number;
  lifeChange: number;
  comment: string;
  imageUrl?: string;
  tags?: string[];
}) => {
  const response = await apiClient.post("/lounge/feed", postData);
  return response.data;
};

// 좋아요 토글
export const toggleLike = async (postId: string) => {
  const response = await apiClient.post(`/lounge/feed/${postId}/like`);
  return response.data;
};

// 북마크 토글
export const toggleLoungeBookmark = async (postId: string) => {
  const response = await apiClient.post(`/lounge/feed/${postId}/bookmark`);
  return response.data;
};

// 신고하기
export const reportPost = async (postId: string, reason: string) => {
  const response = await apiClient.post(`/lounge/feed/${postId}/report`, {
    reason,
  });
  return response.data;
};

// 게시글 수정
export const updatePost = async (
  postId: string,
  data: { comment?: string; tags?: string[]; imageUrl?: string },
) => {
  const response = await apiClient.post(`/lounge/feed/${postId}/update`, data);
  return response.data;
};

// 게시글 삭제
export const deletePost = async (postId: string) => {
  const response = await apiClient.delete(`/lounge/feed/${postId}`);
  return response.data;
};

// 댓글 목록 조회
export const getComments = async (
  postId: string,
  limit: number = 20,
  offset: number = 0,
) => {
  const response = await apiClient.get(`/lounge/feed/${postId}/comments`, {
    params: { limit, offset },
  });
  return response.data;
};

// 댓글 작성
export const createComment = async (postId: string, content: string) => {
  const response = await apiClient.post(`/lounge/feed/${postId}/comments`, {
    content,
  });
  return response.data;
};

// 댓글 삭제
export const deleteComment = async (commentId: string) => {
  const response = await apiClient.delete(`/lounge/comments/${commentId}`);
  return response.data;
};

// 일반 피드 작성 (음식 무관)
export const createGeneralPost = async (postData: {
  comment: string;
  imageUrl?: string;
  tags?: string[];
}) => {
  const response = await apiClient.post("/lounge/feed/general", postData);
  return response.data;
};

// ============================================
// 🔔 알림 API
// ============================================

// 알림 목록 조회
export const getNotifications = async (
  limit: number = 20,
  offset: number = 0,
) => {
  const response = await apiClient.get("/lounge/notifications", {
    params: { limit, offset },
  });
  return response.data;
};

// 읽지 않은 알림 개수
export const getUnreadNotificationCount = async () => {
  const response = await apiClient.get("/lounge/notifications/unread-count");
  return response.data;
};

// 전체 알림 읽음 처리
export const markAllNotificationsAsRead = async () => {
  const response = await apiClient.post("/lounge/notifications/read-all");
  return response.data;
};

// 특정 알림 읽음 처리
export const markNotificationAsRead = async (notificationId: string) => {
  const response = await apiClient.post(
    `/lounge/notifications/${notificationId}/read`,
  );
  return response.data;
};

export default apiClient;
