-- ==============================================================
-- PIGOUT KR VERSION FULL SCHEMA BACKUP (STRUCTURE ONLY)
-- Generated: 2026-02-24
-- ==============================================================

-- 1. EXTENSIONS
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 2. SHARED FUNCTIONS
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 3. CORE TABLES

-- users (사용자)
CREATE TABLE IF NOT EXISTS users (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  device_id VARCHAR(255) NOT NULL UNIQUE,
  nickname VARCHAR(100),
  email VARCHAR(255) UNIQUE,
  phone VARCHAR(20) UNIQUE,
  diseases TEXT[] DEFAULT '{}',
  is_verified BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  last_active_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_users_device_id ON users(device_id);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone);

-- food_analysis (음식 분석 결과)
CREATE TABLE IF NOT EXISTS food_analysis (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  food_name TEXT NOT NULL,
  image_url TEXT,
  score INTEGER,
  analysis TEXT,
  diseases TEXT[],
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_food_analysis_created_at ON food_analysis(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_food_analysis_user_id ON food_analysis(user_id);

-- food_records (상세 음식 기록)
CREATE TABLE IF NOT EXISTS food_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id VARCHAR(255) NOT NULL,
  food_name VARCHAR(255) NOT NULL,
  image_path TEXT,
  detected_label VARCHAR(255),
  confidence DECIMAL(3, 2),
  score INTEGER NOT NULL CHECK (score >= 0 AND score <= 100),
  summary_json JSONB,
  detailed_analysis_json JSONB,
  diseases TEXT[],
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_food_records_user_id ON food_records(user_id);
CREATE INDEX IF NOT EXISTS idx_food_records_created_at ON food_records(created_at DESC);

-- medicine_records (약물 정보)
CREATE TABLE IF NOT EXISTS medicine_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  ingredients TEXT[] DEFAULT '{}',
  drug_class TEXT,
  dosage TEXT,
  frequency TEXT,
  start_date TIMESTAMP,
  is_active BOOLEAN DEFAULT true,
  qr_code_data TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_medicine_records_user_id ON medicine_records(user_id);
CREATE INDEX IF NOT EXISTS idx_medicine_records_is_active ON medicine_records(is_active);

-- disease_enhanced_info (질병별 강화 정보)
CREATE TABLE IF NOT EXISTS disease_enhanced_info (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  disease_name TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL,
  severity TEXT NOT NULL,
  chronic_type TEXT,
  tags TEXT[] DEFAULT '{}',
  recommended_foods TEXT[] DEFAULT '{}',
  avoid_foods TEXT[] DEFAULT '{}',
  caution_foods TEXT[] DEFAULT '{}',
  dietary_reason TEXT,
  key_nutrients JSONB,
  complication_risks TEXT[] DEFAULT '{}',
  general_precautions TEXT[] DEFAULT '{}',
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_disease_enhanced_info_name ON disease_enhanced_info(disease_name);

-- 4. LOUNGE (COMMUNITY) TABLES

-- feed_posts (게시글)
CREATE TABLE IF NOT EXISTS feed_posts (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  nickname VARCHAR(100),
  food_name VARCHAR(255) NOT NULL,
  score INTEGER,
  life_change INTEGER,
  comment TEXT,
  image_url TEXT,
  tags TEXT[] DEFAULT '{}',
  like_count INTEGER DEFAULT 0,
  comment_count INTEGER DEFAULT 0,
  view_count INTEGER DEFAULT 0,
  is_public BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_feed_posts_created_at ON feed_posts(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_feed_posts_user_id ON feed_posts(user_id);

-- feed_comments (댓글)
CREATE TABLE IF NOT EXISTS feed_comments (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  post_id UUID REFERENCES feed_posts(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  nickname VARCHAR(100),
  content TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_feed_comments_post_id ON feed_comments(post_id);

-- feed_likes (좋아요)
CREATE TABLE IF NOT EXISTS feed_likes (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  post_id UUID REFERENCES feed_posts(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(post_id, user_id)
);

-- feed_bookmarks (북마크)
CREATE TABLE IF NOT EXISTS feed_bookmarks (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  post_id UUID REFERENCES feed_posts(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(post_id, user_id)
);

-- 5. ENGAGEMENT TABLES

-- balance_games (밸런스 게임)
CREATE TABLE IF NOT EXISTS balance_games (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  week_key VARCHAR(10) NOT NULL UNIQUE,
  question TEXT NOT NULL,
  option_a_emoji VARCHAR(10) NOT NULL,
  option_a_label VARCHAR(50) NOT NULL,
  option_b_emoji VARCHAR(10) NOT NULL,
  option_b_label VARCHAR(50) NOT NULL,
  option_a_votes INTEGER DEFAULT 0,
  option_b_votes INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL
);

-- balance_votes (투표)
CREATE TABLE IF NOT EXISTS balance_votes (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  game_id UUID NOT NULL REFERENCES balance_games(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  selected_option CHAR(1) NOT NULL CHECK (selected_option IN ('A', 'B')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(game_id, user_id)
);

-- 6. NOTIFICATIONS & CACHE TABLES

-- notifications (알림)
CREATE TABLE IF NOT EXISTS notifications (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
  actor_nickname VARCHAR(100),
  type VARCHAR(20) NOT NULL CHECK (type IN ('like', 'comment', 'bookmark', 'system')),
  post_id UUID REFERENCES feed_posts(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);

-- food_cache (음식 영양정보 캐시)
CREATE TABLE IF NOT EXISTS food_cache (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  food_name TEXT NOT NULL UNIQUE,
  nutrition_json JSONB,
  general_analysis_json JSONB,
  cooking_tips_json JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- medicine_cache (의약품 검색 캐시)
CREATE TABLE IF NOT EXISTS medicine_cache (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  search_keyword TEXT NOT NULL UNIQUE,
  results JSONB NOT NULL,
  result_count INTEGER DEFAULT 0,
  source TEXT,
  hit_count INTEGER DEFAULT 0,
  last_hit_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- food_ranking_cache (랭킹 캐시)
CREATE TABLE IF NOT EXISTS food_ranking_cache (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  cache_date DATE NOT NULL UNIQUE,
  rankings JSONB NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 7. TRIGGERS

-- Updated At Triggers
CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER trg_food_records_updated_at BEFORE UPDATE ON food_records FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER trg_medicine_records_updated_at BEFORE UPDATE ON medicine_records FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER trg_disease_info_updated_at BEFORE UPDATE ON disease_enhanced_info FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER trg_feed_posts_updated_at BEFORE UPDATE ON feed_posts FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER trg_feed_comments_updated_at BEFORE UPDATE ON feed_comments FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER trg_food_cache_updated_at BEFORE UPDATE ON food_cache FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER trg_medicine_cache_updated_at BEFORE UPDATE ON medicine_cache FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Feed Counts Update Trigger
CREATE OR REPLACE FUNCTION update_feed_counts() RETURNS TRIGGER AS $$
BEGIN
  IF (TG_OP = 'INSERT') THEN
    IF (TG_TABLE_NAME = 'feed_likes') THEN
      UPDATE feed_posts SET like_count = like_count + 1 WHERE id = NEW.post_id;
    ELSIF (TG_TABLE_NAME = 'feed_comments') THEN
      UPDATE feed_posts SET comment_count = comment_count + 1 WHERE id = NEW.post_id;
    END IF;
  ELSIF (TG_OP = 'DELETE') THEN
    IF (TG_TABLE_NAME = 'feed_likes') THEN
      UPDATE feed_posts SET like_count = like_count - 1 WHERE id = OLD.post_id;
    ELSIF (TG_TABLE_NAME = 'feed_comments') THEN
      UPDATE feed_posts SET comment_count = comment_count - 1 WHERE id = OLD.post_id;
    END IF;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_update_likes AFTER INSERT OR DELETE ON feed_likes FOR EACH ROW EXECUTE FUNCTION update_feed_counts();
CREATE TRIGGER trg_update_comments AFTER INSERT OR DELETE ON feed_comments FOR EACH ROW EXECUTE FUNCTION update_feed_counts();

-- Balance Games Vote Counter
CREATE OR REPLACE FUNCTION update_balance_vote_count() RETURNS TRIGGER AS $$
BEGIN
  IF NEW.selected_option = 'A' THEN
    UPDATE balance_games SET option_a_votes = option_a_votes + 1 WHERE id = NEW.game_id;
  ELSE
    UPDATE balance_games SET option_b_votes = option_b_votes + 1 WHERE id = NEW.game_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_update_balance_vote AFTER INSERT ON balance_votes FOR EACH ROW EXECUTE FUNCTION update_balance_vote_count();

-- 8. RLS (ROW LEVEL SECURITY)

ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE food_analysis ENABLE ROW LEVEL SECURITY;
ALTER TABLE food_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE medicine_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE disease_enhanced_info ENABLE ROW LEVEL SECURITY;
ALTER TABLE feed_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE feed_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE feed_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE feed_bookmarks ENABLE ROW LEVEL SECURITY;
ALTER TABLE balance_games ENABLE ROW LEVEL SECURITY;
ALTER TABLE balance_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE food_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE medicine_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE food_ranking_cache ENABLE ROW LEVEL SECURITY;

-- Basic Public Access Policies (For Dev Convenience as seen in existing files)
CREATE POLICY "Public Read Access" ON food_analysis FOR SELECT USING (true);
CREATE POLICY "Public Insert Access" ON food_analysis FOR INSERT WITH CHECK (true);
CREATE POLICY "Public Read Access" ON food_records FOR SELECT USING (true);
CREATE POLICY "Public Insert Access" ON food_records FOR INSERT WITH CHECK (true);
CREATE POLICY "Public Read Access" ON medicine_records FOR SELECT USING (true);
CREATE POLICY "Public Insert Access" ON medicine_records FOR INSERT WITH CHECK (true);
CREATE POLICY "Public Read Access" ON disease_enhanced_info FOR SELECT USING (true);
CREATE POLICY "Public Read Access" ON feed_posts FOR SELECT USING (true);
CREATE POLICY "Public Insert Access" ON feed_posts FOR INSERT WITH CHECK (true);
CREATE POLICY "Public Read Access" ON feed_comments FOR SELECT USING (true);
CREATE POLICY "Public Insert Access" ON feed_comments FOR INSERT WITH CHECK (true);
CREATE POLICY "Public Read Access" ON balance_games FOR SELECT USING (true);
CREATE POLICY "Public Insert Access" ON balance_votes FOR INSERT WITH CHECK (true);
CREATE POLICY "Public Read Access" ON food_ranking_cache FOR SELECT USING (true);
CREATE POLICY "Public Access" ON notifications FOR ALL USING (true);
CREATE POLICY "Public Read Access" ON food_cache FOR SELECT USING (true);
CREATE POLICY "Public Read Access" ON medicine_cache FOR SELECT USING (true);
CREATE POLICY "Public Update Access" ON medicine_cache FOR UPDATE USING (true);
