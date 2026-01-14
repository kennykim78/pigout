-- ========================================
-- food_rules 테이블 확장 (Result2 필수 필드 추가)
-- Phase 1: 이미지, 레시피, 대체음식, 섭취타이밍 필드 추가
-- ========================================

-- 1단계: 컬럼 추가
ALTER TABLE food_rules 
  ADD COLUMN IF NOT EXISTS image_url TEXT,
  ADD COLUMN IF NOT EXISTS recipe JSONB DEFAULT '{}'::JSONB,
  ADD COLUMN IF NOT EXISTS alternatives JSONB DEFAULT '[]'::JSONB,
  ADD COLUMN IF NOT EXISTS timing_guide JSONB DEFAULT '{}'::JSONB,
  ADD COLUMN IF NOT EXISTS serving_size JSONB DEFAULT '{"amount": 100, "unit": "g"}'::JSONB;

-- 2단계: 컬럼 설명 추가
COMMENT ON COLUMN food_rules.image_url IS '음식 대표 이미지 URL';
COMMENT ON COLUMN food_rules.recipe IS '건강한 조리법/레시피 정보 (JSON)';
COMMENT ON COLUMN food_rules.alternatives IS '대체 음식 추천 목록 (JSON Array)';
COMMENT ON COLUMN food_rules.timing_guide IS '섭취 타이밍 가이드 (JSON)';
COMMENT ON COLUMN food_rules.serving_size IS '1회 제공량 정보 (JSON)';

-- 3단계: 확인 쿼리
SELECT 
  'food_rules 테이블 확장 완료' AS status,
  COUNT(*) AS total_foods
FROM food_rules;

-- ========================================
-- 예시 데이터 구조 (참고용)
-- ========================================
-- recipe: {
--   "healthyTip": "기름기를 뺀 조리법 사용",
--   "ingredients": ["닭고기", "고추", "마늘"],
--   "cookingMethod": "에어프라이어 사용 권장"
-- }
--
-- alternatives: [
--   {"name": "닭가슴살 구이", "reason": "단백질은 유지하면서 지방 감소"},
--   {"name": "두부 요리", "reason": "식물성 단백질로 대체"}
-- ]
--
-- timing_guide: {
--   "bestTime": "점심",
--   "avoidTime": "취침 전",
--   "withMeal": true,
--   "reason": "기름진 음식은 소화에 시간이 걸림"
-- }
