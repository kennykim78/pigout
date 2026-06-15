import { Injectable } from "@nestjs/common";
import { normalizeFoodName } from "./food-rules";

type ValidationCategory = "food" | "medicine" | "health_food" | "invalid";

interface ValidationResult {
  valid: boolean;
  category: ValidationCategory;
  reason?: string;
}

interface CacheEntry {
  value: ValidationResult;
  expiresAt: number;
}

/**
 * 사전 검증 게이트 서비스 (flash-lite 전용)
 *
 * 신규 AI 분석 직전(캐시 미스 후)에 호출되어, 입력어가 실존하는
 * 음식/음료/식재료/약품/건강기능식품인지 관대하게(lenient) 판정한다.
 * 명백한 비음식만 invalid로 거부한다.
 *
 * 설계 원칙:
 * - fail-open: 게이트 호출 실패/타임아웃/키 부재 시 valid(food)로 통과시켜
 *   본 분석을 막지 않는다.
 * - in-memory 캐시: positive 24h, negative(invalid) 6h(오탐 고착 방지).
 * - 캐시 키 정규화는 호출부 normalizedFoodName과 동일하게(normalizeFoodName).
 */
@Injectable()
export class FoodValidationService {
  private geminiClient: any = null;

  private cache = new Map<string, CacheEntry>();

  // positive(유효) 결과 TTL: 24시간
  private readonly POSITIVE_TTL_MS = 24 * 60 * 60 * 1000;
  // negative(invalid) 결과 TTL: 6시간 (오탐 고착 방지)
  private readonly NEGATIVE_TTL_MS = 6 * 60 * 60 * 1000;

  private async getGeminiClient() {
    if (!this.geminiClient) {
      const { GeminiClient } = await import("../ai/utils/gemini.client");
      const geminiApiKey = process.env.GEMINI_API_KEY;
      if (!geminiApiKey) {
        return null;
      }
      this.geminiClient = new GeminiClient(geminiApiKey);
    }
    return this.geminiClient;
  }

  async validateFoodTerm(term: string): Promise<ValidationResult> {
    // 호출부 normalizedFoodName과 동일 정규화로 캐시 적중 보장
    const key = normalizeFoodName(term);

    // 캐시 조회 (만료 검사 후 삭제)
    const cached = this.cache.get(key);
    if (cached) {
      if (cached.expiresAt > Date.now()) {
        return cached.value;
      }
      this.cache.delete(key);
    }

    // GeminiClient 지연 로딩. 키 없으면 fail-open(valid).
    const geminiClient = await this.getGeminiClient();
    if (!geminiClient) {
      return { valid: true, category: "food", reason: "gate_skipped" };
    }

    // fail-open: 게이트 호출 에러/타임아웃 시 valid 통과 + console.warn만.
    // fail-open 결과는 캐시에 저장하지 않음(다음에 재시도).
    let result: ValidationResult;
    try {
      result = await geminiClient.classifyTerm(term);
    } catch (error) {
      console.warn(
        "[FoodValidation] 게이트 호출 실패, fail-open으로 통과:",
        (error as Error)?.message,
      );
      return { valid: true, category: "food", reason: "gate_skipped" };
    }

    // 정상 결과만 캐시에 저장 (positive 24h / negative 6h)
    const ttl = result.valid ? this.POSITIVE_TTL_MS : this.NEGATIVE_TTL_MS;
    this.cache.set(key, { value: result, expiresAt: Date.now() + ttl });

    return result;
  }
}
