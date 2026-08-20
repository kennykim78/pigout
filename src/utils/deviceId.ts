/**
 * 기기 고유 ID 관리 유틸리티
 * 
 * - 브라우저/기기별로 고유한 ID를 생성하여 localStorage에 저장
 * - 이후 이메일/휴대폰 인증을 통해 실제 사용자 계정으로 연결 가능
 */

const DEVICE_ID_KEY = 'checkyak_device_id';
const ONBOARDING_COMPLETE_KEY = 'checkyak_onboarding_complete';

// 브랜드 통일(pigout→checkyak) 이전에 쓰던 키. 기기 ID는 서버의 분석 이력·복용약을
// 묶는 식별자이므로, 키 이름만 바꾸면 기존 사용자의 데이터가 통째로 끊긴다.
// 최초 접근 시 옛 키의 '값'을 그대로 새 키로 옮겨 동일한 UUID를 유지한다.
const LEGACY_DEVICE_ID_KEY = 'pigout_device_id';
const LEGACY_ONBOARDING_COMPLETE_KEY = 'pigout_onboarding_complete';

/**
 * 구 키 → 신 키 1회 이관. 값은 보존하고 키 이름만 옮긴다.
 * 이미 신 키가 있으면 아무것도 하지 않는다(재실행 안전).
 */
function migrateLegacyKeys(): void {
  try {
    if (!localStorage.getItem(DEVICE_ID_KEY)) {
      const legacyId = localStorage.getItem(LEGACY_DEVICE_ID_KEY);
      if (legacyId) {
        localStorage.setItem(DEVICE_ID_KEY, legacyId);
        localStorage.removeItem(LEGACY_DEVICE_ID_KEY);
      }
    }
    if (!localStorage.getItem(ONBOARDING_COMPLETE_KEY)) {
      const legacyOnboarding = localStorage.getItem(
        LEGACY_ONBOARDING_COMPLETE_KEY,
      );
      if (legacyOnboarding) {
        localStorage.setItem(ONBOARDING_COMPLETE_KEY, legacyOnboarding);
        localStorage.removeItem(LEGACY_ONBOARDING_COMPLETE_KEY);
      }
    }
  } catch (e) {
    // localStorage 접근 불가(사생활 모드 등)는 치명적이지 않다 — 신규 ID로 진행.
    console.warn('[DeviceId] legacy key migration skipped:', e);
  }
}

/**
 * UUID v4 생성
 */
function generateUUID(): string {
  // crypto.randomUUID 사용 가능하면 사용
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  
  // 폴백: 직접 생성
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * 기기 ID 가져오기 (없으면 생성)
 */
export function getDeviceId(): string {
  migrateLegacyKeys();
  let deviceId = localStorage.getItem(DEVICE_ID_KEY);
  
  if (!deviceId) {
    deviceId = generateUUID();
    localStorage.setItem(DEVICE_ID_KEY, deviceId);
  }
  
  return deviceId;
}

/**
 * 기기 ID 초기화 (디버깅/테스트용)
 */
export function resetDeviceId(): string {
  const newId = generateUUID();
  localStorage.setItem(DEVICE_ID_KEY, newId);
  return newId;
}

/**
 * 기기 ID 존재 여부 확인
 */
export function hasDeviceId(): boolean {
  migrateLegacyKeys();
  return !!localStorage.getItem(DEVICE_ID_KEY);
}

/**
 * 온보딩 완료 여부 확인
 */
export function isOnboardingComplete(): boolean {
  migrateLegacyKeys();
  return localStorage.getItem(ONBOARDING_COMPLETE_KEY) === 'true';
}

/**
 * 온보딩 완료 설정
 */
export function setOnboardingComplete(): void {
  localStorage.setItem(ONBOARDING_COMPLETE_KEY, 'true');
  console.log('[Onboarding] 온보딩 완료 설정');
}

/**
 * 온보딩 초기화 (테스트용)
 */
export function resetOnboarding(): void {
  localStorage.removeItem(ONBOARDING_COMPLETE_KEY);
  localStorage.removeItem('selectedDiseases');
  console.log('[Onboarding] 온보딩 초기화');
}

/**
 * 선택된 질병 가져오기
 */
export function getSelectedDiseases(): string[] {
  const saved = localStorage.getItem('selectedDiseases');
  return saved ? JSON.parse(saved) : [];
}

/**
 * 선택된 질병 저장하기
 */
export function saveSelectedDiseases(diseases: string[]): void {
  localStorage.setItem('selectedDiseases', JSON.stringify(diseases));
}

/**
 * 사용자 프로필 (나이/성별) 가져오기
 */
export function getUserProfile(): { birthYear: number; gender: string; age: number } | null {
  const saved = localStorage.getItem('userProfile');
  return saved ? JSON.parse(saved) : null;
}

/**
 * 사용자 프로필 (나이/성별) 저장하기
 */
export function saveUserProfile(profile: { birthYear: number; gender: string; age: number }): void {
  localStorage.setItem('userProfile', JSON.stringify(profile));
}


/**
 * 이 기기에 저장된 모든 앱 데이터 제거 (인앱 데이터 삭제용).
 *
 * 서버 삭제(DELETE /users/me)와 짝을 이룬다. 서버만 지우고 로컬을 남기면
 * 기기 ID 가 살아남아 다음 호출에서 같은 사용자가 다시 만들어지므로,
 * "전부 삭제했다"는 약속이 깨진다.
 *
 * 앱이 쓰는 키만 지운다(localStorage.clear() 금지 — 같은 오리진의 다른 값까지 날아간다).
 */
export function clearAllLocalData(): void {
  const KEYS = [
    DEVICE_ID_KEY,
    ONBOARDING_COMPLETE_KEY,
    LEGACY_DEVICE_ID_KEY,
    LEGACY_ONBOARDING_COMPLETE_KEY,
    'selectedDiseases',
    'userProfile',
    // zustand persist 저장소
    'checkyak-analysis-storage-v3',
    'checkyak_ad_counters',
    // 과거 인증 잔재
    'auth_token',
    'auth_provider',
    'user_data',
  ];

  for (const key of KEYS) {
    try {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    } catch {
      /* 접근 불가 스토리지는 무시 */
    }
  }
}

export default {
  getDeviceId,
  resetDeviceId,
  hasDeviceId,
  isOnboardingComplete,
  setOnboardingComplete,
  resetOnboarding,
  getSelectedDiseases,
  saveSelectedDiseases,
  getUserProfile,
  saveUserProfile,
  clearAllLocalData,
};
