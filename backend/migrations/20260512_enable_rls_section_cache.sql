-- ================================================================
-- Enable RLS on public.section_cache
--
-- 배경:
--   public 스키마의 section_cache가 PostgREST에 노출되어 있으나
--   RLS가 비활성화되어 Security Advisor 경고가 발생.
--
-- 목표:
--   1) section_cache에 RLS 활성화
--   2) service_role(백엔드)만 읽기/쓰기 가능
--   3) anon/authenticated 직접 접근 차단
-- ================================================================

DO $$
BEGIN
  IF to_regclass('public.section_cache') IS NULL THEN
    RAISE NOTICE 'public.section_cache does not exist; skipping RLS migration.';
    RETURN;
  END IF;

  -- 1) RLS 활성화
  EXECUTE 'ALTER TABLE public.section_cache ENABLE ROW LEVEL SECURITY';

  -- 2) 기존 정책 정리 (재실행 안전)
  EXECUTE 'DROP POLICY IF EXISTS "Service role can select section_cache" ON public.section_cache';
  EXECUTE 'DROP POLICY IF EXISTS "Service role can insert section_cache" ON public.section_cache';
  EXECUTE 'DROP POLICY IF EXISTS "Service role can update section_cache" ON public.section_cache';
  EXECUTE 'DROP POLICY IF EXISTS "Service role can delete section_cache" ON public.section_cache';

  -- 3) service_role 전용 정책
  EXECUTE '
    CREATE POLICY "Service role can select section_cache"
    ON public.section_cache
    FOR SELECT
    USING (auth.role() = ''service_role'')
  ';

  EXECUTE '
    CREATE POLICY "Service role can insert section_cache"
    ON public.section_cache
    FOR INSERT
    WITH CHECK (auth.role() = ''service_role'')
  ';

  EXECUTE '
    CREATE POLICY "Service role can update section_cache"
    ON public.section_cache
    FOR UPDATE
    USING (auth.role() = ''service_role'')
    WITH CHECK (auth.role() = ''service_role'')
  ';

  EXECUTE '
    CREATE POLICY "Service role can delete section_cache"
    ON public.section_cache
    FOR DELETE
    USING (auth.role() = ''service_role'')
  ';
END $$;
