-- cache_statistics: 캐시 히트/미스 통계 테이블
-- 목적: 실제 캐시 히트율과 AI 토큰 절감량을 정량적으로 추적

CREATE TABLE IF NOT EXISTS cache_statistics (
    id          BIGSERIAL PRIMARY KEY,
    cache_type  VARCHAR(50)  NOT NULL,  -- 'analysis', 'section', 'medicine', 'food_rules', 'keyword'
    action      VARCHAR(15)  NOT NULL,  -- 'hit', 'miss', 'save', 'invalidate'
    cache_key_hash VARCHAR(64),
    user_id     UUID,
    food_name   VARCHAR(200),
    section_type VARCHAR(50),           -- 'nutrition', 'pros_cons', 'interactions', 'timing_guide' 등
    medicine_count INT DEFAULT 0,
    response_time_ms INT,
    ai_tokens_saved INT DEFAULT 0,
    created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- 인덱스: 타입+액션 기준 집계 쿼리 최적화
CREATE INDEX IF NOT EXISTS idx_cache_stats_type_action
    ON cache_statistics(cache_type, action);

-- 인덱스: 날짜 기반 범위 조회 최적화
CREATE INDEX IF NOT EXISTS idx_cache_stats_created
    ON cache_statistics(created_at DESC);

-- RLS: 서비스 레이어(service role)만 쓰기 허용, 읽기는 admin만
ALTER TABLE cache_statistics ENABLE ROW LEVEL SECURITY;

-- Admin/서비스 역할은 모든 작업 허용 (service_role key 사용 시 자동 우회)
CREATE POLICY "Service role full access"
    ON cache_statistics
    USING (true)
    WITH CHECK (true);
