# 약물 분석 시스템 성능 최적화 기획서 v2.0

> **문서 버전:** v2.0  
> **작성일:** 2026-04-23  
> **작성자:** OpenClaw 5-Agent Pipeline (@pm-lead)  
> **선행 문서:** `medicine_analysis_restructure_plan.md` (v2.0 개편 구축 기획서)

---

## 1. 개요

이전의 "약물 분석 시스템 개편 구축 기획서(v2.0)"에서 3단계 분석 워크플로우(신규 약 단독 → 기존 약 로드 → 비교 분석)와 약품명 기반 글로벌 캐싱을 설계했습니다. 해당 구조는 이미 백엔드에 반영 완료된 상태입니다.

그러나 실제 운영 로그를 분석한 결과, **구조적 비효율**이 여전히 30초 타임아웃 에러의 근본 원인으로 작용하고 있습니다. 본 기획서는 코드 레벨의 구체적인 병목 지점을 식별하고, 각각에 대한 수정 방안을 정의합니다.

---

## 2. 병목 지점 분석 (코드 기반)

### 2.1. SSE 페이로드 비대화 — `analyzedInfo` 원문 포함 문제

**파일:** `medicine.service.ts` L2610~L2623 (스트리밍), L1731~L1741 (비스트리밍)

```typescript
// 현재 코드 (L2617~L2623)
const finalResult = {
  medicines: medicines.map((m, idx) => ({
    id: m.id, name: m.name, dosage: m.dosage, frequency: m.frequency,
    analyzedInfo: analyzedMedicineInfo[idx], // ❌ 거대 원문 텍스트 전부 포함
  })),
  analysis: { ...analysisResult, interactions },
};
```

`buildAnalyzedMedicineInfo` (L2275~L2318)가 생성하는 `analyzedInfo`는 약물당 **6개 필드**(efficacy, usage, sideEffects, precautions, interactions, storageMethod)에 각각 100~200자의 식약처 원문을 포함합니다.

**프론트엔드 사용 현황 (`MedicineAnalysis.jsx`):**
- L363~L385: 약물 칩(Chip) 렌더링 → `med.name`만 사용
- L388~L458: 신규 약 리포트/상호작용 → `aData.newDrugAnalysis`, `aData.crossInteractions`만 사용
- L460~L710: 레이더/가이드/요약 → `aData.overallSafety`, `aData.actionGuide`, `aData.summary` 등만 사용

**결론:** `analyzedInfo` 전체가 프론트엔드에서 **단 한 번도 렌더링되지 않음**. 제거 시 페이로드 약 60~80% 감소 예상.

---

### 2.2. AI 프롬프트 입력 토큰 과다

**파일:** `medicine.service.ts` L2320, `gemini.client.ts` L1988

```typescript
// L2320: drugDetails를 AI에 전달
const drugDetails = medicines.map(buildDrugDetail);

// gemini.client.ts L1988: drugDetails를 JSON.stringify로 프롬프트에 삽입
**약물 정보 (핵심 기능 요약본):**
${JSON.stringify(drugDetails, null, 2)}
```

`buildDrugDetail` (L2240~L2273)은 약물당 `summary.efficacy` (150자), `summary.precautions` (150자), `summary.interactions` (150자) = **약 450자/약물**을 생성합니다.

약물 7개 기준: `7 × 450자 × 2바이트 ≈ 6,300자` → JSON 래핑 포함 시 **약 8,000~10,000 토큰**이 프롬프트 입력에 투입됩니다. 여기에 프롬프트 템플릿 자체(L1950~L2082)가 약 2,000토큰이므로, 총 **12,000토큰** 이상이 입력으로 소모됩니다.

**개선 방향:** 
- 각 필드를 150자 → 50자로 축소
- 기존 약물은 `name` + `class`(약물 분류) 정도만 제공하고 상세는 생략

---

### 2.3. 프론트엔드 `getMyMedicines` 중복 호출

**호출 지점 (총 6곳):**

| 파일 | 라인 | 호출 시점 |
|------|------|-----------|
| `Main.jsx` | L78 | 메인 페이지 마운트 |
| `Medicine.jsx` | L81 | 약물 탭 마운트 |
| `MedicineAdd.jsx` | L82, L148 | 마운트 + 약 추가 후 |
| `SelectOption.jsx` | L29 | 설정 마운트 |
| `Settings.jsx` | L37 | 설정 마운트 |

사용자가 메인 → 약물탭 → 약 추가 순서로 이동하면 **동일 API가 최소 3~4회** 호출됩니다.

---

### 2.4. 섹션 캐시 5회 병렬 조회 오버헤드

**파일:** `medicine.service.ts` L2336~L2373

```typescript
const [cachedSafety, cachedInteractions, cachedGuide, cachedAlternatives, cachedSummary] 
  = await Promise.all([
    this.supabaseService.getMedicineSectionCache("safety", ...),
    this.supabaseService.getMedicineSectionCache("interactions", ...),
    this.supabaseService.getMedicineSectionCache("guide", ...),
    this.supabaseService.getMedicineSectionCache("alternatives", ...),
    this.supabaseService.getMedicineSectionCache("summary", ...),
  ]);
```

Full 캐시(L2190~L2200)가 미스인 경우, 섹션 캐시 5개를 **각각 별도 쿼리**로 조회합니다. 하나라도 미스이면 전체 AI 분석을 다시 수행하므로, 섹션 캐시의 실질적 히트율이 매우 낮습니다.

---

## 3. 상세 개선 방안

### 3.1. SSE 페이로드 경량화

**수정 파일:** `medicine.service.ts`

**Before (L2617~L2623):**
```typescript
medicines: medicines.map((m, idx) => ({
  id: m.id, name: m.name, dosage: m.dosage, frequency: m.frequency,
  analyzedInfo: analyzedMedicineInfo[idx],
})),
```

**After:**
```typescript
medicines: medicines.map((m) => ({
  id: m.id,
  name: m.name,
})),
```

동일하게 비스트리밍 메서드(L1734~L1741)와 섹션 캐시 결과(L2408~L2414)에서도 `analyzedInfo` 제거.

**영향 범위:** `MedicineAnalysis.jsx`의 `displayMedicines`(L301~L303)에서 `med.name`만 사용하므로 UI 영향 없음.

---

### 3.2. AI 프롬프트 입력 압축

**수정 파일:** `medicine.service.ts` 내 `buildDrugDetail` (L2240~L2273)

**Before:**
```typescript
summary: {
  efficacy: aiInfo.efficacy || qrData.efcyQesitm?.substring(0, 150) || "정보 없음",
  precautions: aiInfo.precautions || qrData.atpnWarnQesitm?.substring(0, 150) || ...,
  interactions: aiInfo.interactions || qrData.intrcQesitm?.substring(0, 150) || ...,
}
```

**After:**
```typescript
summary: {
  efficacy: (aiInfo.efficacy || qrData.efcyQesitm || "")
    .replace(/\s+/g, ' ').substring(0, 60) || "정보 없음",
  precautions: (aiInfo.precautions || qrData.atpnWarnQesitm || "")
    .replace(/\s+/g, ' ').substring(0, 60) || "정보 없음",
  interactions: (aiInfo.interactions || qrData.intrcQesitm || "")
    .replace(/\s+/g, ' ').substring(0, 60) || "정보 없음",
}
```

**추가 최적화 — Delta 분석 시 기존 약물 정보 최소화:**

`gemini.client.ts` L1988에서 `JSON.stringify(drugDetails)` 대신:
```typescript
// 기존 약은 이름만, 신규 약만 상세 정보 포함
const compactDrugDetails = drugDetails.map(d => {
  const isNew = newDrugNames.includes(d.name);
  return isNew ? d : { name: d.name, summary: "기존 복용약" };
});
```

**기대 효과:** 약물 7개 기준 입력 토큰 12,000 → 약 4,000~5,000 (60% 절감)

---

### 3.3. 프론트엔드 약물 목록 전역 캐싱

**현재 구조:** 각 페이지 컴포넌트의 `useEffect` 안에서 독립적으로 `getMyMedicines()` 호출.

**개선 방안 — 간단한 인메모리 캐시 적용:**

**수정 파일:** `src/services/api.ts`

```typescript
// api.ts에 모듈 레벨 캐시 추가
let _medicineCache: { data: any; timestamp: number } | null = null;
const CACHE_TTL = 30_000; // 30초

export const getMyMedicines = async (activeOnly = true) => {
  if (_medicineCache && Date.now() - _medicineCache.timestamp < CACHE_TTL) {
    return _medicineCache.data;
  }
  const response = await apiClient.get("/medicine/my-list", {
    params: { active: activeOnly },
  });
  _medicineCache = { data: response.data, timestamp: Date.now() };
  return response.data;
};

// 약 추가/삭제 시 캐시 무효화
export const invalidateMedicineCache = () => { _medicineCache = null; };
```

`addMedicine`, `deleteMedicine`, `updateMedicine` 함수 내부에서 `invalidateMedicineCache()` 호출 추가.

**기대 효과:** 페이지 이동 시 API 호출 3~4회 → 1회로 감소.

---

### 3.4. 섹션 캐시 조회 단순화 (선택사항)

현재 5개 섹션을 개별 쿼리하는 대신, Full 캐시 미스 시 즉시 AI 분석으로 진행하는 것이 더 효율적일 수 있습니다. 섹션 캐시는 부분 히트의 가치가 낮기 때문입니다.

**옵션 A (보수적):** 섹션 캐시 유지하되, `Promise.all` 5개 → 단일 쿼리로 통합
```sql
SELECT * FROM medicine_section_cache 
WHERE cache_key IN ($1, $2, $3, $4, $5)
```

**옵션 B (과감):** 섹션 캐시 로직 제거, Full 캐시만 사용. 코드 복잡도 대폭 감소.

---

## 4. 수정 파일 매트릭스

| 우선순위 | 파일 | 수정 라인 | 작업 내용 | 난이도 |
|----------|------|-----------|-----------|--------|
| **P0** | `medicine.service.ts` | L2617~L2623, L1734~L1741, L2408~L2414 | `analyzedInfo` 제거 | 낮음 |
| **P0** | `medicine.service.ts` | L2240~L2273 (buildDrugDetail) | substring 150→60, 공백 제거 | 낮음 |
| **P1** | `src/services/api.ts` | L280~L285 | 인메모리 캐시 + invalidation 추가 | 낮음 |
| **P1** | `src/services/api.ts` | addMedicine/deleteMedicine 함수 | `invalidateMedicineCache()` 호출 | 낮음 |
| **P2** | `gemini.client.ts` | L1988 부근 | Delta 분석 시 기존 약 정보 최소화 | 중간 |
| **P3** | `medicine.service.ts` | L2336~L2373 | 섹션 캐시 통합 또는 제거 | 중간 |

---

## 5. 단계별 구현 계획

### Phase 1: 즉시 적용 — 페이로드 & 프롬프트 다이어트 (P0)
- `analyzedInfo` SSE 응답에서 제거 (3곳)
- `buildDrugDetail` 문자열 길이 축소 (150→60)
- **소요 시간:** 약 30분
- **기대 효과:** SSE 전송량 60~80% 감소, AI 분석 시간 30~40% 단축

### Phase 2: 프론트엔드 API 최적화 (P1)
- `api.ts`에 인메모리 캐시 레이어 추가
- 약물 CUD 함수에 캐시 무효화 연결
- **소요 시간:** 약 30분
- **기대 효과:** 서버 요청 수 50% 이상 감소

### Phase 3: AI 프롬프트 고도화 (P2)
- Delta 분석 모드에서 기존 약물 정보를 이름만으로 축소
- `gemini.client.ts`의 프롬프트 조건부 분기
- **소요 시간:** 약 1시간
- **기대 효과:** 입력 토큰 60% 절감, 30초 타임아웃 완전 해소

### Phase 4: 캐시 아키텍처 정리 (P3, 선택)
- 섹션 캐시 전략 재검토 및 단순화
- **소요 시간:** 약 1~2시간

---

## 6. 성공 지표

| 지표 | 현재 | 목표 |
|------|------|------|
| SSE 스트림 결과 페이로드 크기 | ~15KB (약물 5개 기준) | ~3KB |
| AI 분석 응답 시간 | 20~35초 (타임아웃 발생) | 8~15초 |
| 프론트엔드 `my-list` API 호출 횟수/세션 | 3~5회 | 1~2회 |
| 30초 타임아웃 에러 발생률 | ~30% (약물 5개 이상) | 0% |

---
**작성자:** OpenClaw 5-Agent Pipeline (@pm-lead)
