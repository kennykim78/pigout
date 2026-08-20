/**
 * 대표 이미지 출처 판별.
 *
 * 음식 대표 이미지는 위키백과 썸네일 또는 YouTube 썸네일에서 온다
 * (`backend/src/food/food.service.ts` → getRepresentativeImage).
 * 위키백과/위키미디어 이미지는 대부분 CC BY-SA 계열이라 **저작자·출처 표시가 필요**하고,
 * 출처 없이 쓰면 Google Play 지식재산권 정책에도 걸린다.
 *
 * 백엔드가 소스 종류를 응답에 실어주지 않으므로 URL 호스트로 판별한다.
 * 사용자가 직접 찍은 사진(data:/blob:/기기 로컬)이나 자체 룰베이스 이미지는 null.
 *
 * @param {string | null | undefined} url
 * @returns {string | null} 표시할 출처 문구, 표기 불필요하면 null
 */
export function getImageAttribution(url) {
  if (typeof url !== "string" || !url) return null;
  // 사용자 사진/로컬 파일은 출처 표기 대상이 아니다.
  if (url.startsWith("data:") || url.startsWith("blob:") || url.startsWith("file:")) {
    return null;
  }

  let host;
  try {
    host = new URL(url, "https://localhost").hostname.toLowerCase();
  } catch {
    return null;
  }

  if (host.endsWith("wikimedia.org") || host.endsWith("wikipedia.org")) {
    return "이미지 출처: 위키백과 (CC BY-SA)";
  }
  if (host.endsWith("youtube.com") || host.endsWith("ytimg.com")) {
    return "이미지 출처: YouTube";
  }
  return null;
}
