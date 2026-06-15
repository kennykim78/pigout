-- ================================================================
-- ai_usage_log: Gemini(AI) 토큰 사용량 및 추정 비용 로그
--
-- 배경:
--   운영 대시보드(Phase 4)에서 AI 토큰 사용량/추정 비용을 추적하기 위해,
--   분석 호출마다 모델/기능/토큰수/추정비용을 적재한다.
--   기록은 백엔드(service_role)에서만 수행하며, fire-and-forget INSERT다.
--
-- 목표:
--   1) ai_usage_log 테이블 생성
--   2) created_at / model / feature 인덱스
--   3) RLS 활성화
--   4) service_role(백엔드)만 읽기/쓰기 가능
--   5) anon/authenticated 직접 접근 차단
-- ================================================================

CREATE TABLE IF NOT EXISTS ai_usage_log (
  id bigserial PRIMARY KEY,
  created_at timestamptz DEFAULT now(),
  model text,
  feature text,
  prompt_tokens int,
  candidates_tokens int,
  total_tokens int,
  est_cost_usd numeric(12,6)
);

CREATE INDEX IF NOT EXISTS idx_ai_usage_log_created_at ON public.ai_usage_log (created_at);
CREATE INDEX IF NOT EXISTS idx_ai_usage_log_model ON public.ai_usage_log (model);
CREATE INDEX IF NOT EXISTS idx_ai_usage_log_feature ON public.ai_usage_log (feature);

DO $$
BEGIN
  IF to_regclass('public.ai_usage_log') IS NULL THEN
    RAISE NOTICE 'public.ai_usage_log does not exist; skipping RLS migration.';
    RETURN;
  END IF;

  -- 1) RLS 활성화
  EXECUTE 'ALTER TABLE public.ai_usage_log ENABLE ROW LEVEL SECURITY';

  -- 2) 기존 정책 정리 (재실행 안전)
  EXECUTE 'DROP POLICY IF EXISTS "Service role can select ai_usage_log" ON public.ai_usage_log';
  EXECUTE 'DROP POLICY IF EXISTS "Service role can insert ai_usage_log" ON public.ai_usage_log';
  EXECUTE 'DROP POLICY IF EXISTS "Service role can update ai_usage_log" ON public.ai_usage_log';
  EXECUTE 'DROP POLICY IF EXISTS "Service role can delete ai_usage_log" ON public.ai_usage_log';

  -- 3) service_role 전용 정책
  EXECUTE '
    CREATE POLICY "Service role can select ai_usage_log"
    ON public.ai_usage_log
    FOR SELECT
    USING (auth.role() = ''service_role'')
  ';

  EXECUTE '
    CREATE POLICY "Service role can insert ai_usage_log"
    ON public.ai_usage_log
    FOR INSERT
    WITH CHECK (auth.role() = ''service_role'')
  ';

  EXECUTE '
    CREATE POLICY "Service role can update ai_usage_log"
    ON public.ai_usage_log
    FOR UPDATE
    USING (auth.role() = ''service_role'')
    WITH CHECK (auth.role() = ''service_role'')
  ';

  EXECUTE '
    CREATE POLICY "Service role can delete ai_usage_log"
    ON public.ai_usage_log
    FOR DELETE
    USING (auth.role() = ''service_role'')
  ';
END $$;
