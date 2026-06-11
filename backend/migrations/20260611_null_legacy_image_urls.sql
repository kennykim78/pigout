-- ================================================================
-- 20260611_null_legacy_image_urls
-- 레거시 스토리지 이미지 URL(food-images / daily_images) NULL 처리
--
-- ★ OPTIONAL (선택 적용) ★
--   이 마이그레이션은 필수가 아니다.
--   디바이스 로컬 이미지 전환 이후, food_analysis 테이블의 과거 행에는
--   삭제 예정인 Supabase Storage 버킷(food-images / daily_images)을 가리키는
--   stale image_url 값이 남아 있다.
--
--   프런트엔드(Result/History 화면)는 이미 onError 폴백을 구현하여
--   깨진 URL이 들어와도 대표 이미지(representative thumbnail)로 자동 대체한다.
--   따라서 이 마이그레이션 없이도 사용자 경험상 문제는 없다.
--
--   이 스크립트는 버킷 삭제 후 발생할 수 있는 "깨진 이미지 깜빡임"을
--   사전에 제거하기 위한 1회성(one-time) 선조치일 뿐이다.
--
-- 안전성:
--   image_url을 NULL로만 설정하며 행을 삭제하지 않는다(비파괴적).
--   분석 결과(score/analysis/detailed_analysis 등)는 그대로 유지된다.
--
-- 권장 실행 시점:
--   D2(데드 메서드 제거) 배포 + 프런트 onError 폴백 배포가 모두 완료된 이후.
-- ================================================================

UPDATE food_analysis
SET image_url = NULL
WHERE image_url LIKE '%food-images%'
   OR image_url LIKE '%daily_images%';
