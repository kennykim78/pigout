# PigOut 분석 시스템 캐싱/최적화 개선 계획 (v2 - 피드백 반영)

## 현황 분석

현재 PigOut의 음식/약물 분석 시스템은 3계층 구조로 작동하고 있습니다:

### 현재 아키텍처 요약

```mermaid
flowchart TD
    A[사용자 요청] --> B{분석 유형}
    B --> C[음식 퀵분석 - Result01]
    B --> D[음식 상세분석 - Result02]
    B --> E[약물 상세 분석]
    
    C --> C1{food_rules DB 매칭?}
    C1 -->|Yes| C2[규칙 기반 분석 - AI 미호출 ✅]
    C1 -->|No| C3{analysis_cache 히트?}
    C3 -->|Yes| C4[캐시 반환 ✅]
    C3 -->|No| C5["🔴 Gemini AI 호출 (quickAIAnalysis)"]
    
    D --> D1{analysis_cache 히트?}
    D1 -->|Yes| D2[캐시 반환 ✅]
    D1 -->|No| D3["🔴 e약은요 API × N약물"]
    D3 --> D4["🔴 영양성분 API"]
    D4 --> D5["🔴 Gemini AI 호출 (generateUIOptimizedAnalysis)"]
    
    E --> E1["🔴 Gemini AI 호출 (analyzeAllDrugInteractions)"]
    
    style C5 fill:#ff6b6b
    style D3 fill:#ff6b6b
    style D4 fill:#ff6b6b
    style D5 fill:#ff6b6b
    style E1 fill:#ff6b6b
    style C2 fill:#51cf66
    style C4 fill:#51cf66
    style D2 fill:#51cf66
```

---

## 🔍 발견된 핵심 문제점

### 문제 1: 동일 사용자의 중복 AI 호출
> **심각도: 높음** | **토큰 낭비 예상: 60-70%**

| 시나리오 | 현재 동작 | 문제점 |
|---------|----------|--------|
| 같은 음식 퀵분석 → 상세분석 | 퀵분석 캐시 키 ≠ 상세분석 캐시 키 → **AI 2회 호출** | 퀵분석 결과를 상세분석이 전혀 재활용하지 않음 |
| 같은 사용자가 같은 약물 조합으로 다른 음식 분석 | 매번 e약은요 API + 약물정보 조회 반복 | 약물정보는 변하지 않으므로 사용자별 캐싱 가능 |
| 약물 상세 분석 반복 | **캐시가 전혀 없음** → 매번 `analyzeAllDrugInteractions` AI 호출 | `medicine.service.ts`에 캐시 로직 부재 |
| 다른 사용자, 같은 질병+음식 | 캐시 키에 약물 포함 → 약물이 다르면 캐시 미스 | 음식-질병 분석은 약물과 독립적으로 캐싱 가능 |

### 문제 2: food-rules.ts 하드코딩 데이터 활용도 저조

> **심각도: 중간**

- `food-rules.ts`에 **~120가지 음식**이 하드코딩되어 있으나, 실제로는 **Supabase `food_rules` DB 테이블**에서 조회하고 있음
- `SAFE_FOODS` 객체(하드코딩)와 DB의 `food_rules` 테이블이 **이중 관리** 상태
- `normalizeFoodName()` 매핑 테이블이 매우 제한적 (약 20개 매핑만 존재)
- `getRuleBasedAnalysis()` 함수는 하드코딩 데이터 사용 vs `getFoodRule()`은 DB 사용 → **두 경로가 혼재**
- `DISEASE_CAUTIONS`, `DRUG_FOOD_INTERACTIONS` 등 규칙도 하드코딩 → DB에 통합되지 않음
- ✅ **확인됨:** 이전에 DB 동기화는 되었으나, 최근 UX/기능/데이터 구조 변경으로 **불일치 데이터 다수 존재**

### 문제 3: 글로벌 캐시(타 사용자 공유) 미활용

> **심각도: 중간-높음**

- `section_cache` 테이블은 설계는 되어 있으나 **실제 사용 코드가 거의 없음**
- `analysis_cache`의 캐시 키에 `약물 목록`이 포함되어 있어 → **같은 음식+질병이라도 약물이 다르면 캐시 미스**
- 영양정보, 음식 기본 분석 등 **약물과 무관한 부분**도 전체 캐시의 일부로만 관리됨

### 문제 4: 캐시 무효화 로직 부재 🆕

> **심각도: 높음**

- ✅ **확인됨:** 약물 추가/삭제 시 관련 캐시를 삭제하는 무효화 로직이 **전혀 없음**
- 사용자가 약을 추가한 뒤 같은 음식을 분석하면 이전 캐시(약물 미반영)가 반환될 수 있음
- 약물 분석 캐시도 약 목록 변경 시 반드시 무효화 필요

### 문제 5: 불필요한 API/데이터 전송

> **심각도: 낮음-중간**

- 상세 분석 시 `healthyRecipes`, `recipeData`는 이미 비활성화되었지만 잔존 코드가 남아있음
- `supplementalPublicData` 전체가 `detailedAnalysis.publicDatasets`에 포함되어 무거운 응답 전송
- 키워드 분류(`classifyKeyword`)에서 매번 AI 호출 → 폴백 규칙이 있으므로 AI 호출 불필요한 경우 다수

---

## 📋 확정된 개선 사항

### Phase 1: 약물 분석 캐싱 도입 + 캐시 무효화 설계 ⭐ 최우선

> [!IMPORTANT]
> 약물 상세 분석(`analyzeAllDrugInteractions`)은 **현재 캐싱이 전혀 없어** 동일 약물 조합 분석 시 매번 AI를 호출합니다. 이것이 가장 큰 토큰 낭비 원인입니다.

#### [MODIFY] [medicine.service.ts](file:///c:/kenny_work/260224_pigout_ko/backend/src/medicine/medicine.service.ts)

**1A: 약물 분석 캐시 레이어 추가**
- `analyzeAllMedicineInteractions()` 메서드 진입 시 캐시 먼저 확인
- 캐시 키: `약물이름 조합(정렬) + 연령대 + 성별`의 MD5 해시
- 기존 `saveMedicineSectionCache()` / `getMedicineSectionCache()` 메서드 활용
- 스트리밍 분석(`analyze-all-stream`)에도 동일하게 캐시 적용
- TTL: **180일** (6개월)

**1B: 캐시 무효화 로직 신규 설계** 🆕
- 약물 추가(`addMedicineFromSearch`) 완료 시 → 해당 사용자의 관련 캐시 삭제
- 약물 삭제(`deleteMedicineRecord`) 완료 시 → 해당 사용자의 관련 캐시 삭제
- 약물 비활성화(`updateMedicineRecord` is_active=false) 시 → 해당 사용자의 관련 캐시 삭제

#### [MODIFY] [supabase.service.ts](file:///c:/kenny_work/260224_pigout_ko/backend/src/supabase/supabase.service.ts)

**캐시 무효화 메서드 추가:**

```typescript
/**
 * 사용자의 약물 변경 시 관련 캐시 무효화
 * - analysis_cache: 해당 사용자의 약물 포함 캐시 삭제
 * - section_cache: 약물 관련 섹션 캐시 삭제
 */
async invalidateMedicineRelatedCache(userId: string): Promise<void>

/**
 * 특정 약물 조합의 캐시 무효화
 */  
async invalidateMedicineSectionCaches(medicineNames: string[]): Promise<void>

/**
 * 사용자의 음식 분석 캐시 중 약물 포함 건 무효화
 */
async invalidateUserFoodCaches(userId: string): Promise<void>
```

**무효화 플로우:**

```mermaid
sequenceDiagram
    participant U as 사용자
    participant M as MedicineService
    participant C as SupabaseService (Cache)
    
    U->>M: 약 추가/삭제
    M->>M: DB 변경 처리
    M->>C: invalidateMedicineRelatedCache(userId)
    C->>C: analysis_cache에서 해당 사용자 약물 포함 캐시 삭제
    C->>C: section_cache에서 약물 관련 섹션 캐시 삭제
    M-->>U: 완료 응답
    
    Note over U,C: 다음 분석 요청 시 새로운 약물 조합으로 AI 재호출
```

**예상 효과:** 약물 분석 AI 호출 **80-90% 감소**, 데이터 정합성 보장

---

### Phase 2: 분석 계층 분리 캐싱

> [!IMPORTANT]
> 음식 분석 결과를 "약물 독립 부분"과 "약물 의존 부분"으로 분리하여 재활용률을 극대화합니다.

#### [MODIFY] [food.service.ts](file:///c:/kenny_work/260224_pigout_ko/backend/src/food/food.service.ts)

**2A: 퀵분석 → 상세분석 결과 승계**
- 상세분석(`analyzeFoodByText`) 시 해당 음식의 퀵분석 캐시를 먼저 조회
- 퀵분석에서 이미 계산한 `score`, `briefSummary` 등을 상세분석의 기반으로 활용
- 상세분석은 추가적인 약물 상호작용 + 영양 상세정보만 AI에 요청 (차분 분석)

**2B: 섹션별 글로벌 캐싱 활성화**
- 기존 `section_cache` 테이블 + `getSectionCache()` / `saveSectionCache()` 메서드 활용
- 상세분석 흐름에 섹션 캐시 체크 삽입:

| 섹션 | 캐시 키 구성 | 공유 범위 | TTL |
|------|------------|----------|-----|
| `nutrition` | 음식명 | 모든 사용자 | 180일 |
| `pros_cons` | 음식명 + 질병 | 같은 질병 사용자 | 180일 |
| `drug_interactions` | 음식명 + 약물조합 | 같은 약물 사용자 | 180일 |
| `timing_guide` | 음식명 + 약물조합 | 같은 약물 사용자 | 180일 |
| `summary` | 음식명 + 질병 + 약물 + 나이/성별 | 동일 프로필 | 180일 |

**예상 효과:** 음식 상세 분석 AI 호출 **50-70% 감소**

---

### Phase 3: food-rules DB 전체 재설정 + 하드코딩 제거 🆕

> [!CAUTION]
> 사용자 확정: `food-rules.ts` 하드코딩 데이터를 **완전 제거**하고 **DB만 사용**합니다.
> 추후 관리자 페이지에서 JSON/CSV 업로드로 관리 예정입니다.

#### [MODIFY] [food-rules.ts](file:///c:/kenny_work/260224_pigout_ko/backend/src/food/food-rules.ts)

**현재 1,680줄 → 목표 ~100줄 (유틸리티 함수만 유지)**

- `SAFE_FOODS` 객체 **완전 삭제** (DB `food_rules` 테이블로 완전 이관)
- `DISEASE_CAUTIONS` 객체 삭제 → DB `food_rules.disease_analysis` 필드로 통합
- `DRUG_FOOD_INTERACTIONS` 객체 삭제 → DB에 별도 테이블 또는 food_rules 확장
- `getRuleBasedAnalysis()` 삭제 → `supabaseService.getFoodRule()` 경로로 통일
- **유지하는 함수**: `normalizeFoodName()`, `compressAnalysisForResult01()`
- `normalizeFoodName()` 매핑도 DB(`food_rules.synonyms` 필드) 기반으로 전환

#### [NEW] `backend/src/scripts/regenerate-food-rules.ts`

- 현재 하드코딩 데이터 + 최신 UX/데이터 구조를 반영한 **전체 재생성 스크립트**
- 기존 DB `food_rules` 테이블 데이터를 백업 후 재설정
- 각 음식별 필수 필드:
  - `food_name`, `synonyms[]`, `base_score`
  - `summary`, `pros` (배열), `cons` (배열), `expert_advice`
  - `nutrients` (숫자형: `{calories, protein, carbs, fat, fiber, sodium, potassium, sugar}`)
  - `disease_analysis` (10개 질병별 `{scoreModifier, risk, reason}`)
  - `serving_size`, `timing_guide`, `image_url`

#### [NEW] `backend/data/food_rules_v2.json`

- 최신 구조에 맞는 120+개 음식 규칙 데이터 (JSON)
- 추후 관리자 페이지 CSV/JSON 업로드 기능의 기반

**예상 효과:** 규칙 히트율 향상으로 AI 호출 **20-30% 추가 감소**, 유지보수성 대폭 향상

---

### Phase 4: 인메모리 캐시 & API 최적화

#### [MODIFY] [food.service.ts](file:///c:/kenny_work/260224_pigout_ko/backend/src/food/food.service.ts)

**4A: 사용자별 약물정보 인메모리 캐시**
- 같은 사용자의 연속 분석 시 DB에서 약물 목록을 반복 조회하지 않도록 5분 TTL 인메모리 캐시
- `Map<userId, {medicines, enhancedInfo, timestamp}>`

**4B: e약은요 API 결과 캐시 강화**
- 상세분석 시 각 약물별 `getMedicineInfo()` 호출 전 `medicine_detail_cache` 테이블 먼저 조회
- 이미 `processBackgroundAnalysis`에서 저장하는 캐시를 `food.service.ts`에서도 활용

#### [MODIFY] [medicine.service.ts](file:///c:/kenny_work/260224_pigout_ko/backend/src/medicine/medicine.service.ts)

**4C: 키워드 분류 캐시**
- `classifyKeyword()` 결과를 인메모리 `Map` 캐시 (동일 키워드 반복 분류 방지)
- 규칙 기반 폴백(`classifyKeywordFallback`)이 `confidence ≥ 0.7`이면 → AI 호출 스킵

---

### Phase 5: 응답 데이터 경량화

#### [MODIFY] [food.service.ts](file:///c:/kenny_work/260224_pigout_ko/backend/src/food/food.service.ts)

- `detailedAnalysis.publicDatasets` → 클라이언트에 전송하지 않음 (내부 처리용)
- `apiUsage` 통계 → 디버그 모드에서만 포함
- 레시피 관련 잔존 코드 정리 (`recipeData`, `healthyRecipes`, `recipeApiSuccess` 등)
- 미사용 변수/데드코드 제거

---

### Phase 6: 캐시 TTL 통일 (180일) 🆕

> [!NOTE]
> 사용자 확정: 캐시 TTL을 기존 30일에서 **180일(6개월)**로 통일합니다.

#### [MODIFY] [supabase.service.ts](file:///c:/kenny_work/260224_pigout_ko/backend/src/supabase/supabase.service.ts)

- `saveCachedAnalysis()`: `expiresAt.setDate(+30)` → `expiresAt.setDate(+180)`
- `saveSectionCache()`: `expiresAt.setDate(+90)` → `expiresAt.setDate(+180)`
- `saveMedicineSectionCache()`: `expiresAt.setDate(+90)` → `expiresAt.setDate(+180)`
- 모든 캐시 TTL을 180일로 통일

---

## 📊 개선된 아키텍처 (목표)

```mermaid
flowchart TD
    A[사용자 요청] --> B{분석 유형}
    
    B --> C[음식 퀵분석]
    C --> C1{food_rules DB 매칭?}
    C1 -->|Yes| C2["✅ 규칙 기반 (AI 0회)"]
    C1 -->|No| C3{analysis_cache 히트?}
    C3 -->|Yes| C4["✅ 캐시 반환 (AI 0회)"]
    C3 -->|No| C5["AI 호출 1회 + 캐시 저장"]
    
    B --> D[음식 상세분석]
    D --> D0{"🆕 퀵분석 결과 있음?"}
    D0 -->|Yes| D0A["score/summary 승계"]
    D0 -->|No| D0B[새로 계산]
    D0A --> D1
    D0B --> D1
    D1{"🆕 섹션별 캐시 조합"}
    D1 --> D1A{"nutrition 캐시?"}
    D1A -->|Hit| D1B["✅ 영양 캐시 사용"]
    D1A -->|Miss| D1C["API/AI 조회 → 캐시 저장"]
    D1 --> D1D{"drug_interactions 캐시?"}
    D1D -->|Hit| D1E["✅ 상호작용 캐시 사용"]
    D1D -->|Miss| D1F["AI 분석 → 캐시 저장"]
    
    B --> E[약물 상세 분석]
    E --> E0{"🆕 medicine_section_cache 히트?"}
    E0 -->|Yes| E1["✅ 캐시 반환 (AI 0회)"]
    E0 -->|No| E2["AI 호출 1회 + 캐시 저장"]
    
    F["🆕 약물 변경 이벤트"] --> G["캐시 무효화"]
    G --> G1["analysis_cache 삭제"]
    G --> G2["section_cache 삭제"]
    G --> G3["medicine_section_cache 삭제"]
    
    style C2 fill:#51cf66
    style C4 fill:#51cf66
    style D1B fill:#51cf66
    style D1E fill:#51cf66
    style E1 fill:#51cf66
    style G fill:#ffa94d
```

---

## 📊 예상 개선 효과 종합

| 항목 | 현재 | 개선 후 | 절감률 |
|------|------|---------|--------|
| 약물 분석 AI 호출 | 매번 호출 | 캐시 후 재사용 (180일) | **~85%** |
| 음식 상세분석 AI 호출 | 대부분 호출 | 섹션 캐시 + 퀵분석 승계 | **~60%** |
| 음식 퀵분석 AI 호출 | 규칙 미매칭 시 호출 | food_rules DB 확장 + 재설정 | **~30%** |
| e약은요 API 호출 | 분석마다 N약물 × 호출 | medicine_detail_cache 활용 | **~90%** |
| 응답 크기 | 대형 JSON | 경량화 (publicDatasets 제거) | **~40%** |
| food-rules.ts 코드량 | 1,680줄 | ~100줄 (유틸리티만) | **~94%** |
| **총 Gemini 토큰 사용량** | 기준값 | | **~60-70% 절감** |

---

## 🔧 구현 우선순위

| 순서 | Phase | 작업 | 난이도 | 효과 | 예상 시간 |
|------|-------|------|--------|------|-----------|
| 1 | Phase 1 | 약물 분석 캐싱 + 캐시 무효화 | 중 | 🔥🔥🔥 | 3-4시간 |
| 2 | Phase 6 | 캐시 TTL 180일 통일 | 낮 | 🔥 | 30분 |
| 3 | Phase 2B | 섹션별 글로벌 캐싱 활성화 | 중 | 🔥🔥🔥 | 3-4시간 |
| 4 | Phase 2A | 퀵→상세 결과 승계 | 중 | 🔥🔥 | 2시간 |
| 5 | Phase 3 | food-rules DB 전체 재설정 + 하드코딩 제거 | 높 | 🔥🔥 | 4-5시간 |
| 6 | Phase 4 | 인메모리 캐시 + API 최적화 | 낮 | 🔥 | 1-2시간 |
| 7 | Phase 5 | 응답 경량화 + 데드코드 정리 | 낮 | 🔥 | 1시간 |

**총 예상 소요 시간: 14-18시간**

---

## ✅ 확정된 결정 사항 (사용자 피드백 반영)

| 항목 | 결정 |
|------|------|
| 캐시 무효화 | 약물 추가/삭제/비활성화 시 관련 캐시 즉시 삭제 로직 **신규 설계** |
| 캐시 TTL | 30일/90일 혼재 → **180일(6개월)로 통일** |
| food_rules 관리 | `food-rules.ts` 하드코딩 **완전 제거** → **DB(`food_rules` 테이블)만 사용** |
| food_rules 현황 | 기존 DB 동기화 되었으나 **불일치 다수** → **전체 재설정** 진행 |
| 향후 관리 방식 | **관리자 페이지**에서 JSON/CSV 업로드로 식품 규칙 관리 (추후 구현) |

---

## 검증 계획

### 자동화 테스트
1. 동일 음식+동일 사용자로 퀵분석 → 상세분석 연속 호출 → AI 호출 횟수 로그 확인
2. 동일 약물 조합으로 약물 분석 2회 호출 → 2회째에 캐시 히트 확인
3. 다른 사용자, 같은 질병+음식으로 분석 → 섹션 캐시 공유 확인
4. 🆕 약물 추가 후 음식 분석 → 이전 캐시 무효화 + 새 분석 실행 확인
5. 🆕 `food_rules` DB 조회로 기존 하드코딩 경로 대체 확인

### 수동 검증
- Supabase 대시보드에서 `analysis_cache`, `section_cache` 테이블의 히트 카운트 모니터링
- 백엔드 로그에서 `[Cache]`, `[SectionCache]`, `[MedicineSectionCache]` 로그 확인
- Gemini API 사용량 대시보드에서 토큰 사용 추이 비교 (변경 전/후)
- 🆕 약물 추가/삭제 후 `[CacheInvalidation]` 로그 확인
