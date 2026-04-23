# 약물 분석 시스템 개편 구축 기획서

> **문서 버전:** v2.0  
> **작성일:** 2026-04-23  
> **작성자:** OpenClaw 5-Agent Pipeline (@pm-lead)

---

## 1. 개요

현재 약물 분석 시스템은 사용자가 약품을 추가하거나 분석을 요청할 때마다 AI(Gemini)에 매번 전체 데이터를 전송하여 재분석을 수행하는 구조적 한계가 있습니다.

**핵심 문제 2가지:**
1. **캐시 활용 불완전** — 동일 약품 조합에 대해 매번 AI를 호출하여 비용·시간 낭비
2. **분석 희석(Analysis Dilution)** — 기존 복용약 + 신규 약을 하나로 묶어 분석하여 신규 약품의 핵심 정보가 묻힘

---

## 2. 주요 개선 목표

| # | 목표 | 설명 |
|---|------|------|
| 1 | **글로벌 캐싱 강화** | 나이·성별·약품 조합이 동일하면 캐시 결과 즉시 반환, AI 호출 차단 |
| 2 | **분석 워크플로우 분리** | 신규 약 단독 분석 → 기존 약과의 상호작용 비교 분석 (2단계) |
| 3 | **분석 편향성 해소** | 프롬프트 및 데이터 분리로 신규 약품이 묻히지 않도록 구조 개선 |
| 4 | **기존 데이터 재활용** | 기존 복용약의 캐시된 분석 데이터를 신규 분석의 컨텍스트로 활용 |

---

## 3. 현재 코드 구조 및 문제점 상세 분석

### 3.1. 프론트엔드 데이터 흐름 (현재)

```
[카메라 촬영] → MedicineConfirm.jsx → MedicineQuickResult.jsx → MedicineAnalysis.jsx
```

#### 문제점 1: `MedicineQuickResult.jsx` (L78-L101) — 신규/기존 약 통합

```javascript
// 현재 코드 (L78-L101)
const allMedicinesForAnalysis = (() => {
  const merged = [];
  const seenNames = new Set();
  const pushIfUnique = (entry) => { ... };
  verifiedList.forEach(pushIfUnique);        // 신규 약
  (currentMedicines || []).forEach(pushIfUnique);  // 기존 약
  return merged;  // ← 구분 없이 하나의 배열로 합침!
})();
```

#### 문제점 2: `MedicineQuickResult.jsx` (L158-L168) — 상세분석 이동

```javascript
// 현재 코드 (L161-L168)
navigate("/medicine/analysis", {
  state: {
    medicines: allMedicinesForAnalysis,  // ← 통합 배열 전달!
    useStreaming: !analysisData?.detailedAnalysis,
  },
});
```

**→ 결과:** `MedicineAnalysis.jsx`는 전체 약물 리스트를 받아 백엔드에 전송. 신규 약이 어떤 것인지 알 수 없음.

---

### 3.2. 백엔드 API 및 서비스 레이어 (현재)

#### 컨트롤러: `medicine.controller.ts` (L208-L265)

```typescript
// POST /api/medicine/analyze-all-stream (L208)
@Post("analyze-all-stream")
async analyzeAllMedicinesStream(
  @Body() body: {
    age?: number;
    gender?: string;
    diseases?: string[];
    medicineNames?: string[];  // ← 단일 배열만 수용!
  },
  @Res() res: Response,
) { ... }
```

**→ 문제:** `medicineNames`가 단일 배열이므로 신규/기존 구분이 불가능.

#### 서비스: `medicine.service.ts` — 캐시 키 생성 (L1470-L1480)

```typescript
// 현재 캐시 키 구성 방식 (L1470-L1480)
const medicineIds = medicines.map((m) => m.id).sort().join(",");
const ageGroup = getAgeGroup(userProfile?.age);
const genderStr = userProfile?.gender || "none";
const diseasesStr = Array.isArray(userProfile?.diseases)
  ? userProfile.diseases.sort().join("|") || "none" : "none";
const cacheKey = `${medicineIds}_${ageGroup}_${genderStr}_${diseasesStr}`;
```

**→ 문제:** 캐시 키가 `medicine_ids` 기반 → 사용자의 `user_medicines` 테이블 ID에 종속. 동일 약품이라도 다른 사용자면 ID가 달라 캐시 미스 발생.

#### 서비스: `medicine.service.ts` — AI 분석 호출 (L2219-L2222)

```typescript
// 현재 AI 분석 호출 (L2219-L2222)
const analysisResult = await geminiClient.analyzeAllDrugInteractions(
  drugDetails,    // ← 전체 약물 목록을 구분 없이 전달
  userProfile,
);
```

**→ 문제:** AI가 모든 약물을 동등하게 취급 → 기존 3개 약의 이미 알려진 상호작용이 결과의 대부분을 차지하고 신규 1개 약의 영향은 무시됨.

---

### 3.3. 섹션별 캐시 시스템 (`supabase.service.ts`)

현재 5개 섹션별 캐시가 존재하나 **"전체 약물 조합" 단위로만 작동**:

| 섹션 | 캐시 키 구성 | 문제 |
|------|-------------|------|
| `safety` (L2304-L2319) | 약물 조합만 | 전체 조합 캐시만 존재, 신규 약 단독 캐시 없음 |
| `interactions` (L2322-L2340) | 약물 조합만 | 기존 약 간 상호작용이 이미 캐시됐어도 무시 |
| `guide` (L2342-L2355) | 약물 + 연령대 | 동일 |
| `alternatives` (L2357-L2373) | 약물 + 연령대 | 동일 |
| `summary` (L2376-L2392) | 약물 + 연령대 + 성별 | 동일 |

**→ 근본 문제:** 약물 1개가 추가되면 전체 조합이 바뀌어 기존 캐시 전부 미스 → 매번 전체 재분석.

---

## 4. 개편 설계 (Architecture Redesign)

### 4.1. 전체 흐름 변경 (Before vs After)

**변경 전:**
```
신규약 + 기존약 → [하나의 배열] → AI 전체 분석 → 결과
```

**변경 후:**
```
1) 신규약 단독 → 글로벌 캐시 조회 → 미스 시 AI 단독 분석 → 캐시 저장
2) 기존약 데이터 → 글로벌 캐시에서 기존 분석 결과 로드
3) 신규약 + 기존약 컨텍스트 → AI 상호작용 비교 분석 → 캐시 저장
4) 결과 합산 → 프론트엔드에 구분된 결과 전달
```

### 4.2. 캐시 키 설계 개선

**현재 문제:** `medicine_ids` (DB PK) 기반 → 사용자별 ID 달라 캐시 무효화

**변경:** 약품명(정규화) 기반 글로벌 캐시 키

```typescript
// 개선된 캐시 키 전략
// 단일 약품 캐시 키
const singleDrugCacheKey = hash(`single|${normalize(drugName)}|${ageGroup}|${gender}`);

// 기존약 간 상호작용 캐시 키 (이미 분석된 기존 약 조합)
const existingCacheKey = hash(`existing|${sortedExistingNames.join(",")}|${ageGroup}|${gender}`);

// 신규약 vs 기존약 상호작용 캐시 키
const deltaCacheKey = hash(`delta|${newDrugName}|vs|${sortedExistingNames.join(",")}|${ageGroup}|${gender}`);
```

### 4.3. 백엔드 API 변경 (`medicine.controller.ts`)

```typescript
// 변경 후: POST /api/medicine/analyze-all-stream
@Post("analyze-all-stream")
async analyzeAllMedicinesStream(
  @Body() body: {
    age?: number;
    gender?: string;
    diseases?: string[];
    existingMedicineNames?: string[];  // ✅ 기존 복용 약 목록
    newMedicineNames?: string[];       // ✅ 신규 분석 대상 약 목록
    medicineNames?: string[];          // 하위 호환 유지
  },
  @Res() res: Response,
) { ... }
```

### 4.4. 서비스 로직 변경 (`medicine.service.ts`)

#### 변경 후 분석 흐름 (3단계)

**Step 1 — 신규 약 단독 분석 (캐시 우선):**
```
각 newMedicine에 대해:
  → 글로벌 캐시 조회 (singleDrugCacheKey)
  → 히트: 캐시 데이터 사용
  → 미스: AI 단독 분석 → 글로벌 캐시 저장
```

**Step 2 — 기존 약 데이터 로드 (캐시 우선):**
```
기존 복용약 조합에 대해:
  → 글로벌 캐시 조회 (existingCacheKey)
  → 히트: 캐시 데이터 사용 (기존 약 간 상호작용 정보)
  → 미스: 별도 분석 또는 스킵 (이미 등록 시 분석 완료됨)
```

**Step 3 — 신규 vs 기존 상호작용 분석 (핵심):**
```
각 newMedicine + existingMedicines 조합에 대해:
  → 글로벌 캐시 조회 (deltaCacheKey)
  → 히트: 캐시 데이터 사용
  → 미스: AI 비교 분석 (프롬프트에 기존 약 컨텍스트 주입) → 캐시 저장
```

### 4.5. AI 프롬프트 개선 (`gemini.client.ts`)

**현재 프롬프트 (문제):**
> "다음 약물들의 상호작용을 분석하세요: [약A, 약B, 약C, 약D]"

**변경 후 프롬프트 (신규 약 포커스):**
> "환자가 현재 복용 중인 약: [약A, 약B, 약C]  
> 신규 추가 예정 약: [약D]  
> 
> **[약D]를 기준으로** 다음을 중점 분석하세요:
> 1. [약D] 단독 효능/부작용/주의사항
> 2. [약D]와 기존 복용약 각각의 상호작용 (병용금기, 감시필요, 시너지)
> 3. [약D] 추가 시 전체 복약 조합의 위험도 변화
> 4. [약D] 복용 시 권장사항 및 대안"

### 4.6. 프론트엔드 변경

#### `MedicineQuickResult.jsx` 변경

```javascript
// 변경 후 (L158-L168)
const handleDetailClick = () => {
  navigate("/medicine/analysis", {
    state: {
      newMedicines: verifiedList,              // ✅ 신규 약 분리
      existingMedicines: currentMedicines,     // ✅ 기존 약 분리
      inputImage,
      useStreaming: true,
    },
  });
};
```

#### `MedicineAnalysis.jsx` 변경

```javascript
// 변경 후: API 호출 시 분리된 데이터 전달
const payload = {
  existingMedicineNames: existingMedicines.map(m => m.name || m.itemName),
  newMedicineNames: newMedicines.map(m => m.apiMatch?.itemName || m.detectedName),
  age: userProfile?.age,
  gender: userProfile?.gender,
  diseases: userProfile?.diseases,
};
```

#### 결과 화면 UI 구조 개선

```
┌─────────────────────────────────┐
│  📋 신규 약품 분석 리포트         │  ← 신규 약 단독 정보
│  - 효능 / 부작용 / 주의사항       │
├─────────────────────────────────┤
│  ⚠️ 기존 복용약과의 상호작용      │  ← 핵심 비교 분석
│  - [약D] ↔ [약A]: 병용주의       │
│  - [약D] ↔ [약B]: 안전           │
│  - [약D] ↔ [약C]: 시너지 효과    │
├─────────────────────────────────┤
│  📊 전체 복약 안전도 평가         │  ← 종합 결과
│  - 총 안전 점수 / 권장사항        │
└─────────────────────────────────┘
```

---

## 5. 수정 대상 파일 목록

| 분류 | 파일 경로 | 수정 내용 |
|------|----------|----------|
| **Backend** | `medicine.controller.ts` (L208-L265) | API body에 `existingMedicineNames`, `newMedicineNames` 파라미터 추가 |
| **Backend** | `medicine.service.ts` (L1470-L1507) | 캐시 키를 약품명 기반으로 변경, 3단계 분석 로직 구현 |
| **Backend** | `medicine.service.ts` (L2040-L2420) | 스트리밍 분석 메서드에 분리 분석 로직 적용 |
| **Backend** | `gemini.client.ts` | `analyzeAllDrugInteractions` 프롬프트 개선 (신규/기존 구분 파라미터 추가) |
| **Backend** | `supabase.service.ts` (L554-L706) | 캐시 키 생성 로직 보강 (단일/델타/전체 3종 키 전략) |
| **Frontend** | `MedicineQuickResult.jsx` (L78-L101, L158-L168) | 통합 배열 제거, 분리 state 전달 |
| **Frontend** | `MedicineAnalysis.jsx` | API payload 변경, 결과 렌더링 구조 분리 |
| **Frontend** | `MedicineConfirm.jsx` (L93-L108) | navigate state에 신규/기존 구분 명시 |
| **DB** | Supabase `section_cache` | 필요 시 `analysis_type` 컬럼 추가 (single/delta/full) |

---

## 6. 단계별 구현 계획

### Phase 1: 글로벌 캐싱 고도화 (Backend/DB)
1. `supabase.service.ts`의 `generateMedicineSectionCacheKey` 함수에 3종 캐시 키 전략 구현 (`single`, `delta`, `full`)
2. `medicine.service.ts`의 캐시 조회 로직을 약품명 기반으로 리팩토링 (medicine_ids → medicine_names)
3. `medicine_analysis_cache` 테이블에 `analysis_type` 컬럼 추가

### Phase 2: 분석 로직 분리 및 프롬프트 고도화 (Backend/AI)
1. `medicine.controller.ts` DTO 수정: `existingMedicineNames[]`, `newMedicineNames[]` 수용
2. `medicine.service.ts`에 3단계 분석 흐름 구현 (신규 단독 → 기존 데이터 로드 → 상호작용 비교)
3. `gemini.client.ts` 프롬프트 템플릿 분리: 신규 약 포커스 프롬프트 작성
4. AI 응답 JSON 스키마에 `newDrugAnalysis`, `crossInteractions` 필드 추가

### Phase 3: 프론트엔드 연동 및 UI 개선
1. `MedicineQuickResult.jsx` — `allMedicinesForAnalysis` 통합 로직 제거, `handleDetailClick`에서 분리 전달
2. `MedicineAnalysis.jsx` — 변경된 API payload/응답에 맞춘 렌더링 로직 수정
3. 결과 화면에 "신규 약 리포트" / "상호작용 경고" / "종합 안전도" 3섹션 UI 구현

### Phase 4: QA 및 최적화
1. 엣지 케이스 테스트 (기존 약 0개, 신규 약 여러 개, 동일 약 중복 등)
2. 캐시 히트율 모니터링 및 성능 측정
3. 프롬프트 품질 튜닝 및 AI 응답 일관성 검증

---
**작성일자:** 2026-04-23  
**작성자:** OpenClaw 5-Agent Pipeline (@pm-lead)
