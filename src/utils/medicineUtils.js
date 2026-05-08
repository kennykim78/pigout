/**
 * 건강기능식품 관련 유틸리티
 * 
 * - 건강기능식품 키워드 판별
 * - 약품/건강식품 분류 해석
 */

export const HEALTH_FOOD_KEYWORDS = [
  "비타민",
  "영양제",
  "유산균",
  "오메가",
  "프로바이오틱스",
  "루테인",
  "밀크씨슬",
  "칼슘",
  "마그네슘",
  "아연",
  "홍삼",
];

/**
 * 주어진 텍스트에 건강기능식품 키워드가 포함되어 있는지 확인
 */
export const looksLikeHealthFood = (value) => {
  const text = String(value || "");
  return HEALTH_FOOD_KEYWORDS.some((keyword) => text.includes(keyword));
};

/**
 * 약품 데이터와 itemName을 기반으로 건강기능식품 여부를 종합 판단
 */
export const resolveIsHealthFood = (med, itemName) =>
  med?.isHealthFood === true ||
  med?._isHealthFunctionalFood === true ||
  med?.apiMatch?._isHealthFunctionalFood === true ||
  looksLikeHealthFood(itemName);
