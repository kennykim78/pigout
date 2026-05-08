-- ================================================================
-- 약 분석 이력 테이블 (medicine_analysis_history)
-- ================================================================

CREATE TABLE IF NOT EXISTS medicine_analysis_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- 분석 대상
  medicine_names TEXT[] NOT NULL,             -- 약품명 배열
  verified_medicines JSONB,                   -- 검증된 약품 정보 (apiMatch 포함)
  existing_medicine_names TEXT[],             -- 기존 복용약 이름
  new_medicine_names TEXT[],                  -- 신규 추가 약품 이름
  
  -- 분석 결과
  quick_check JSONB,                          -- 간단 분석 결과 {status, message}
  quick_check_status VARCHAR(50),             -- good, bad, unknown
  
  detailed_analysis JSONB,                    -- 상세 분석 (streaming 결과)
  overall_safety VARCHAR(50),                 -- safe, caution, danger
  overall_score INTEGER CHECK (overall_score BETWEEN 0 AND 100),
  
  -- 메타데이터
  input_image_url TEXT,                       -- 입력 이미지 URL (선택사항)
  analysis_timestamp TIMESTAMPTZ,             -- 분석 수행 시점
  
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 인덱스
CREATE INDEX idx_medicine_analysis_history_user_id 
  ON medicine_analysis_history(user_id);
  
CREATE INDEX idx_medicine_analysis_history_created_at 
  ON medicine_analysis_history(user_id, created_at DESC);

-- RLS 정책
ALTER TABLE medicine_analysis_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own medicine analysis history"
  ON medicine_analysis_history FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own medicine analysis history"
  ON medicine_analysis_history FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own medicine analysis history"
  ON medicine_analysis_history FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own medicine analysis history"
  ON medicine_analysis_history FOR DELETE
  USING (auth.uid() = user_id);
