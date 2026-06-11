-- ================================================================
-- food_image_cache: 음식 대표 이미지 URL 캐시
--
-- 배경:
--   디바이스 로컬 이미지 저장 전환에 따라, 음식별 대표 이미지(URL)를
--   외부 소스(Wikipedia / YouTube)에서 1회 조회 후 캐싱하여
--   반복 외부 호출 및 지연을 줄인다. (스토리지 재업로드 없음)
--
-- 목표:
--   1) food_image_cache 테이블 생성 (food_name PK)
--   2) RLS 활성화
--   3) service_role(백엔드)만 읽기/쓰기 가능
--   4) anon/authenticated 직접 접근 차단
-- ================================================================

CREATE TABLE IF NOT EXISTS food_image_cache (
  food_name text PRIMARY KEY,
  image_url text NOT NULL,
  source text,
  updated_at timestamptz DEFAULT now()
);

DO $$
BEGIN
  IF to_regclass('public.food_image_cache') IS NULL THEN
    RAISE NOTICE 'public.food_image_cache does not exist; skipping RLS migration.';
    RETURN;
  END IF;

  -- 1) RLS 활성화
  EXECUTE 'ALTER TABLE public.food_image_cache ENABLE ROW LEVEL SECURITY';

  -- 2) 기존 정책 정리 (재실행 안전)
  EXECUTE 'DROP POLICY IF EXISTS "Service role can select food_image_cache" ON public.food_image_cache';
  EXECUTE 'DROP POLICY IF EXISTS "Service role can insert food_image_cache" ON public.food_image_cache';
  EXECUTE 'DROP POLICY IF EXISTS "Service role can update food_image_cache" ON public.food_image_cache';
  EXECUTE 'DROP POLICY IF EXISTS "Service role can delete food_image_cache" ON public.food_image_cache';

  -- 3) service_role 전용 정책
  EXECUTE '
    CREATE POLICY "Service role can select food_image_cache"
    ON public.food_image_cache
    FOR SELECT
    USING (auth.role() = ''service_role'')
  ';

  EXECUTE '
    CREATE POLICY "Service role can insert food_image_cache"
    ON public.food_image_cache
    FOR INSERT
    WITH CHECK (auth.role() = ''service_role'')
  ';

  EXECUTE '
    CREATE POLICY "Service role can update food_image_cache"
    ON public.food_image_cache
    FOR UPDATE
    USING (auth.role() = ''service_role'')
    WITH CHECK (auth.role() = ''service_role'')
  ';

  EXECUTE '
    CREATE POLICY "Service role can delete food_image_cache"
    ON public.food_image_cache
    FOR DELETE
    USING (auth.role() = ''service_role'')
  ';
END $$;
