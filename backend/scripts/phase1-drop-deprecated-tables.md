# Phase 1 — 폐기 테이블 수동 DROP 런북 (비가역)

코드에서 lounge/reward/tasks/recommendation/auth 기능을 제거한 뒤, 남은 DB 테이블을 수동으로 정리한다.
**코드가 테이블을 drop하지 않는다 — 반드시 사람이 확인 후 수동 실행.**

## 사전조건 (모두 충족 후 실행)
- [ ] Phase 1 코드 변경(모듈/엔드포인트 제거 + `getDashboardStats` 패치)이 **배포 완료**(Koyeb/Vercel).
- [ ] `/api/admin/dashboard`가 배포본에서 200 정상(이미 posts/comments/feed_reports 미조회).
- [ ] 핵심 음식/약 분석 흐름 정상.
- [ ] **백업/익스포트 먼저** (Supabase 대시보드 또는 `pg_dump`).

## DROP 대상 테이블
> Supabase SQL Editor에서 실행. 자식→부모 순서 또는 `CASCADE`. 각 테이블이 **유지 테이블**(`users`, `food_analysis`, `medicine_records`, `food_rules`, `food_cache`, `analysis_cache`, `medicine_cache`, `medicine_analysis_cache`, 캐시이벤트/stats)에서 FK로 참조되지 않는지 확인 후.

```sql
-- 라운지(커뮤니티)
DROP TABLE IF EXISTS feed_comments CASCADE;
DROP TABLE IF EXISTS feed_likes CASCADE;
DROP TABLE IF EXISTS feed_bookmarks CASCADE;
DROP TABLE IF EXISTS feed_reports CASCADE;
DROP TABLE IF EXISTS notifications CASCADE;
DROP TABLE IF EXISTS feed_posts CASCADE;

-- 추천/콘텐츠피드/밸런스게임
DROP TABLE IF EXISTS balance_votes CASCADE;
DROP TABLE IF EXISTS balance_games CASCADE;
DROP TABLE IF EXISTS daily_recommendations CASCADE;
DROP TABLE IF EXISTS recommendation_global_cache CASCADE;
DROP TABLE IF EXISTS food_ranking_cache CASCADE;

-- 리워드
DROP TABLE IF EXISTS reward_history CASCADE;
DROP TABLE IF EXISTS rewards CASCADE;

-- 레거시(대시보드 카운트에만 쓰이던, feed_*와 별개) — 존재 시
DROP TABLE IF EXISTS posts CASCADE;
DROP TABLE IF EXISTS comments CASCADE;
```

## ⚠️ 별도 확인 필요 (자동 drop 금지)
- `user_profiles` — reward.service가 쓰던 레거시 프로필 테이블로 추정되나, **유지 중인 `users`와 동일/연동인지 반드시 수동 확인 후** drop. 핵심 기능이 읽으면 **삭제 금지**.

## 검증 (실행 후)
- [ ] 위 테이블 부재 확인.
- [ ] `/api/admin/dashboard` 여전히 200.
- [ ] 음식/약 분석 정상(분석 테이블·캐시는 미변경).
