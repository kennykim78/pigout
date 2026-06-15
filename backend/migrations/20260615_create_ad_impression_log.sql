-- ================================================================
-- ad_impression_log: 광고 노출(impression) 적재 로그
--
-- 배경:
--   클라이언트(앱)가 광고를 노출할 때 PUBLIC 엔드포인트
--   POST /api/metrics/ad-impression 를 통해 1건씩 보고한다.
--   운영 대시보드(Phase 4)에서 일자별 노출 수를 집계한다.
--
-- 목표:
--   1) ad_impression_log 테이블 생성
--   2) created_at 인덱스
--   3) RLS 활성화
--   4) service_role(백엔드)만 읽기/쓰기 가능
--   5) anon/authenticated 직접 접근 차단
--      (클라이언트는 service_role 백엔드를 경유해서만 INSERT)
-- ================================================================

CREATE TABLE IF NOT EXISTS ad_impression_log (
  id bigserial PRIMARY KEY,
  created_at timestamptz DEFAULT now(),
  device_id text,
  ad_type text,
  client_ts timestamptz
);

CREATE INDEX IF NOT EXISTS idx_ad_impression_log_created_at ON public.ad_impression_log (created_at);

DO $$
BEGIN
  IF to_regclass('public.ad_impression_log') IS NULL THEN
    RAISE NOTICE 'public.ad_impression_log does not exist; skipping RLS migration.';
    RETURN;
  END IF;

  -- 1) RLS 활성화
  EXECUTE 'ALTER TABLE public.ad_impression_log ENABLE ROW LEVEL SECURITY';

  -- 2) 기존 정책 정리 (재실행 안전)
  EXECUTE 'DROP POLICY IF EXISTS "Service role can select ad_impression_log" ON public.ad_impression_log';
  EXECUTE 'DROP POLICY IF EXISTS "Service role can insert ad_impression_log" ON public.ad_impression_log';
  EXECUTE 'DROP POLICY IF EXISTS "Service role can update ad_impression_log" ON public.ad_impression_log';
  EXECUTE 'DROP POLICY IF EXISTS "Service role can delete ad_impression_log" ON public.ad_impression_log';

  -- 3) service_role 전용 정책
  EXECUTE '
    CREATE POLICY "Service role can select ad_impression_log"
    ON public.ad_impression_log
    FOR SELECT
    USING (auth.role() = ''service_role'')
  ';

  EXECUTE '
    CREATE POLICY "Service role can insert ad_impression_log"
    ON public.ad_impression_log
    FOR INSERT
    WITH CHECK (auth.role() = ''service_role'')
  ';

  EXECUTE '
    CREATE POLICY "Service role can update ad_impression_log"
    ON public.ad_impression_log
    FOR UPDATE
    USING (auth.role() = ''service_role'')
    WITH CHECK (auth.role() = ''service_role'')
  ';

  EXECUTE '
    CREATE POLICY "Service role can delete ad_impression_log"
    ON public.ad_impression_log
    FOR DELETE
    USING (auth.role() = ''service_role'')
  ';
END $$;
