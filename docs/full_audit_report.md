# 🔍 피그아웃(체체크) 프로젝트 전체 감사 보고서

> **작성일:** 2026-05-06  
> **작성자:** @qa-reviewer  
> **대상:** 프론트엔드(src/) + 백엔드(backend/src/) 전체

---

## 요약 (Executive Summary)

| 분류 | 심각도 | 발견 건수 |
|------|--------|----------|
| 🔴 **오류/버그** | Critical | 4건 |
| 🟠 **UX 매칭 불일치** | Major | 5건 |
| 🟡 **DB 활용 미흡** | Moderate | 4건 |
| 🔵 **최적화/보완** | Low-Moderate | 6건 |
| **총계** | | **19건** |

---

## 🔴 1. 오류/버그 (Critical)

### 1.1 `medicineStore` 필드명 불일치 — 약 목록 표시 불가능 위험

**파일:** [medicineStore.ts](file:///c:/kenny_work/260224_pigout_ko/src/store/medicineStore.ts) vs [Medicine.jsx](file:///c:/kenny_work/260224_pigout_ko/src/pages/Medicine.jsx)

**문제:** `medicineStore.ts`의 인터페이스는 `medicine_name` (snake_case)를 사용하지만, 백엔드 `getMyMedicines()`는 `itemName` (camelCase)으로 반환합니다. `Medicine.jsx:507`에서 `med.itemName`을 직접 사용하므로 현재는 정상 동작하지만, `medicineStore.getMedicinesNames()` 메서드에서는 `m.medicine_name`을 참조하여 **항상 빈 배열을 반환**합니다.

```diff
// medicineStore.ts L93
- return activeMedicines.map((m) => m.medicine_name).filter(Boolean);
+ return activeMedicines.map((m) => (m as any).itemName || (m as any).name || m.medicine_name).filter(Boolean);
```

**영향:** `Main.jsx:297`에서 `useMedicineStore.getState().getMedicinesNames()`를 호출할 때 빈 배열이 반환되어, 음식 분석 캐시 매칭 시 약물 컨텍스트가 누락됩니다.

> [!CAUTION]
> 이 버그로 인해 음식-약물 상호작용 분석의 캐시 키가 항상 약물 정보 없이 생성되어, 약이 바뀌어도 같은 캐시 결과를 반환할 수 있습니다.

---

### 1.2 `authStore.initializeAuth`가 TypeScript 인터페이스에 미선언

**파일:** [authStore.ts](file:///c:/kenny_work/260224_pigout_ko/src/store/authStore.ts#L13-L26)

**문제:** `AuthStore` 인터페이스 (L13-L26)에 `initializeAuth` 메서드가 선언되어 있지 않지만, 실제 구현체 (L82)에서는 존재합니다. `App.jsx:25`에서 사용 중이며 런타임에는 동작하지만, TypeScript 타입 안전성이 깨져 있습니다.

```diff
interface AuthStore {
  // ... existing fields
+ initializeAuth: () => void;
}
```

---

### 1.3 `login` 함수 시그니처 불일치

**파일:** [authStore.ts](file:///c:/kenny_work/260224_pigout_ko/src/store/authStore.ts#L22)

**문제:** 인터페이스에서 `login`은 `(provider: string, token: string) => Promise<void>`로 선언되었지만, 실제 구현 (L45)에서는 3번째 파라미터 `keepLoggedIn`을 받습니다. TypeScript 인터페이스와 구현체가 불일치합니다.

```typescript
// L45: 실제 구현
login: async (provider, token, keepLoggedIn = false) => { // ← keepLoggedIn 미선언
```

---

### 1.4 `Main.jsx` 이미지 분석 오류 시 `base64Image` 참조 에러

**파일:** [Main.jsx](file:///c:/kenny_work/260224_pigout_ko/src/pages/Main.jsx#L224-L230)

**문제:** `handleFileChange`의 catch 블록 (L224-L230)에서 `base64Image` 변수를 참조하지만, 이 변수는 `try` 블록 안에서 선언되었으므로 catch 스코프에서는 접근 불가입니다.

```javascript
// L224-L230
} catch (error) {
    navigate("/food/confirm", {
      state: {
        imageBase64: base64Image?.split(",")[1] || null, // ← ReferenceError 가능!
```

> [!WARNING]
> 이미지 업로드/분석 실패 시 앱이 크래시될 수 있습니다.

---

## 🟠 2. UX 매칭 불일치 (Major)

### 2.1 약 목록 필드명 표시 불일치

**파일:** [Medicine.jsx:507](file:///c:/kenny_work/260224_pigout_ko/src/pages/Medicine.jsx#L507)

| 위치 | 사용 필드 | 실제 API 응답 필드 |
|------|----------|------------------|
| Medicine.jsx (약 목록) | `med.itemName` | ✅ `itemName` (OK) |
| medicineStore 인터페이스 | `medicine_name` | ❌ 불일치 |
| getMedicinesNames() | `m.medicine_name` | ❌ 항상 empty |

**권장:** `medicineStore.ts`의 `Medicine` 인터페이스를 백엔드 응답 구조에 맞게 수정하세요.

---

### 2.2 `HEALTH_FOOD_KEYWORDS` 중복 정의 (3곳)

**파일:**
- [MedicineConfirm.jsx:24-36](file:///c:/kenny_work/260224_pigout_ko/src/pages/MedicineConfirm.jsx#L24-L36)
- [MedicineQuickResult.jsx:86-98](file:///c:/kenny_work/260224_pigout_ko/src/pages/MedicineQuickResult.jsx#L86-L98)
- [MedicineAnalysis.jsx:60-72](file:///c:/kenny_work/260224_pigout_ko/src/pages/MedicineAnalysis.jsx#L60-L72)

**문제:** 동일한 `HEALTH_FOOD_KEYWORDS` 배열과 `looksLikeHealthFood`, `resolveIsHealthFood` 함수가 3개 파일에 복사-붙여넣기 되어 있습니다. 키워드를 추가/변경할 때 3곳 모두 수정해야 하므로 유지보수 위험이 큽니다.

**권장:** `src/utils/medicineUtils.ts`로 추출하여 단일 소스로 관리하세요.

---

### 2.3 `MedicineQuickResult` — `quickCheckKey` 의존성 누락

**파일:** [MedicineQuickResult.jsx:134-195](file:///c:/kenny_work/260224_pigout_ko/src/pages/MedicineQuickResult.jsx#L134-L195)

**문제:** `useEffect`의 의존성 배열에 `quickCheckKey`와 `analysisData?.quickCheck?.status`가 있지만, 내부에서 호출하는 `saveMedicineHistory` 함수는 의존성에 포함되지 않았습니다. React 린트에서 경고가 발생하며, 클로저 캡처 문제로 오래된 데이터가 저장될 수 있습니다.

---

### 2.4 결과 화면에서 "신규약품 분석" 섹션 — 빈 태그 UX

**파일:** [MedicineAnalysis.jsx:537-581](file:///c:/kenny_work/260224_pigout_ko/src/pages/MedicineAnalysis.jsx#L537-L581)

**문제:** AI가 `newDrugAnalysis` 데이터를 반환하지 않는 경우 (기존약만 분석, 캐시 미스 등), "신규약품 분석" 섹션이 빈 태그만 표시됩니다. L572-579에서 빈 상태 메시지는 있으나 "잠시 후 다시 확인해주세요"라는 메시지가 부적절합니다 — 이 시점에서는 이미 분석이 완료된 상태입니다.

**권장:** 데이터가 없을 때 "해당 분석 정보가 없습니다" 또는 섹션 자체를 숨기는 것이 적절합니다.

---

### 2.5 `Medicine.jsx` — 약 이력 네비게이션 시 `existingMedicines` 미전달

**파일:** [Medicine.jsx:556-577](file:///c:/kenny_work/260224_pigout_ko/src/pages/Medicine.jsx#L556-L577)

**문제:** 최근 분석 이력에서 클릭 시 `MedicineQuickResult`로 이동하는데, `existingMedicines`와 `newMedicines`를 명시적으로 분리하여 전달하지 않습니다. `item.currentMedicines`를 `medicines`로 전달하지만 `existingMedicines`/`newMedicines`가 누락되어, 결과 화면에서 약물 분리 표시가 되지 않을 수 있습니다.

---

## 🟡 3. DB 활용 미흡 (Moderate)

### 3.1 약물 분석 히스토리가 localStorage에만 저장

**파일:** [MedicineQuickResult.jsx:37-84](file:///c:/kenny_work/260224_pigout_ko/src/pages/MedicineQuickResult.jsx#L37-L84)

**문제:** `saveMedicineHistory`는 약물 분석 이력을 **localStorage**에만 저장합니다 (`checkyak-medicine-history` 키). Supabase DB에는 저장되지 않아:
1. 기기 변경 시 이력이 사라짐
2. 다른 기기에서 접근 불가
3. 최대 10개 제한으로 오래된 이력 삭제됨

**권장:** 음식 분석처럼 `food_analysis_history` 테이블과 동등한 `medicine_analysis_history` 테이블을 만들어 DB에 저장하세요.

---

### 3.2 `analyzeQuickCompatibility` — DB에서 기존약 로드 시 불필요한 전체 조회

**파일:** [medicine.service.ts](file:///c:/kenny_work/260224_pigout_ko/backend/src/medicine/medicine.service.ts)

**문제:** `analyzeQuickCompatibility` 함수를 찾을 수 없습니다 (grep 결과 미발견). 컨트롤러 (L145-166)에서 호출하고 있으나 서비스 파일 내에서 해당 메서드 정의가 명확히 확인되지 않았습니다.

> [!IMPORTANT]
> `analyzeQuickCompatibility` 메서드가 실제로 구현되어 있는지 확인이 필요합니다. 미구현 시 간단 진단 기능이 500 에러를 반환합니다.

---

### 3.3 캐시 만료 기간 180일 — 과도하게 긴 TTL

**파일:** [medicine.service.ts:2417-2420](file:///c:/kenny_work/260224_pigout_ko/backend/src/medicine/medicine.service.ts#L2417-L2420)

```typescript
.gte("created_at", new Date(Date.now() - 180 * 24 * 60 * 60 * 1000).toISOString())
```

**문제:** 약물 분석 캐시가 **180일**(6개월) 동안 유효합니다. AI 모델이 업데이트되거나 약물 정보가 변경되어도 오래된 분석 결과가 계속 사용됩니다.

**권장:** 30~60일이 적절하며, 사용자가 "재분석" 버튼으로 캐시를 수동 무효화할 수 있는 옵션을 제공하세요.

---

### 3.4 `medicine_analysis_cache` — `user_id` 종속 + 글로벌 캐시 혼재

**파일:** [medicine.service.ts:2762-2775](file:///c:/kenny_work/260224_pigout_ko/backend/src/medicine/medicine.service.ts#L2762-L2775)

**문제:** 캐시 저장 시 `user_id`를 함께 저장하지만, 캐시 조회는 `cache_key`만으로 수행합니다. 동일한 약물 조합이라도 다른 사용자의 캐시가 반환될 수 있습니다 — 이는 의도된 "글로벌 캐시" 설계이지만, `medicine_analysis_restructure_plan.md`에서 설계한 "약품명 기반 글로벌 캐시"와 현재 구현이 혼재되어 있습니다.

---

## 🔵 4. 최적화/보완 (Low-Moderate)

### 4.1 번들 크기 경고 — 566KB 단일 JS 청크

**빌드 출력:**
```
dist/assets/index-MRANtXke.js  566.48 kB │ gzip: 161.55 kB
```

**문제:** Vite가 500KB 이상의 청크에 대해 경고하고 있습니다. `html2canvas`, `zustand`, `axios` 등이 모두 단일 번들에 포함됩니다.

**권장:**
- React `lazy()` + `Suspense`로 페이지별 코드 스플리팅
- `html2canvas`를 동적 import로 전환 (공유 기능 사용 시에만 로드)
- `vite.config.js`에 `manualChunks` 설정 추가

---

### 4.2 `Main.jsx`와 `Medicine.jsx` — 중복 코드 다수

두 파일에서 다음이 거의 동일하게 중복됩니다:
- `compressImage` 함수 (이미지 압축)
- `startMessageCycling` / `stopMessageCycling` 함수
- `TEXT_ANALYSIS_MESSAGES` / `IMAGE_ANALYSIS_MESSAGES` 상수
- `handleVoiceClick` 음성 인식 로직
- 카메라 렌즈 CSS 스타일 (`lens-glow`, `rotating-shadow`)

**권장:** 공통 훅 (`useImageAnalysis`, `useVoiceInput`) 및 공유 컴포넌트로 리팩토링하세요.

---

### 4.3 `MedicineAnalysis.jsx` — MOCK_DATA가 프로덕션 코드에 포함

**파일:** [MedicineAnalysis.jsx:11-38](file:///c:/kenny_work/260224_pigout_ko/src/pages/MedicineAnalysis.jsx#L11-L38)

**문제:** `MOCK_MED_DATA` 객체가 프로덕션 빌드에 포함됩니다. `?mock=true` 쿼리 파라미터로 활성화 가능하며, 보안상 실제 분석 결과로 오인될 수 있습니다.

**권장:** 개발 환경에서만 로드하도록 `import.meta.env.DEV` 조건을 추가하세요.

---

### 4.4 SSE 스트리밍 — 로그 과다

**파일:** [api.ts:527-598](file:///c:/kenny_work/260224_pigout_ko/src/services/api.ts#L527-L598)

**문제:** 스트리밍 분석 중 `console.log`가 **매 라인마다** 호출됩니다 (L585: `[Medicine SSE] 라인:`, L578: `[Medicine SSE] 청크 수신:`). 대량 데이터 수신 시 콘솔이 폭주합니다.

**권장:** 프로덕션에서는 `console.log`를 제거하거나 `DEBUG` 플래그 뒤로 이동하세요.

---

### 4.5 `MedicineAnalysis.jsx` — `useEffect` 의존성에 함수 참조 누락

**파일:** [MedicineAnalysis.jsx:268-332](file:///c:/kenny_work/260224_pigout_ko/src/pages/MedicineAnalysis.jsx#L268-L332)

**문제:** `useEffect` (L268)의 의존성 배열에 `[location.state, location.search, navigate]`가 있지만, 내부에서 호출하는 `startStreamingAnalysis` 함수가 의존성에 포함되지 않았습니다. 이는 React의 exhaustive-deps 규칙을 위반합니다.

---

### 4.6 `addMedicine` API — `_isAIGenerated`, `_source` 필드 TypeScript 미선언

**파일:** [api.ts:360-377](file:///c:/kenny_work/260224_pigout_ko/src/services/api.ts#L360-L377)

**문제:** `addMedicine` 함수의 파라미터 타입에 `_isAIGenerated`, `_source` 필드가 선언되지 않았지만, [MedicineQuickResult.jsx:234-237](file:///c:/kenny_work/260224_pigout_ko/src/pages/MedicineQuickResult.jsx#L234-L237)에서 이 필드들을 전달하고 있습니다.

---

## 📋 우선순위별 수정 권장 순서

| 순서 | 항목 | 심각도 | 예상 공수 |
|------|------|--------|----------|
| 1 | 1.4 `base64Image` 참조 에러 | 🔴 Critical | 5분 |
| 2 | 1.1 `medicineStore` 필드명 불일치 | 🔴 Critical | 15분 |
| 3 | 1.2 `authStore` 인터페이스 보완 | 🔴 Critical | 5분 |
| 4 | 1.3 `login` 시그니처 수정 | 🔴 Critical | 5분 |
| 5 | 3.2 `analyzeQuickCompatibility` 구현 확인 | 🟡 Moderate | 30분 |
| 6 | 2.2 건강식품 키워드 유틸 추출 | 🟠 Major | 20분 |
| 7 | 2.4 빈 태그 UX 개선 | 🟠 Major | 10분 |
| 8 | 2.5 약 이력 네비게이션 보완 | 🟠 Major | 10분 |
| 9 | 3.1 약물 분석 이력 DB 저장 | 🟡 Moderate | 2시간 |
| 10 | 4.1 번들 스플리팅 | 🔵 Low | 1시간 |

---

## 🏗️ 미구현 사항 (medicine_analysis_restructure_plan.md 대비)

`docs/medicine_analysis_restructure_plan.md`에 설계된 내용 중 **일부만 구현**되었습니다:

| 설계 항목 | 구현 상태 |
|----------|----------|
| ✅ API body에 `existingMedicineNames`, `newMedicineNames` 추가 | 완료 |
| ✅ 프론트엔드 분리 전달 (`MedicineConfirm → QuickResult → Analysis`) | 완료 |
| ✅ 글로벌 캐시 키 전략 (약품명 기반 SHA-256) | 완료 |
| ✅ 섹션별 캐시 시스템 | 완료 |
| ⚠️ AI 프롬프트 신규약 포커스 분리 | 부분 구현 (baseline summary 전달만) |
| ❌ `MedicineAnalysis.jsx` 3섹션 UI (신규 리포트/상호작용/종합) | 부분 구현 |
| ❌ `medicine_analysis_cache` 테이블 `analysis_type` 컬럼 | 코드에서 사용 중이나 SQL 마이그레이션 미확인 |

---

**작성일자:** 2026-05-06  
**작성자:** @qa-reviewer (OpenClaw 5-Agent Pipeline)
