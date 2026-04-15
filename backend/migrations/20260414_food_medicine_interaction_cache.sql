-- ============================================================
-- food_medicine_interaction_cache
-- 음식 × 약물 상호작용 글로벌 캐시 테이블
-- 동일 (음식명 + 약물명 + 연령대 + 성별) 조합이면 AI 재호출 없이 재사용
-- ============================================================

CREATE TABLE IF NOT EXISTS food_medicine_interaction_cache (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  food_name        TEXT NOT NULL,
  medicine_name    TEXT NOT NULL,
  age_group        TEXT NOT NULL DEFAULT 'adult',  -- child / adult / senior
  gender           TEXT NOT NULL DEFAULT 'all',    -- male / female / all
  risk_level       TEXT NOT NULL DEFAULT 'safe',   -- safe / caution / danger
  description      TEXT NOT NULL DEFAULT '',
  recommendation   TEXT NOT NULL DEFAULT '',
  hit_count        INTEGER NOT NULL DEFAULT 0,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT uq_food_medicine_cache
    UNIQUE (food_name, medicine_name, age_group, gender)
);

-- 조회 성능용 인덱스
CREATE INDEX IF NOT EXISTS idx_fmic_food_name
  ON food_medicine_interaction_cache (food_name);

CREATE INDEX IF NOT EXISTS idx_fmic_food_medicine
  ON food_medicine_interaction_cache (food_name, medicine_name);

-- hit_count 갱신 트리거
CREATE OR REPLACE FUNCTION update_fmic_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_fmic_updated_at ON food_medicine_interaction_cache;
CREATE TRIGGER trg_fmic_updated_at
  BEFORE UPDATE ON food_medicine_interaction_cache
  FOR EACH ROW EXECUTE FUNCTION update_fmic_updated_at();

-- RLS: 서비스 롤은 전체 접근
ALTER TABLE food_medicine_interaction_cache ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service_role_full_access" ON food_medicine_interaction_cache
  USING (true)
  WITH CHECK (true);
