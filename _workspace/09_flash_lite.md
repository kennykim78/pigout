# 09 — gemini-2.5-flash-lite 도입 (버그 수정 + 승인 최적화)

대상 파일(유일): `backend/src/ai/utils/gemini.client.ts`

## 배경
`gemini-2.5-flash`는 thinking 모델 → thinking 토큰이 maxOutputTokens 예산을 잠식.
`quickAIAnalysis`(maxOutputTokens 256)는 thinking이 예산을 다 써서 출력이 비고
"No JSON object found" → fallback(score 50)으로 항상 실패(런타임 로그 확인).
`gemini-2.5-flash-lite`는 thinking 미소비 → 작은 예산에서도 깔끔히 출력.

---

## 변경 1 — flash-lite 모델 핸들 추가
- 필드 선언: `gemini.client.ts:22` — `private liteModel: any;` 추가
- constructor (genAI): `gemini.client.ts:40-43` — `this.liteModel = this.genAI.getGenerativeModel({ model: "gemini-2.5-flash-lite" })` 추가
- switchToBackupKey (genAIBackup): `gemini.client.ts:95-97` — `this.liteModel = this.genAIBackup.getGenerativeModel({ model: "gemini-2.5-flash-lite" })` 추가 (백업 키 전환 시 재바인딩)

기존 visionModel/textModel/proModel 패턴 동일.

## 변경 2 — quickAIAnalysis → flash-lite (버그 수정 + 승인 최적화)
- SDK 핸들: `gemini.client.ts:946` — `this.textModel` → `this.liteModel`
- SDK maxOutputTokens: `gemini.client.ts:951` — 256 → 512
- REST 모델명: `gemini.client.ts:962` — "gemini-2.5-flash" → "gemini-2.5-flash-lite"
- REST maxOutputTokens: `gemini.client.ts:970` — 256 → 512
- responseMimeType: "application/json" 기존 유지(추가 아님), 변경 없음

## 변경 3 — analyzeFoodMedicinePair → flash-lite (승인)
실측 핸들은 proModel이 아니라 `this.textModel`이었음.
- SDK 핸들: `gemini.client.ts:3958` — `this.textModel` → `this.liteModel`
- REST 모델명: `gemini.client.ts:3962-3970` — "gemini-2.5-flash" → "gemini-2.5-flash-lite",
  기존엔 generationConfig 없었음 → 짧은 JSON에 맞춰 maxOutputTokens 768 추가(responseMimeType 추가 안 함)

## 변경 4 — deep flash 메서드 상한을 thinking-safe로 상향 (flash 유지, 다운그레이드 아님)
flash는 thinking 모델이라 기존 캡이 thinking 잠식 시 deep JSON truncate 위험 → 상한 상향(런어웨이 안전망 유지).

| 메서드 | 위치(line) | before → after |
|--------|-----------|----------------|
| analyzeFoodSuitability (SDK) | gemini.client.ts:754 | 2048 → 4096 |
| analyzeFoodSuitability (REST) | gemini.client.ts:773 | 2048 → 4096 |
| generateDetailedAnalysis (SDK) | gemini.client.ts:1089 | 2048 → 4096 |
| generateDetailedAnalysis (REST) | gemini.client.ts:1103 | 2048 → 4096 |
| analyzeFoodComponents | gemini.client.ts:1416 | 2048 → 4096 |
| generateUIOptimizedAnalysis (SDK) | gemini.client.ts:1886 | 2048 → 4096 |
| generateUIOptimizedAnalysis (REST) | gemini.client.ts:1898 | 2048 → 4096 |
| personalizeAnalysis (callWithRestApi #1) | gemini.client.ts:3600 | 1536 → 3072 |
| personalizeAnalysis (callWithRestApi #2) | gemini.client.ts:3612 | 1536 → 3072 |

모델 핸들/모델명은 변경 4에서 변경하지 않음(flash 유지). responseMimeType 추가 없음.

## 제약 준수
- 단일 파일만 수정. 배포 config 무수정.
- 반환 스키마/프롬프트 불변(모델 핸들·토큰 상한만).
- throttle·캐시키 불변.

## 검증 (tsc verbatim)
```
> pigout-backend@1.0.0 build
> tsc

EXIT_CODE=0
```
exit 0 확인.
