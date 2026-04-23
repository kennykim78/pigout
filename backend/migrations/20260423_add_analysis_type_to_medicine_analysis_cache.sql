-- 약물 분석 캐시 타입 구분 컬럼 추가 (single/delta/full/existing)
ALTER TABLE IF EXISTS medicine_analysis_cache
ADD COLUMN IF NOT EXISTS analysis_type TEXT;

DO $$
BEGIN
	IF to_regclass('public.medicine_analysis_cache') IS NOT NULL THEN
		EXECUTE 'CREATE INDEX IF NOT EXISTS idx_medicine_analysis_cache_analysis_type ON medicine_analysis_cache(analysis_type)';
		EXECUTE 'COMMENT ON COLUMN medicine_analysis_cache.analysis_type IS ''분석 타입: single | delta | full | existing''';
	END IF;
END
$$;
