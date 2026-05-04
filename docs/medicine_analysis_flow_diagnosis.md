# 내약 분석 파이프라인 종합 진단서

> **작성일**: 2026-05-04  
> **대상 오류**: `No JSON object found in model response` (Gemini AI 응답 파싱 실패)  
> **영향 범위**: `analyze-all-stream` → `analyzeAllMedicineInteractionsStream` → `analyzeAllDrugInteractions`

---

## 1. 오류 재현 경로 (스택 트레이스 분석)

```
MedicineController.analyzeAllMedicinesStream (controller.ts:113)
  → MedicineService.analyzeAllMedicineInteractionsStream (service.ts:1737)
    → GeminiClient.analyzeAllDrugInteractions (gemini.client.ts:1575)
      → GeminiClient.callWithRestApi (gemini.client.ts:98)
      → GeminiClient.extractJsonObject (gemini.client.ts:98) ← ❌ 실패 지점
```

**핵심 문제**: Gemini가 JSON 응답을 **잘린 상태(truncated)**로 반환하여 `extractJsonObject`에서 파싱 불가.

---

## 2. 근본 원인 분석

### 2-1. 🔴 [Critical] `maxOutputTokens` 부족으로 인한 JSON 잘림

| 시도 | maxOutputTokens | 충분 여부 |
|------|----------------|-----------|
| 1차 | 2,000 | ❌ 부족 |
| 2차 | 2,600 | ❌ 부족 |
| 3차 | 3,000 | ❌ 여전히 부족 가능 |

**문제 위치**: `gemini.client.ts:2323-2334`

약물 7개(기존 6 + 신규 1)의 delta 분석 시 프롬프트 응답에 필요한 JSON은 약 **3,500~5,000 토큰**. 3회 모두 토큰 부족으로 잘림 발생.

### 2-2. 🔴 [Critical] `responseMimeType: "application/json"` 설정에도 잘림 발생

`maxOutputTokens`에 의해 **강제 잘림**이 발생하면 불완전한 JSON이 반환됨. Gemini는 토큰 한도 도달 시 응답을 중단하며, JSON이 닫히지 않은 상태로 전달됨.

### 2-3. 🟡 [Warning] 재시도 시 토큰만 소폭 증가

JSON 파싱 실패 시 재시도하지만, `maxOutputTokens`만 약간 증가(2000→2600→3000)하므로 약물 수가 많으면 3회 모두 같은 이유로 실패.

### 2-4. 🟡 [Warning] 기존약 데이터 과잉 전달

delta 모드에서도 기존약의 `meta` 정보(baseName, classTags, riskTags)를 모두 전달하여 **입력 토큰 소비 증가** → 출력 토큰 여유 감소.

---

## 3. DB 연계 및 데이터 조회 문제점

### 3-1. 🟡 `buildDrugDetail`에서 부족한 데이터 처리

`qr_code_data`가 `null`이거나 파싱 실패 시 모든 `summary` 필드가 fallback 텍스트(`"정보 없음"`, `"병용 상호작용 정보 부족"`)로 채워짐. 부실한 데이터가 AI에게 전달되면 의미 있는 분석 불가.

### 3-2. 🟡 adhoc 약물의 데이터 부재

DB에 없는 약물(adhoc)은 `qr_code_data: null` → `buildDrugDetail`에서 모든 정보가 fallback → AI에게 **이름만** 전달됨.

### 3-3. 🟡 `_analysisStatus: "pending"` 상태의 약물

Fast Track 등록 후 백그라운드 분석 미완료 약물로 전체 분석 수행 시 부실 데이터 사용.

---

## 4. 캐싱 계층 문제

### 4-1. 🟡 실패한 분석 결과의 캐시 저장

`analyzeAllDrugInteractions`에서 fallback 응답(`buildSafeFallback`)이 반환된 경우에도, **그 fallback 결과를 캐시에 저장**하여 다음 요청 시 **"AI 분석 서비스 일시 중단" 메시지가 180일간 재사용**됨.

### 4-2. 🟡 섹션 캐시도 동일 문제

safety, interactions, guide, summary 4개 섹션 캐시도 fallback 데이터가 저장됨.

---

## 5. 프론트엔드 렌더링 문제

### 5-1. 🟡 에러 시 재시도 버튼의 컨텍스트 손실

```jsx
// MedicineAnalysis.jsx:409
<button onClick={() => startStreamingAnalysis()}>다시 시도</button>
```

`startStreamingAnalysis()`를 **인자 없이** 호출하여 원래의 `medicineContext`가 전달되지 않음.

### 5-2. 🟡 fallback 응답의 부자연스러운 태그

fallback 응답의 `newDrugAnalysis.efficacy`가 장문 에러 메시지로 채워져 `toTagList`에 의해 부자연스러운 태그 생성.

---

## 6. 개선 방안 (우선순위순)

### 6-1. 🔴 [P0] maxOutputTokens 증가 및 동적 산정

```typescript
// 개선안: 약물 수 기반 동적 토큰 산정
const baseTokens = 3000;
const perDrugTokens = 400;
const deltaBonus = hasDeltaFocus ? 800 : 0;
const adaptiveMaxOutputTokens = Math.min(
  baseTokens + drugDetails.length * perDrugTokens + deltaBonus,
  8192
);
```

### 6-2. 🔴 [P0] 잘린 JSON 복구 강화

`responseMimeType: "application/json"` 응답은 전체 텍스트가 곧 JSON이므로 `recoverPartialJson`을 최우선 실행.

### 6-3. 🟡 [P1] fallback 결과 캐시 저장 방지

```typescript
if (analysisResult._isFallback) {
  console.warn("[캐시] fallback 결과는 캐시하지 않음");
} else {
  await client.from("medicine_analysis_cache").insert({...});
}
```

### 6-4. 🟡 [P1] delta 모드에서 기존약 meta 정보 제거

```typescript
// 기존약은 이름만 전달 → 입력 토큰 30% 절약
if (detail?.summary === "기존 복용약") {
  return { n: detail?.name, t: "existing" };
}
```

### 6-5. 🟡 [P1] adhoc 약물 데이터 보강

adhoc 약물 생성 시 e약은요 API 호출로 기본 정보(효능, 주의사항) 보강.

### 6-6. 🟡 [P2] pending 상태 약물 필터링/경고

분석 전 pending 상태 약물을 감지하여 사용자에게 경고 표시.

### 6-7. 🟡 [P2] 프론트엔드 재시도 버튼 컨텍스트 유지

`medicineContext`를 ref로 보관하여 재시도 시 동일 컨텍스트 전달.

---

## 7. 즉시 조치 권장 사항 (Quick Fix)

| # | 조치 | 파일 | 예상 효과 |
|---|------|------|----------|
| 1 | `maxOutputTokens`를 `4096`(1차), `6144`(2차), `8192`(3차)로 증가 | `gemini.client.ts:2323-2324` | JSON 잘림 문제 해결 |
| 2 | fallback 결과에 `_isFallback: true` 플래그 추가 후 캐시 저장 방지 | `gemini.client.ts:2264`, `medicine.service.ts:2648` | 부실 캐시 방지 |
| 3 | delta 모드에서 기존약 meta 정보 제거 | `gemini.client.ts:2211-2216` | 입력 토큰 30% 절약 |

---

> **결론**: 핵심 원인은 **`maxOutputTokens` 부족으로 인한 JSON 응답 잘림**입니다. 약물 수가 증가할수록 응답 크기도 증가하므로, 토큰 한도를 동적으로 산정하고, 잘린 JSON 복구 로직을 강화하며, fallback 결과의 캐시 저장을 방지하는 것이 가장 시급합니다.
