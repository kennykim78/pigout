# PigOut 프로젝트 종합 진단 및 최적화/DB 연계 방향성 보고서

> **진단 일시**: 2026-04-13  
> **대상**: 프론트엔드(React/Vite) + 백엔드(NestJS) + Supabase DB

---

## 📋 기존 문서 현황

프로젝트에는 **두 개의 Implementation Plan**과 **한 개의 Walkthrough**가 존재합니다:

| 문서 | 경로 | 초점 |
|------|------|------|
| Plan A | [implementation_plan.md](file:///c:/kenny_work/260224_pigout_ko/docs/implementation_plan.md) | 음식 상세분석(Result2) UI-데이터 매칭 + 과잉 데이터 제거 |
| Plan B | [260408_implementation_plan.md](file:///c:/kenny_work/260224_pigout_ko/docs/260408_implementation_plan.md) | 캐싱/최적화 v2 (약물 캐시, 섹션 캐시, food-rules DB화, 인메모리 캐시) |
| Walkthrough | [260408_walkthrough.md](file:///c:/kenny_work/260224_pigout_ko/docs/260408_walkthrough.md) | Plan B의 전수 검증 리포트 (89% 완성도) |

---

## 1. Plan A (음식 상세분석 최적화) 진행 상태

| Phase | 설명 | 상태 | 비고 |
|:---:|------|:---:|------|
| 1 | FE: onPartial/onResult 데이터 매핑 + 약물 UI 개선 | ✅ 완료 | |
| 2 | FE: 파이차트 동적 계산, recipe 파싱 제거 | ⬜ 미착수 | 하드코딩 conic-gradient 문제 잔존 |
| 3 | BE: recipe/alternatives/미사용 데이터 생성·전송·캐싱 제거 | ⚠️ 부분 | `ai.service.ts`에 아직 `recipeData` 7건, `gemini.client.ts`에 2건 잔존 |
| 4 | FE: recipe → timing_guide 타입 전환 | ⬜ 미착수 | Phase 3 완료 후 진행 |

> [!WARNING]
> **Plan A의 Phase 2~4가 미착수 상태**입니다. 특히 Phase 3의 백엔드 레시피 데드코드가 `ai.service.ts`와 `gemini.client.ts`에 여전히 남아있어 불필요한 API 호출과 토큰 소모가 지속되고 있습니다.

---

## 2. Plan B (캐싱/최적화 v2) 진행 상태 — 코드 재검증

### Phase 1: 약물 분석 캐싱 + 캐시 무효화 ✅ 완료

| 항목 | 코드 검증 | 판정 |
|------|----------|:---:|
| 약물 분석 캐시 레이어 | `medicine.service.ts` — `medicine_analysis_cache` 테이블 활용 | ✅ |
| 스트리밍 분석 캐시 | 동일 적용 | ✅ |
| `invalidateMedicineRelatedCache` | `supabase.service.ts:1412-1446` — **사용자별 개인화 캐시만 삭제** (과도한 삭제 방지 적용됨) | ✅ |
| 약물 추가/삭제 시 무효화 호출 | `medicine.service.ts:949`, `:1425` | ✅ |

> [!NOTE]
> 기존 Walkthrough에서 지적된 **"analysis_cache 전체 사용자 삭제 문제"** (#3 높은 우선순위)는 **이미 수정**되어 있습니다. 현재 `invalidateMedicineRelatedCache`는 `medicine_analysis_cache`의 해당 사용자 캐시만 삭제하며, 글로벌 `analysis_cache`는 건드리지 않습니다.

---

### Phase 2: 분석 계층 분리 캐싱 ⚠️ 부분 완료

| 항목 | 상태 | 비고 |
|------|:---:|------|
| 퀵→상세 결과 승계 (2A) | ✅ | `food.service.ts:550-568` |
| `generateCacheKeyWithoutMedicine` (2B) | ❌ **삭제됨** | 메서드 자체가 코드에서 **완전히 삭제**되었습니다. 기존 Walkthrough는 "정의되어 있으나 미호출"이라 했으나 현재는 아예 존재하지 않습니다. |

> [!IMPORTANT]
> **Phase 2B 재설계 필요**: 약물과 무관한 섹션(nutrition, pros_cons)의 캐시를 약물 변경과 독립적으로 유지하려면 캐시 키 생성 전략을 재설계해야 합니다. 현재는 모든 섹션이 동일한 키 체계를 사용하므로, 약물 조합이 다르면 영양 정보도 캐시 미스가 발생합니다.

---

### Phase 3: food-rules DB 전체 재설정 ✅ 완료

| 항목 | 상태 |
|------|:---:|
| `food-rules.ts` 경량화 (4,633 bytes) | ✅ |
| DB 기반 규칙 조회 | ✅ |
| food_rules_v2.json 데이터 | ✅ |
| 시딩 스크립트 | ✅ |

---

### Phase 4: 인메모리 캐시 & API 최적화 ✅ 사실상 완료

| 항목 | 상태 | 비고 |
|------|:---:|------|
| 4A: getUserMedicines 인메모리 캐시 | ✅ | `supabase.service.ts:1514-1552` — 1분 TTL, 지연된 GC(1% 확률) 포함 |
| 4A: food.service.ts 적용 | ✅ | 4곳 모두 `getUserMedicines` 사용 |
| 4B: e약은요 API 인메모리 캐시 | ✅ | `external-api.client.ts:90` — 24시간 TTL |
| **4C: 키워드 분류 캐시** | ✅ **수정됨** | 기존 Walkthrough "미구현" 판정 **정정** → 현재 `medicine.service.ts:468-574`에 **완전 구현** 확인 |

> [!TIP]
> **기존 Walkthrough의 Phase 4C "미구현" 판정을 정정합니다.** 현재 코드를 검증한 결과:
> 1. ✅ `keywordClassificationCache = new Map()` — 인메모리 캐시 구현됨 (line 468-471)
> 2. ✅ 캐시 확인 로직 — `cached.expires > now` 체크 (line 497-501)
> 3. ✅ Fallback 먼저 시도 + `confidence >= 0.7`이면 AI 호출 스킵 (line 504-513)
> 4. ✅ AI 결과도 캐시 저장 — 24시간 TTL (line 560-563)
> 5. ✅ 지연된 GC (1% 확률) 메모리 누수 방지 (line 488-494)

---

### Phase 5: 응답 데이터 경량화 ⚠️ 부분 완료

| 항목 | 상태 | 비고 |
|------|:---:|------|
| publicDatasets 제거 | ✅ | |
| apiUsage 디버그 전용 | ✅ | |
| **레시피 잔존 코드 정리** | ❌ | `ai.service.ts`에 7건, `gemini.client.ts`에 2건 잔존 |

---

### Phase 6: 캐시 TTL 180일 통일 ✅ 완료

모든 캐시 TTL이 180일로 통일되었습니다.

---

## 3. 수정된 전체 완성도

| Phase | 항목 수 | 완료 | 정상 동작 | 미완료 |
|-------|:-------:|:----:|:---------:|:------:|
| Plan B Phase 1 (약물 캐시+무효화) | 9 | 9 | ✅ 9 | 0 |
| Plan B Phase 2 (계층 분리 캐시) | 2 | 1 | ✅ 1 | ❌ 1 (키 삭제됨) |
| Plan B Phase 3 (food-rules DB) | 5 | 5 | ✅ 5 | 0 |
| Plan B Phase 4 (인메모리 캐시) | 3 | **3** | ✅ **3** | 0 |
| Plan B Phase 5 (응답 경량화) | 3 | 2 | ✅ 2 | ⚠️ 1 |
| Plan B Phase 6 (TTL 통일) | 5 | 5 | ✅ 5 | 0 |
| Plan A Phase 1 (FE 매핑) | 3 | 3 | ✅ 3 | 0 |
| Plan A Phase 2 (파이차트) | 2 | 0 | — | ⬜ 2 |
| Plan A Phase 3 (BE 데드코드) | 7 | 0 | — | ⬜ 7 |
| Plan A Phase 4 (FE 타입 전환) | 1 | 0 | — | ⬜ 1 |
| **총계** | **40** | **28** | **28** | **12** |

> **수정된 전체 완성도: 70% (28/40)** — Plan A 미착수 항목이 전체 완성도를 낮추고 있습니다.
> **Plan B 단독 완성도: 93% (25/27)** — 기존 Walkthrough(89%)보다 상향 (4C 정상 확인)

---

## 4. 추가 발견된 개선 필요 사항

### 🔴 높은 우선순위

#### 4-1. 레거시 모듈 잔존 (lounge, stats, reward)

**현재 상태**: `app.module.ts`에 `StatsModule`과 `LoungeModule`이 여전히 import/등록 중

```typescript
// app.module.ts line 8, 12, 30, 32
import { StatsModule } from "./stats/stats.module";
import { LoungeModule } from "./lounge/lounge.module";
// ...
StatsModule,
LoungeModule,
```

**문제점**: 최근 핸드오프 대화(`60414ac5`)에서 "rewards, lounge, statistics 삭제" 결정이 있었으나, 실제로 `app.module.ts`에서 제거되지 않았습니다. 해당 모듈의 controller가 불필요한 API 엔드포인트를 노출합니다.

#### 4-2. `ai.service.ts` 레시피 데드코드

**현재 상태**: `ai.service.ts`에 `recipeData` 관련 코드 7건 잔존 (line 341, 344, 345, 347, 456)

**문제점**: Plan A Phase 3에서 제거 예정이었으나 미착수. `getRecipeInfo()` API 호출이 여전히 발생할 수 있으며, 불필요한 토큰과 네트워크를 소모합니다.

#### 4-3. `getUserMedicines`가 `select("*")` 사용

**현재 상태**: `supabase.service.ts:1539` — 약물 레코드의 **전체 컬럼**을 조회하여 인메모리에 캐싱

```typescript
.select("*")
.eq("user_id", userId)
.eq("is_active", true);
```

**문제점**: `food.service.ts`에서는 `name`, `qr_code_data` 정도만 필요한데, `qr_code_data`에 포함된 대용량 JSON까지 모두 메모리에 올립니다.

---

### 🟡 중간 우선순위

#### 4-4. `ARCHITECTURE.md` 문서 파편화

- `ARCHITECTURE.md`가 **초기 설계 시점**의 내용(History, Reward, MyPage, Result01 등)을 담고 있어 현재 코드와 **극심하게 불일치**합니다.
- 예: `History.jsx`, `Reward.jsx`, `MyPage.jsx`, `Result01.jsx`는 존재하지 않음
- `rewardStore.js`도 더 이상 존재하지 않음

#### 4-5. Plan A Phase 2 — 파이차트 하드코딩

`Result2.jsx`의 conic-gradient가 `50%/80%/100%`로 하드코딩되어 있어 실제 영양 비율을 반영하지 않습니다.

#### 4-6. `food.service.ts` 과도한 크기

**111,810 bytes** (약 3,000줄 이상) — 단일 서비스 파일이 너무 비대합니다. 유지보수성과 테스트 용이성이 크게 저하됩니다.

#### 4-7. `medicine.service.ts` 과도한 크기

**83,709 bytes** (약 2,425줄) — 마찬가지로 분리가 필요합니다.

---

### 🟢 낮은 우선순위

#### 4-8. 인메모리 캐시 GC 일관성

`keywordClassificationCache`, `userMedicinesCache` 모두 지연된 GC(1% 확률)를 적용했으나, `externalApiClient.inMemoryCache`만 GC 로직이 다릅니다. GC 전략 통일이 바람직합니다.

#### 4-9. `ai.service.ts`의 독립적 `getUserMedicines`

`ai.service.ts:542`에 별도의 `getUserMedicines` private 메서드가 존재하여 `supabaseService.getUserMedicines`의 캐시를 우회합니다.

#### 4-10. 테스트 파일 산재

`backend/` 루트에 `test-*.js` 파일이 7개 산재하며, `scripts/` 내에도 비슷한 테스트 파일들이 있습니다. 정리가 필요합니다.

---

## 5. 최적화 방향성

### 5A. 코드 구조 최적화

```mermaid
graph TD
    A[food.service.ts<br/>111KB] --> A1[food-analysis.service.ts<br/>퀵분석 전담]
    A --> A2[food-detail.service.ts<br/>상세분석 전담]
    A --> A3[food-cache.service.ts<br/>캐시 로직]
    
    B[medicine.service.ts<br/>83KB] --> B1[medicine-search.service.ts<br/>검색/분류]
    B --> B2[medicine-analysis.service.ts<br/>분석/캐시]
    B --> B3[medicine-register.service.ts<br/>등록/관리]
    
    style A fill:#ff6b6b,color:white
    style B fill:#ff6b6b,color:white
    style A1 fill:#51cf66,color:white
    style A2 fill:#51cf66,color:white
    style A3 fill:#51cf66,color:white
    style B1 fill:#51cf66,color:white
    style B2 fill:#51cf66,color:white
    style B3 fill:#51cf66,color:white
```

### 5B. 캐시 계층 최적화

```mermaid
flowchart LR
    subgraph L1["L1: 인메모리 (초단위)"]
        MC["userMedicinesCache<br/>TTL: 1분"]
        KC["keywordClassificationCache<br/>TTL: 24시간"]
        EC["externalApiCache<br/>TTL: 24시간"]
    end
    
    subgraph L2["L2: DB 캐시 (장기)"]
        AC["analysis_cache<br/>TTL: 180일"]
        SC["section_cache<br/>TTL: 180일"]
        MAC["medicine_analysis_cache<br/>TTL: 180일"]
        MDC["medicine_detail_cache<br/>TTL: 6개월"]
    end
    
    subgraph L3["L3: 규칙 DB (영구)"]
        FR["food_rules"]
        DEI["disease_enhanced_info"]
    end
    
    L1 --> L2 --> L3
    
    style L1 fill:#339af0,color:white
    style L2 fill:#ffa94d,color:white
    style L3 fill:#51cf66,color:white
```

> [!IMPORTANT]
> **현재 누락된 캐시 계층**: 약물과 무관한 섹션(nutrition, pros_cons)을 위한 **글로벌 공유 캐시 키 전략**이 없습니다. Phase 2B의 `generateCacheKeyWithoutMedicine`이 삭제되면서 이 기능이 사라졌습니다.

---

## 6. DB 연계 방향성

### 6A. food_rules 테이블 확장

현재 `food_rules` 테이블은 기본적인 식품 규칙만 저장하고 있습니다. 다음 확장이 필요합니다:

| 확장 방향 | 설명 | 효과 |
|----------|------|------|
| **synonyms[]** 컬럼 활용 | `normalizeFoodName()` 하드코딩 매핑을 DB로 전환 | 규칙 히트율 30% 향상 |
| **disease_analysis** 구조 정규화 | 현재 JSONB → 별도 `food_disease_rules` 테이블 | 질병별 쿼리/인덱싱 최적화 |
| **100개 → 500개 확장** | 현재 약 100개 식품 → 한국인 상용 500개로 확장 | AI 호출 70% 추가 감소 |
| **관리자 대시보드** 연동 | CSV/JSON 업로드 UI 구현 | 비개발자도 식품 규칙 관리 가능 |

### 6B. 캐시 통계 모니터링 DB

```sql
-- 신규 테이블: 캐시 히트/미스 통계 (비용 분석용)
CREATE TABLE cache_statistics (
    id SERIAL PRIMARY KEY,
    cache_type VARCHAR(50) NOT NULL,  -- 'analysis', 'section', 'medicine', 'food_rules'
    action VARCHAR(10) NOT NULL,       -- 'hit', 'miss', 'save', 'invalidate'
    cache_key_hash VARCHAR(64),
    user_id UUID,
    food_name VARCHAR(200),
    medicine_count INT DEFAULT 0,
    response_time_ms INT,
    ai_tokens_saved INT DEFAULT 0,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_cache_stats_type_action ON cache_statistics(cache_type, action);
CREATE INDEX idx_cache_stats_created ON cache_statistics(created_at);
```

**효과**: 실제 캐시 히트율과 AI 토큰 절감량을 정량적으로 추적 가능

### 6C. 스키마 정규화 우선순위

```mermaid
graph TD
    subgraph 현재["현재 스키마 문제"]
        P1["food_rules.disease_analysis<br/>JSONB 비정규화"]
        P2["medicine_records.qr_code_data<br/>TEXT(JSON 직렬화)"]
        P3["analysis_cache.medicines<br/>JSONB (약물 목록 내장)"]
    end
    
    subgraph 개선["개선 방향"]
        S1["food_disease_rules<br/>정규화 테이블"]
        S2["medicine_records 컬럼 분리<br/>+ medicine_details FK"]
        S3["analysis_cache.medicine_hash<br/>해시 기반 키 + 인덱스"]
    end
    
    P1 --> S1
    P2 --> S2
    P3 --> S3
```

### 6D. 프론트엔드 ↔ 백엔드 인터페이스 표준화

| 현재 문제 | 제안 |
|----------|------|
| `drug_food_interactions` vs `interactions` 혼재 | **`interactions`로 통일** — 백엔드 응답 스키마 확정 |
| `goodPoints/badPoints` vs `pros/cons` 혼재 | **`pros/cons`로 통일** |
| `bestTime` vs `recommendedTime` 혼재 | **`recommendedTime`으로 통일** |
| `recipe` partial vs `timing_guide` partial | **`timing_guide`로 통일** (Plan A Phase 4) |

---

## 7. 권장 액션 아이템 (우선순위순)

| # | 작업 | 우선순위 | 예상 시간 | 효과 |
|:-:|------|:--------:|:---------:|------|
| 1 | **레거시 모듈 제거** (lounge, stats ← app.module.ts) | 🔴 | 30분 | 보안면적 감소, 빌드 경량화 |
| 2 | **Plan A Phase 3** — BE 레시피/alternatives 데드코드 완전 제거 | 🔴 | 2-3시간 | API 호출 5건/분석 절감, 토큰 절약 |
| 3 | **Plan A Phase 2** — 파이차트 동적 계산 | 🟡 | 1시간 | UX 정확성 향상 |
| 4 | **Plan A Phase 4** — recipe→timing_guide 타입 전환 | 🟡 | 30분 | 데이터 일관성 |
| 5 | **Phase 2B 재설계** — 약물 무관 섹션 글로벌 캐시 키 전략 | 🟡 | 2시간 | 캐시 히트율 향상 |
| 6 | **getUserMedicines 쿼리 경량화** — `select("*")` → 필요 컬럼만 | 🟡 | 30분 | 메모리 절약 |
| 7 | **ARCHITECTURE.md 현행화** | 🟢 | 1시간 | 온보딩 효율 |
| 8 | **ai.service.ts getUserMedicines** — 캐시 경로 통일 | 🟢 | 30분 | 중복 DB 호출 제거 |
| 9 | **food.service.ts 분리** — 3,000줄 → 3개 서비스 | 🟢 | 4-5시간 | 유지보수성 대폭 향상 |
| 10 | **cache_statistics 테이블** 도입 | 🟢 | 2시간 | 비용 분석 기반 확보 |
| 11 | **food_rules 500개 확장** | 🟢 | 3-4시간 | AI 호출 추가 감소 |
| 12 | **테스트 파일 정리** | 🟢 | 30분 | 코드 청결 |

---

## 8. 다음 단계 제안

> [!IMPORTANT]
> 즉시 실행 가능한 **Quick Win 3가지**:
> 1. `app.module.ts`에서 `StatsModule`, `LoungeModule` 제거 (30분)
> 2. `ai.service.ts`의 `recipeData` 데드코드 완전 제거 (1시간)
> 3. `getUserMedicines` select 경량화 (30분)
>
> 이 세 가지만으로도 **보안면적 축소 + 토큰 절약 + 메모리 절약**의 즉각적 효과가 있습니다.

사용자 확인이 필요한 사항:
1. 레거시 모듈(lounge, stats) 제거를 바로 진행할까요?
2. Plan A의 백엔드 레시피 제거를 우선 실행할까요?
3. DB 스키마 정규화(food_disease_rules 분리 등)의 시점을 언제로 잡을까요?
