# PigOut 분석 시스템 최적화 — 전수 검증 리포트

## 📋 Implementation Plan 대비 구현 상태 검증

### Phase 1: 약물 분석 캐싱 + 캐시 무효화 ✅ 완료

| 항목 | 계획 | 코드 상태 | 판정 |
|------|------|----------|------|
| **1A** 약물 분석 캐시 레이어 | `analyzeAllMedicineInteractions`에 캐시 확인 → 히트 시 AI 스킵 | ✅ `medicine.service.ts:1412-1461` — `medicine_analysis_cache` 테이블에서 180일 이내 캐시 조회 후, 히트 시 `fromCache: true` 반환 | **정상** |
| **1A** 캐시 저장 | AI 분석 완료 후 캐시 저장 | ✅ `medicine.service.ts:1651` — `medicine_analysis_cache.insert()` 호출 | **정상** |
| **1A** 스트리밍 분석 캐시 | `analyze-all-stream`에도 동일 캐시 | ✅ `medicine.service.ts:2029-2039` — 180일 TTL 적용, 캐시 히트 시 `stage 2 complete` 이벤트 전송 | **정상** |
| **1A** 스트리밍 캐시 저장 | 스트리밍 분석 완료 후 캐시 저장 | ✅ `medicine.service.ts:2357` — `medicine_analysis_cache.insert()` | **정상** |
| **1B** `invalidateMedicineRelatedCache` | 약물 변경 시 관련 캐시 삭제 | ✅ `supabase.service.ts:1428-1477` — `medicine_analysis_cache` + `analysis_cache` 삭제 | **정상** |
| **1B** `invalidateMedicineSectionCaches` | 약물 조합의 섹션 캐시 삭제 | ✅ `supabase.service.ts:1483-1509` — `section_cache`에서 `medicine_%` 타입 삭제 | **정상** |
| **1B** `invalidateUserFoodCaches` | 약물 관련 음식 캐시 삭제 | ✅ `supabase.service.ts:1516-1540` — `drug_interactions`, `timing_guide`, `summary` 섹션 삭제 | **정상** |
| **1B** 약물 추가 시 무효화 호출 | `addMedicineFromSearch` 완료 후 호출 | ✅ `medicine.service.ts:899` — `invalidateMedicineRelatedCache(userId)` 비동기 호출 | **정상** |
| **1B** 약물 삭제 시 무효화 호출 | `deleteMedicineRecord` 완료 후 호출 | ✅ `medicine.service.ts:1375` — `invalidateMedicineRelatedCache(userId)` 비동기 호출 | **정상** |

---

### Phase 2: 분석 계층 분리 캐싱 ⚠️ 부분 완료

| 항목 | 계획 | 코드 상태 | 판정 |
|------|------|----------|------|
| **2A** 퀵→상세 결과 승계 | 상세분석 시 퀵분석의 `score` 재사용 | ✅ `food.service.ts:550-568` — `food_analysis` 테이블에서 `quick` 모드의 `score` 조회 후 재사용 | **정상** |
| **2B** 약물 무관 캐시 키 생성 | `generateCacheKeyWithoutMedicine` 메서드 | ✅ `supabase.service.ts:207-216` — 메서드 구현 완료 | **구현됨** |
| **2B** 약물 무관 캐시 키 **사용** | 영양 섹션 등에서 실제 호출 | ⚠️ **호출하는 코드가 전무** — 메서드만 존재하고 식제 활용되는 곳이 없음 | **미적용** |

> [!WARNING]
> `generateCacheKeyWithoutMedicine`이 정의만 되어 있고 **어디에서도 호출되지 않고 있습니다.** 
> `saveSectionCache`에서 `nutrition`, `pros_cons` 저장 시 이 키를 사용해야 약물 변경과 무관하게 캐시가 유지됩니다.

---

### Phase 3: food-rules DB 전체 재설정 ✅ 완료

| 항목 | 계획 | 코드 상태 | 판정 |
|------|------|----------|------|
| `food-rules.ts` 하드코딩 제거 | 1,680줄 → ~100줄 | ✅ **160줄**로 경량화 — `SAFE_FOODS`, `DISEASE_CAUTIONS`, `DRUG_FOOD_INTERACTIONS` 완전 삭제 | **정상** |
| 유틸리티 함수 유지 | `normalizeFoodName()`, `compressAnalysisForResult01()` | ✅ 정상 유지 | **정상** |
| `buildRuleBasedResult()` | DB 데이터 기반 규칙 처리 | ✅ `food-rules.ts:93-159` — DB의 `diseaseAnalysis` 필드를 활용한 점수 산정 | **정상** |
| `food_rules_v2.json` | 15개 핵심 음식 데이터 | ✅ `backend/data/food_rules_v2.json` 파일 존재 | **정상** |
| `seed-food-rules-v2.ts` | DB 시딩 스크립트 | ✅ `backend/src/scripts/seed-food-rules-v2.ts` 존재 | **정상** |

---

### Phase 4: 인메모리 캐시 & API 최적화 ⚠️ 부분 완료

| 항목 | 계획 | 코드 상태 | 판정 |
|------|------|----------|------|
| **4A** 사용자별 약물정보 인메모리 캐시 | `getUserMedicines` 1분 TTL | ✅ `supabase.service.ts:1545-1574` — `Map<userId, {data, expires}>` 구현 | **정상** |
| **4A** `food.service.ts` 적용 | 직접 DB 조회 → `getUserMedicines` 교체 | ✅ `food.service.ts:572`, `:1019`, `:1513`, `:1860` — 4곳 모두 교체 완료 | **정상** |
| **4B** e약은요 API 인메모리 캐시 | `ExternalApiClient`에 메모리 캐시 | ✅ `external-api.client.ts:89-91` — 24시간 TTL `Map` 구현 + 조회/저장 적용 | **정상** |
| **4C** 키워드 분류 캐시 | `classifyKeyword()` 결과 인메모리 캐시 | ❌ **미구현** — `classifyKeyword()`는 매번 AI 호출 (polback confidence ≥ 0.7 시 AI 스킵 로직도 없음) | **미구현** |

> [!WARNING]
> **Phase 4C가 완전히 누락되었습니다.** task.md에는 완료로 표시되어 있지만 실제 코드에는:
> 1. `classifyKeyword()` 결과 인메모리 캐시가 없음
> 2. `classifyKeywordFallback()`의 `confidence ≥ 0.7` 시 AI 호출 스킵 로직이 없음 — 현재는 API 키 없을 때만 fallback 사용

---

### Phase 5: 응답 데이터 경량화 ⚠️ 부분 완료

| 항목 | 계획 | 코드 상태 | 판정 |
|------|------|----------|------|
| **5.1** `publicDatasets` 제거 | 클라이언트 응답에서 제외 | ✅ `food.service.ts:907` — `dataSources`만 포함, `publicDatasets` 제거됨 | **정상** |
| **5.2** `apiUsage` 디버그 전용 | `NODE_ENV !== "production"` 조건 | ✅ `food.service.ts:911-917` — 디버그 모드에서만 포함 | **정상** |
| **5.3** 레시피 잔존 코드 정리 | `recipeData`, `healthyRecipes` 등 제거 | ⚠️ **10개소에 잔존 코드 존재** | **미완료** |

> [!CAUTION]
> 레시피 관련 데드 코드가 **10곳**에 여전히 산재해 있습니다:
> - `food.service.ts:300` — YouTube 검색어에 `레시피` 키워드
> - `food.service.ts:750` — `needAIRecipeData = false`
> - `food.service.ts:812` — `recipe: null`
> - `food.service.ts:827-829` — `recipeData = []`, `healthyRecipes = []`, `recipeApiSuccess = false`
> - `food.service.ts:862` — `healthyRecipes` 조건 분기 (항상 false)
> - `food.service.ts:1202, 1939, 1941, 2068` — 스트리밍 분석 내 recipe 잔존
> 
> 기능에 영향은 없으나 코드 가독성과 유지보수성을 저하시킵니다.

---

### Phase 6: 캐시 TTL 180일 통일 ✅ 완료

| 항목 | 변경 전 | 변경 후 | 코드 위치 | 판정 |
|------|--------|---------|----------|------|
| `saveCachedAnalysis` | 30일 | **180일** | `supabase.service.ts:270` | ✅ |
| `saveSectionCache` | 90일 | **180일** | `supabase.service.ts:500` | ✅ |
| `saveMedicineSectionCache` | 90일 | **180일** | `supabase.service.ts:661` | ✅ |
| `medicine_analysis_cache` 조회 | 90일 | **180일** | `medicine.service.ts:1445` | ✅ |
| 스트리밍 캐시 조회 | 90일 | **180일** | `medicine.service.ts:2034` | ✅ |

---

## 🔎 발견된 추가 개선 필요 사항

### 🔴 높은 우선순위

#### 1. Phase 4C: `classifyKeyword` 인메모리 캐시 + Fallback 활용 미구현

**현재 상태:** `classifyKeyword()`는 매 호출마다 Gemini AI를 호출합니다. `classifyKeywordFallback()`은 API 키가 없을 때만 사용됩니다.

**문제점:**
- 동일한 키워드("타이레놀", "비타민D" 등)가 반복 검색될 때마다 불필요한 AI 토큰 소모
- `classifyKeywordFallback()`은 `confidence: 0.7~0.8`을 반환하지만 이 값을 활용하지 않음

**해결 방안:**
```typescript
// 1) 인메모리 캐시 Map 추가
private keywordClassificationCache = new Map<string, {result: any, expires: number}>();

// 2) classifyKeyword() 진입 시 먼저 fallback 시도
async classifyKeyword(keyword: string) {
  // 캐시 확인
  const cached = this.keywordClassificationCache.get(keyword.toLowerCase());
  if (cached && cached.expires > Date.now()) return cached.result;

  // fallback 먼저 시도
  const fallback = this.classifyKeywordFallback(keyword);
  if (fallback.confidence >= 0.7) {
    this.keywordClassificationCache.set(keyword.toLowerCase(), {
      result: fallback, expires: Date.now() + 86400000
    });
    return fallback; // AI 호출 스킵!
  }

  // confidence < 0.7일 때만 AI 호출
  const aiResult = await this.callGeminiForClassification(keyword);
  this.keywordClassificationCache.set(keyword.toLowerCase(), {
    result: aiResult, expires: Date.now() + 86400000
  });
  return aiResult;
}
```

**예상 효과:** 키워드 분류 AI 호출 **70-80% 감소**

---

#### 2. `generateCacheKeyWithoutMedicine` 실제 적용 누락

**현재 상태:** 메서드가 `supabase.service.ts`에 정의되어 있으나, 어디에서도 호출되지 않습니다.

**문제점:** 약물과 무관한 섹션(영양 정보 등)도 약물 변경 시 캐시가 무효화되어 불필요한 AI 재분석이 발생합니다.

**해결 방안:** `saveSectionCache` 호출 시 `nutrition`, `pros_cons` 섹션에서는 이 메서드로 생성한 키를 사용

---

#### 3. `invalidateMedicineRelatedCache` 범위 과다 삭제 문제

**현재 상태:** `analysis_cache`에서 `.not("medicines", "eq", "{}")` — **모든 사용자**의 약물 포함 캐시를 삭제합니다.

**문제점:** 사용자 A의 약물 변경이 사용자 B의 캐시까지 삭제합니다.

**해결 방안:** `analysis_cache` 테이블에 `user_id` 컬럼이 있다면 해당 사용자만 필터링 필요

---

### 🟡 중간 우선순위

#### 4. 레시피 관련 데드 코드 완전 제거 (Phase 5.3)

10곳의 잔존 코드를 정리하여 코드 가독성 확보.

#### 5. `analyzeAllMedicineInteractions`에서 직접 DB 조회

**현재 상태:** `medicine.service.ts:1393-1397`에서 여전히 `supabase.from("medicine_records").select("*")...` 직접 조회 사용

**문제점:** Phase 4A에서 구현한 `getUserMedicines` 인메모리 캐시를 우회합니다.

**해결 방안:** `analyzeAllMedicineInteractions`과 `analyzeAllMedicineInteractionsStream` 모두 `this.supabaseService.getUserMedicines(userId)`로 교체

#### 6. `getUserMedicines`가 `select("*")`를 사용

**현재 상태:** 약물 레코드의 모든 필드를 조회합니다.

**문제점:** `food.service.ts`에서는 `name`, `qr_code_data` 정도만 사용하는데 전체 레코드를 메모리에 캐싱합니다.

**해결 방안:** 캐시 용도에 맞는 경량 쿼리로 변경하거나, 용도별로 분리

---

### 🟢 낮은 우선순위

#### 7. `invalidateUserFoodCaches`에서 `userId` 필터 미적용

메서드가 `userId`를 매개변수로 받지만 실제 쿼리에서는 사용하지 않습니다. (`section_cache`에 `user_id` 컬럼 부재 시 원래 불가능)

#### 8. 인메모리 캐시 메모리 누수 방지

`ExternalApiClient.inMemoryCache`와 `SupabaseService.userMedicinesCache`에 만료 항목을 정리하는 로직이 없습니다. 장기 운영 시 메모리 증가 가능.

---

## 📊 전체 완성도 요약

| Phase | 계획 항목 수 | 구현 완료 | 정상 동작 | 미적용/미구현 |
|-------|-----------|---------|---------|-------------|
| Phase 1 | 9 | 9 | ✅ 9 | 0 |
| Phase 2 | 2 | 2 | ✅ 1 | ⚠️ 1 (키 미사용) |
| Phase 3 | 5 | 5 | ✅ 5 | 0 |
| Phase 4 | 3 | 2 | ✅ 2 | ❌ 1 (4C 누락) |
| Phase 5 | 3 | 2 | ✅ 2 | ⚠️ 1 (데드코드) |
| Phase 6 | 5 | 5 | ✅ 5 | 0 |
| **총계** | **27** | **25** | **24** | **3** |

> **전체 완성도: 89% (24/27 정상 동작)**

---

## ✅ 권장 조치 사항 (우선순위순)

1. **Phase 4C 구현** — `classifyKeyword` 인메모리 캐시 + fallback confidence 활용 (AI 토큰 절감 효과 높음)
2. **`generateCacheKeyWithoutMedicine` 실제 적용** — nutrition/pros_cons 섹션에 적용
3. **`invalidateMedicineRelatedCache` 범위 수정** — 전체 사용자 삭제 → 해당 사용자만 삭제
4. **`analyzeAllMedicineInteractions` getUserMedicines 적용** — 약물 조회 캐시 경로 통일
5. **레시피 데드코드 10개소 제거** — 코드 정리
6. **인메모리 캐시 GC 로직 추가** — 메모리 누수 방지
