-- timing_guide와 synonyms 컬럼 추가 (이미 있으면 무시)
DO $$ 
BEGIN 
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='food_rules' AND column_name='timing_guide') THEN
        ALTER TABLE food_rules ADD COLUMN timing_guide JSONB;
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='food_rules' AND column_name='synonyms') THEN
        ALTER TABLE food_rules ADD COLUMN synonyms TEXT[] DEFAULT '{}';
    END IF;
END $$;
