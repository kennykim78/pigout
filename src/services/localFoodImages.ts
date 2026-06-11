/**
 * 기기 로컬 음식 사진 저장소 (device-local user food images)
 *
 * - 사용자가 촬영/선택한 음식 사진을 분석 ID(analysisId) 기준으로 기기에 저장합니다.
 * - @capacitor/filesystem 사용: 네이티브 안드로이드(Capacitor)와 웹(IndexedDB 백엔드) 모두 동작합니다.
 * - 모든 파일 시스템 호출은 try/catch 로 감싸며, 실패 시 throw 하지 않고 null/no-op 으로 안전하게 degrade 합니다.
 *   (예: 웹 시크릿 모드에서 IndexedDB 사용 불가)
 *
 * 키는 페이지들이 이미 들고 다니는 analysisId 값을 사용합니다 (raw id 가 아님).
 */

import { Filesystem, Directory } from "@capacitor/filesystem";

const FOOD_IMAGES_DIR = "food-images";

/**
 * analysisId -> 파일 경로 매핑
 */
function pathFor(analysisId: string): string {
  return `${FOOD_IMAGES_DIR}/${analysisId}.jpg`;
}

/**
 * data: URL 또는 base64 문자열에서 순수 base64 페이로드만 추출
 */
function stripDataPrefix(value: string): string {
  const commaIndex = value.indexOf(",");
  // "data:image/jpeg;base64,...." 형태면 콤마 뒤만 사용, 아니면 원본 그대로
  return value.startsWith("data:") && commaIndex !== -1
    ? value.slice(commaIndex + 1)
    : value;
}

/**
 * Blob -> base64(data prefix 제외) 변환
 */
function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(stripDataPrefix(String(reader.result || "")));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/**
 * food-images 디렉토리 존재 보장 (이미 있으면 무시)
 */
async function ensureDir(): Promise<void> {
  try {
    await Filesystem.mkdir({
      path: FOOD_IMAGES_DIR,
      directory: Directory.Data,
      recursive: true,
    });
  } catch {
    // 이미 존재하면 에러가 날 수 있음 — 무시
  }
}

/**
 * 사용자 음식 사진을 analysisId 기준으로 기기에 저장.
 * image 는 Blob 또는 base64/data-URL 문자열을 허용 (앱은 base64 로 캡처함).
 * 실패 시 throw 하지 않음.
 */
export async function saveLocalFoodImage(
  analysisId: string,
  image: Blob | string
): Promise<void> {
  if (!analysisId || !image) return;

  try {
    const base64Data =
      typeof image === "string" ? stripDataPrefix(image) : await blobToBase64(image);

    if (!base64Data) return;

    await ensureDir();

    await Filesystem.writeFile({
      path: pathFor(analysisId),
      data: base64Data,
      directory: Directory.Data,
    });
  } catch (e) {
    console.warn("[localFoodImages] save 실패:", analysisId, e);
  }
}

/**
 * 저장된 음식 사진을 <img src> 로 바로 쓸 수 있는 data: URL 로 반환.
 * 없거나 실패하면 null 반환.
 */
export async function getLocalFoodImage(analysisId: string): Promise<string | null> {
  if (!analysisId) return null;

  try {
    const result = await Filesystem.readFile({
      path: pathFor(analysisId),
      directory: Directory.Data,
    });

    // 웹/네이티브 모두 base64 문자열을 반환 (data 는 string)
    const data = result.data;
    if (typeof data !== "string" || !data) return null;

    return `data:image/jpeg;base64,${data}`;
  } catch {
    // 파일 없음 / 접근 불가 — 조용히 null
    return null;
  }
}

/**
 * 저장된 음식 사진 삭제 (best-effort 정리).
 * 실패 시 throw 하지 않음.
 */
export async function deleteLocalFoodImage(analysisId: string): Promise<void> {
  if (!analysisId) return;

  try {
    await Filesystem.deleteFile({
      path: pathFor(analysisId),
      directory: Directory.Data,
    });
  } catch {
    // 이미 없거나 접근 불가 — 무시
  }
}

export default {
  saveLocalFoodImage,
  getLocalFoodImage,
  deleteLocalFoodImage,
};
