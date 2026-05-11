-- ================================================================
-- medicine_analysis_history.user_id FK 수정
-- auth.users(id) → public.users(id)
--
-- 배경: 앱은 디바이스 기반 인증을 사용하며, 사용자 ID는
--       public.users 테이블에서 관리됩니다.
--       기존 FK가 auth.users를 참조하여 INSERT 시 23503 오류 발생.
-- ================================================================

-- 1. 기존 FK 제약 제거
ALTER TABLE medicine_analysis_history
  DROP CONSTRAINT IF EXISTS medicine_analysis_history_user_id_fkey;

-- 2. user_id를 nullable로 변경 (인증 없는 디바이스 사용자 허용)
ALTER TABLE medicine_analysis_history
  ALTER COLUMN user_id DROP NOT NULL;

-- 3. public.users를 참조하는 새 FK 추가 (nullable → ON DELETE SET NULL)
ALTER TABLE medicine_analysis_history
  ADD CONSTRAINT medicine_analysis_history_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE SET NULL;

-- 4. RLS 정책 재설정 (user_id nullable 반영)
DROP POLICY IF EXISTS "Users can view their own medicine analysis history" ON medicine_analysis_history;
DROP POLICY IF EXISTS "Users can insert their own medicine analysis history" ON medicine_analysis_history;
DROP POLICY IF EXISTS "Users can update their own medicine analysis history" ON medicine_analysis_history;
DROP POLICY IF EXISTS "Users can delete their own medicine analysis history" ON medicine_analysis_history;

-- service role (backend)에서 자유롭게 읽기/쓰기 가능
-- 인증된 사용자는 자신의 레코드만 접근
CREATE POLICY "Service or owner can select medicine analysis history"
  ON medicine_analysis_history FOR SELECT
  USING (
    auth.role() = 'service_role'
    OR user_id IS NULL
    OR auth.uid() = user_id
  );

CREATE POLICY "Service or owner can insert medicine analysis history"
  ON medicine_analysis_history FOR INSERT
  WITH CHECK (
    auth.role() = 'service_role'
    OR user_id IS NULL
  );

CREATE POLICY "Service or owner can update medicine analysis history"
  ON medicine_analysis_history FOR UPDATE
  USING (
    auth.role() = 'service_role'
    OR user_id IS NULL
    OR auth.uid() = user_id
  );

CREATE POLICY "Service or owner can delete medicine analysis history"
  ON medicine_analysis_history FOR DELETE
  USING (
    auth.role() = 'service_role'
    OR user_id IS NULL
    OR auth.uid() = user_id
  );
