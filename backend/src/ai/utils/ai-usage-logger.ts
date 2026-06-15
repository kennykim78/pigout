/**
 * AI(Gemini) 토큰 사용량 기록기 — 모듈 레벨 싱글톤.
 *
 * 설계 원칙 (CRITICAL):
 *   - 이 모듈은 모든 분석 서비스가 의존하는 gemini.client.ts에서 호출된다.
 *   - 따라서 recordGeminiUsage는 반드시 FIRE-AND-FORGET이며 절대 throw하지 않는다.
 *   - 모든 오류는 try/catch로 삼키고 console.warn만 남긴다.
 *   - 분석 경로의 latency를 의미있게 늘리지 않는다(INSERT는 detached promise).
 *
 * Supabase 클라이언트 획득:
 *   - GeminiClient는 DI가 아닌 `new`로 생성되므로 SupabaseService를 주입할 수 없다.
 *   - 따라서 이 기록기는 필요 시 처음 1회만 SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY
 *     환경변수로 service-role 클라이언트를 직접 생성해 모듈 레벨에 캐싱한다.
 *   - 외부에서 setUsageSink(client)로 클라이언트를 주입하면 그것을 우선 사용한다.
 */
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { estimateCostUsd } from "./gemini-pricing";

let usageSink: SupabaseClient | null = null;
let lazyClientResolved = false;

/**
 * 외부에서 사용량 기록용 Supabase 클라이언트를 명시적으로 주입한다(선택).
 */
export function setUsageSink(client: SupabaseClient | null): void {
  usageSink = client;
  lazyClientResolved = true;
}

/**
 * service-role Supabase 클라이언트를 lazy 생성/캐싱한다.
 * 환경변수가 없으면 null을 반환하여 기록을 no-op으로 만든다.
 */
function getSink(): SupabaseClient | null {
  if (usageSink) return usageSink;
  if (lazyClientResolved) return usageSink; // 이미 시도했고 실패(또는 미설정)
  lazyClientResolved = true;

  try {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) {
      console.warn(
        "[AIUsageLogger] SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY 미설정 → 사용량 기록 비활성화",
      );
      usageSink = null;
      return null;
    }
    usageSink = createClient(url, key);
    return usageSink;
  } catch (err) {
    console.warn(
      "[AIUsageLogger] Supabase 클라이언트 생성 실패:",
      (err as Error)?.message,
    );
    usageSink = null;
    return null;
  }
}

export interface GeminiUsageRecord {
  model: string;
  feature: string;
  promptTokens?: number;
  candidatesTokens?: number;
  totalTokens?: number;
}

/**
 * Gemini 토큰 사용량 1건을 ai_usage_log에 기록한다.
 *
 * 반드시 FIRE-AND-FORGET / NON-THROWING.
 *   - 호출자는 이 함수를 await하지 않아도 되며(detached promise),
 *   - 내부의 어떤 오류도 분석 경로로 전파되지 않는다.
 */
export function recordGeminiUsage(record: GeminiUsageRecord): void {
  try {
    const sink = getSink();
    if (!sink) return; // no-op

    const promptTokens = Number.isFinite(record.promptTokens as number)
      ? (record.promptTokens as number)
      : 0;
    const candidatesTokens = Number.isFinite(record.candidatesTokens as number)
      ? (record.candidatesTokens as number)
      : 0;
    const totalTokens = Number.isFinite(record.totalTokens as number)
      ? (record.totalTokens as number)
      : promptTokens + candidatesTokens;

    const estCost = estimateCostUsd(
      record.model,
      promptTokens,
      candidatesTokens,
    );

    // detached promise — 호출자의 hot path를 막지 않는다.
    // Supabase 빌더의 .then은 PromiseLike이므로 Promise.resolve로 감싸 .catch를 보장한다.
    Promise.resolve(
      sink.from("ai_usage_log").insert([
        {
          model: record.model || "unknown",
          feature: record.feature || "unknown",
          prompt_tokens: promptTokens,
          candidates_tokens: candidatesTokens,
          total_tokens: totalTokens,
          est_cost_usd: estCost,
        },
      ]),
    )
      .then(({ error }) => {
        if (error) {
          console.warn("[AIUsageLogger] insert 실패:", error.message);
        }
      })
      .catch((err: any) => {
        console.warn("[AIUsageLogger] insert 예외:", (err as Error)?.message);
      });
  } catch (err) {
    // 어떤 경우에도 분석 경로로 throw하지 않는다.
    console.warn(
      "[AIUsageLogger] recordGeminiUsage 예외(무시):",
      (err as Error)?.message,
    );
  }
}
