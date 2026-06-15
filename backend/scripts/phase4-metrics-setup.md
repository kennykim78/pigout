# Phase 4 운영 대시보드 — 설정 런북

토큰/비용 계측 + 광고 노출 로깅을 켜기 위한 수동 단계.

## 1. 마이그레이션 적용 (Supabase SQL Editor)
코드 배포 후, 아래 2개를 적용한다(멱등 — 재실행 안전):
- `backend/migrations/20260615_create_ai_usage_log.sql` (AI 토큰/비용 로그)
- `backend/migrations/20260615_create_ad_impression_log.sql` (광고 노출 로그)

적용 전에는 recorder가 조용히 no-op(분석에 영향 없음). 적용 후부터 Gemini 호출마다 `ai_usage_log`에 토큰·비용이 쌓이고, 네이티브 앱 광고 노출이 `ad_impression_log`에 쌓인다.

## 2. Gemini 단가 확인
`backend/src/ai/utils/gemini-pricing.ts`의 `GEMINI_PRICING`은 **근사값**으로 시작한다. 정확한 공식 단가(USD/1M 토큰, input·output 별도)로 수정하면 비용 집계가 정확해진다. 토큰 수 자체는 항상 정확.

## 3. 광고 노출 — 네이티브 리빌드 필요
노출 보고는 `useAdMob.showBannerAd()` 성공 직후 1회 발사된다(웹은 미발사). 실제 동작은 `npx cap sync android` + 안드로이드 리빌드 후 기기/에뮬레이터에서만 확인 가능.

## 4. 어드민에서 확인
`ADMIN_AUTH_KEY` 설정된 상태에서 `/admin/login` → 대시보드의 "토큰/비용", "광고" 카드, 또는 좌측 내비.
- 토큰/비용: `GET /api/admin/metrics/ai-usage` (일/모델/기능별)
- 광고: `GET /api/admin/metrics/ad-impressions` (일별)
- 노출 수집(공개): `POST /api/metrics/ad-impression` — 가드 없음(앱이 호출), DTO 검증.

## 보류 — Phase 4 C (AdMob 수익)
AdMob Reporting API 연동(수익/손익 비교)은 OAuth refresh token 발급이 필요해 별도 진행 예정. 관련 테이블/엔드포인트/화면은 아직 미구현.
