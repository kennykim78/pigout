-- food_rules 테이블에 유의어(synonyms)와 알레르기(allergens) 컬럼 추가
ALTER TABLE food_rules 
ADD COLUMN IF NOT EXISTS synonyms text[] DEFAULT '{}',
ADD COLUMN IF NOT EXISTS allergens text[] DEFAULT '{}';

-- 유의어 검색을 위한 GIN 인덱스 (배열 포함 연산 최적화)
CREATE INDEX IF NOT EXISTS idx_food_rules_synonyms ON food_rules USING gin (synonyms);
