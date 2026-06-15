/**
 * Gemini 모델별 단가 맵 (USD / 1M tokens).
 *
 * ⚠️ APPROXIMATE — UPDATE WITH OFFICIAL PRICES.
 *   여기 값은 대략치이며, 실제 청구액과 다를 수 있습니다.
 *   공식 가격(https://ai.google.dev/pricing)이 바뀌면 반드시 갱신하세요.
 *   비용 추정은 운영 대시보드 분석용(analytics-grade)이며 정산용이 아닙니다.
 */
export const GEMINI_PRICING: Record<
  string,
  { inputPer1M: number; outputPer1M: number }
> = {
  // USD per 1M tokens (approximate)
  "gemini-2.5-flash": { inputPer1M: 0.3, outputPer1M: 2.5 },
  "gemini-2.5-flash-lite": { inputPer1M: 0.1, outputPer1M: 0.4 },
};

/**
 * 알 수 없는 모델의 폴백 단가 (flash-lite 기준).
 */
const FALLBACK_PRICING = GEMINI_PRICING["gemini-2.5-flash-lite"];

/**
 * 토큰 사용량으로 추정 비용(USD) 계산.
 * = inputPer1M * promptTokens / 1e6 + outputPer1M * candidatesTokens / 1e6
 */
export function estimateCostUsd(
  model: string,
  promptTokens: number,
  candidatesTokens: number,
): number {
  const pricing = GEMINI_PRICING[model] || FALLBACK_PRICING;
  const prompt = Number.isFinite(promptTokens) ? promptTokens : 0;
  const candidates = Number.isFinite(candidatesTokens) ? candidatesTokens : 0;
  return (
    (pricing.inputPer1M * prompt) / 1e6 +
    (pricing.outputPer1M * candidates) / 1e6
  );
}
