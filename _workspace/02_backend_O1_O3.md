# Backend O1 / O3 구현 보고

대상 파일 (단일): `backend/src/ai/utils/gemini.client.ts`

## O1 — 음식 quick/deep 호출에 generationConfig + 타임아웃 적용

SDK 호출은 `generateContent({ contents: [{ role:"user", parts:[{text:prompt}] }], generationConfig })` 형태로,
REST fallback은 `callWithRestApi(model, parts, undefined, timeoutMs, generationConfig)` 형태로 변경.
모든 generationConfig는 `{ responseMimeType:"application/json", temperature:0.2, maxOutputTokens }`.

| 메서드 | 종류 | maxOutputTokens | REST timeout |
|--------|------|-----------------|--------------|
| `quickAIAnalysis` | quick | 256 | 30000ms |
| `analyzeFoodSuitability` | deep | 2048 | 60000ms |
| `generateDetailedAnalysis` | deep | 2048 | 60000ms |

deep 2048 선정 근거: 약물 경로 산정식 `Math.min(3000 + N*400, 8192)`는 다건(N개 약물) 합산용. 음식 분석은 단건이며
deep 출력(pros/cons 4~6개 + summary + recipe/alternatives 등)이 약 1~1.5K 토큰 규모라 2048로 고정해도 잘림 위험 낮음.

`extractJsonObject` / `recoverPartialJson` 안전망 호출은 모두 그대로 유지.

### 변경 위치 (file:line, 변경 후 기준)
- `analyzeFoodSuitability` SDK+REST 호출부: `gemini.client.ts:727-756`
- `quickAIAnalysis` SDK+REST 호출부: `gemini.client.ts:920-949`
- `generateDetailedAnalysis` SDK+REST 호출부: `gemini.client.ts:1047-1071`

## O3 — quickAIAnalysis 실패 fallback 포맷 정합

`quickAIAnalysis` 전체 재시도 실패 시 기본 반환부를 성공 경로(2줄 포맷)와 동일하게 변경.
사용되지 않게 된 `diseaseNote` 변수 제거.

```ts
return {
  suitabilityScore: 50,
  briefSummary: "내 질병에 : 정보 없음\n내 약과 상호 : 정보 없음",
};
```

- 변경 위치: `gemini.client.ts:1056-1062`
- 점수 60 → 50 (분석 성공으로 오해 방지, 중립값)
- briefSummary를 프론트 `FoodQuickResult.jsx`가 가정하는 2줄 포맷으로 교체

`analyzeFoodSuitability`의 fallback(구조화 pros/cons 객체)은 손대지 않음.

## 검증 — npm run build (verbatim)

```
> pigout-backend@1.0.0 build
> tsc
```

exit 0, tsc 에러 0건. 빌드 통과.
