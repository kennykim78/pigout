# 04 — 런타임 수기 검증 (checkyak-run + 백엔드 직접 호출)

## 환경
- 백엔드 NestJS :3001 (start:dev) + 프론트 Vite :5173 기동 성공.
- Playwright MCP 연결됨. 단 Vite dev 서버가 첫 브라우저 로드 시 577모듈 온디맨드 컴파일로 60s 내 미완 → 브라우저 UI 검증 대신 **백엔드 엔드포인트 직접 호출**로 O1/O3 핵심 검증(더 직접적·신뢰성↑).
- ⚠️ 로컬 Gemini 키 **크레딧 소진(429 RESOURCE_EXHAUSTED)** 상태 → 200 성공 응답은 로컬에서 불가. 따라서 "요청 형태 유효성(400 vs 429)"으로 검증.

## 🔴 발견된 회귀 (O1) 및 수정
**증상:** `POST /api/food/simple-text-analyze` → `quickAIAnalysis 실패: Request failed with status code 400` (SDK+REST 3회).

**근본 원인:** 로컬 `backend/.env`의 `GEMINI_API_BASE=https://generativelanguage.googleapis.com/v1`. `responseMimeType`(JSON 모드)은 **v1beta에서만** 지원 — v1(stable)에 보내면 `400 INVALID_ARGUMENT: Unknown name "responseMimeType" at 'generation_config'`. 직접 API 프로빙으로 확정:
- `/v1` + responseMimeType → **400**
- `/v1` + temperature+maxOutputTokens만 → **429**(형태 유효)
- `/v1beta` + responseMimeType → **429**(형태 유효)

기존 약물 경로(`analyzeAllDrugInteractions`)도 같은 `callWithRestApi`로 responseMimeType을 보내 /v1에서 동일하게 깨져 있었음(감사 시 미발견).

**수정:** `gemini.client.ts` `callWithRestApi`(98~)에서 base가 v1beta가 아니면 generationConfig에서 `responseMimeType`만 제거(temperature/maxOutputTokens 유지). 음식 경로 + 약물 경로 동시 해결. SDK 경로는 라이브러리가 내부적으로 v1beta 사용하므로 그대로.

**검증(로그 증거):**
- 수정 전: `status code 400`
- 수정 후: `status code 429` → 요청 셰이프 정상화 확인. 크레딧 있으면 200.

## ✅ O3 런타임 확인
quick 실패 fallback 응답: `score:50`, `analysis:"내 질병에 : 정보 없음\n내 약과 상호 : 정보 없음"` — 성공 경로와 동일한 2줄 포맷으로 정상 반환(역설적으로 크레딧 소진 fallback 덕에 실증됨).

## F2
크레딧 소진/네트워크 정상 환경이라 45s stall을 자연 유발하지 못함 — 코드 검증(qa-verifier 6/6 통과)으로 대체. 런타임 stall 재현은 미실시(한계).

## 빌드
`cd backend && npm run build` → tsc exit 0 (수정 후).
