# UX/UI 전체 재감사 보고서

**감사일:** 2026-05-08  
**감사 범위:** 프론트엔드 전체 (`src/`) — 페이지 15개, 컴포넌트 20개, 스토어 2개, 유틸 3개, API 서비스 1개, Vite 설정

---

## 🔴 Critical — 빌드 불가 (1건)

### C-1. `vite.config.js` manualChunks에 미설치 패키지 참조 → 빌드 실패

| 항목 | 내용 |
|------|------|
| **파일** | `vite.config.js:16-27` |
| **증상** | `npm run build` 시 `Could not resolve entry module "@mui/material"` 에러 |
| **원인** | `manualChunks`에 `@mui/material`, `@mui/icons-material`, `@emotion/react`, `@emotion/styled`, `react-query`가 명시되었으나, `package.json`에 해당 패키지가 없고 소스코드에서도 import하지 않음 |
| **추가** | `src/pages/Food.jsx`도 manualChunks에 참조되지만, 파일이 존재하지 않음 |
| **수정** | 존재하지 않는 패키지/파일 항목 제거 |

---

## 🟠 Major — UX/데이터 흐름 불일치 (5건)

### M-1. `/food/result2` 라우트 불일치

| 항목 | 내용 |
|------|------|
| **파일** | `Main.jsx:605` vs `App.jsx:114` |
| **증상** | 음식 분석 이력 클릭 시 빈 화면 (라우트 미매칭) |
| **원인** | `Main.jsx`에서 `/food/result2`로 navigate하지만, `App.jsx`에서는 `/result2`로만 라우팅됨 |
| **수정** | `Main.jsx`의 경로를 `/result2`로 통일 |

### M-2. `MedicineAnalysis.jsx`에서 import 위치 비정상

| 항목 | 내용 |
|------|------|
| **파일** | `MedicineAnalysis.jsx:59-62` |
| **증상** | ESM import가 파일 중간(라인 59)에 위치 — MOCK_DATA 선언 뒤 |
| **원인** | 이전 리팩토링 시 중복 제거하면서 원래 있던 const 선언 위치에 import를 삽입 |
| **수정** | import를 파일 최상단(라인 1-5 영역)으로 이동 |

### M-3. `Medicine.jsx` 약 분석 이력이 여전히 localStorage에서 로드

| 항목 | 내용 |
|------|------|
| **파일** | `Medicine.jsx:91-97` |
| **증상** | `getMedicineAnalysisHistory` API가 존재하지만 사용하지 않고 localStorage에서 로드 |
| **원인** | DB 이관 작업이 아직 미적용 |
| **수정** | `getMedicineAnalysisHistory` API로 교체 (DB 연동 확인 후) |

### M-4. `SharedMedicineResult.jsx` — 플레이스홀더 상태

| 항목 | 내용 |
|------|------|
| **파일** | `shared/SharedMedicineResult.jsx` |
| **증상** | 약물 공유 링크 접근 시 항상 "안전함 (예시)" 하드코딩 표시 |
| **원인** | 실제 API 연동 없이 프로토타입 텍스트만 존재 |
| **영향** | 공유 기능은 음식만 정상 작동, 약은 미구현 |

### M-5. `compressImage` 함수 3곳 중복

| 항목 | 내용 |
|------|------|
| **파일** | `Main.jsx:125`, `Medicine.jsx:122`, `MedicineAdd.jsx:196` |
| **증상** | 동일한 40줄+ 이미지 압축 함수가 3곳에 복사됨 |
| **수정** | `src/utils/imageUtils.js`로 추출하여 공유 |

---

## 🟡 Moderate — 기능적 미흡 (4건)

### Mo-1. `HEALTH_FOOD_KEYWORDS` 아직 import 안 된 곳에서 사용 가능성

| 항목 | 내용 |
|------|------|
| **상태** | `MedicineAnalysis.jsx`에서 `HEALTH_FOOD_KEYWORDS`를 import하지만 현재 코드에서 직접 참조하는 곳 없음 (불필요한 import) |
| **수정** | `looksLikeHealthFood`만 import하고 `HEALTH_FOOD_KEYWORDS` 제거 |

### Mo-2. `MOCK_MED_DATA` 프로덕션 코드에 포함

| 항목 | 내용 |
|------|------|
| **파일** | `MedicineAnalysis.jsx:10-37` |
| **증상** | 개발용 Mock 데이터가 프로덕션 번들에 포함 |
| **수정** | 조건부 import 또는 제거 |

### Mo-3. `SharedMedicineResult`의 디자인이 나머지 앱 디자인 시스템과 불일치

| 항목 | 내용 |
|------|------|
| **파일** | `shared/SharedMedicineResult.jsx` |
| **증상** | TailwindCSS 유틸 클래스가 앱의 Material Design 3 색상 토큰(`bg-surface-container` 등)과 불일치. `bg-[#f8f9fa]`, `text-gray-800` 등 직접 색상 사용 |
| **수정** | 디자인 시스템 토큰으로 통일 |

### Mo-4. `SelectOption.jsx`의 `onKeyPress` 사용 (deprecated)

| 항목 | 내용 |
|------|------|
| **파일** | `SelectOption.jsx:163` |
| **증상** | `onKeyPress` React 이벤트는 deprecated, `onKeyDown`으로 교체 권장 |

---

## 🔵 Low — 코드 품질 (3건)

### L-1. `FoodConfirm.jsx` 헤더가 `bg-white/70` 사용 — 디자인 시스템 불일치

| 항목 | 내용 |
|------|------|
| **파일** | `FoodConfirm.jsx:61` |
| **증상** | 다른 페이지는 `bg-surface/70`을 사용하지만, FoodConfirm만 `bg-white/70` |

### L-2. `BottomNav.jsx` 탭이 2개만 존재

| 항목 | 내용 |
|------|------|
| **상태** | 현재 "음식 체크" + "약 체크" 두 탭만 존재 — 설정 페이지는 별도 진입만 가능 |
| **의견** | 의도된 설계이면 OK, 아니라면 설정 탭 추가 검토 |

### L-3. `Medicine.jsx`와 `MedicineAdd.jsx`의 분석 로딩 메시지 중복

| 항목 | 내용 |
|------|------|
| **파일** | `Medicine.jsx:37-49`, `MedicineAdd.jsx:49-61` |
| **증상** | `TEXT_ANALYSIS_MESSAGES`, `IMAGE_ANALYSIS_MESSAGES`, `startMessageCycling`, `stopMessageCycling` 등이 거의 동일하게 두 파일에 존재 |

---

## 수정 우선순위

| 순서 | ID | 작업 | 상태 |
|------|-----|------|------|
| 1 | **C-1** | vite.config.js manualChunks 수정 (빌드 복구) | ✅ 완료 |
| 2 | **M-2** | MedicineAnalysis import 위치 정상화 | ✅ 완료 |
| 3 | **M-1** | `/food/result2` → `/result2` 라우트 통일 | ✅ 완료 |
| 4 | **M-5** | compressImage 유틸 추출 (`imageUtils.js`) | ✅ 완료 |
| 5 | **Mo-1** | 불필요한 HEALTH_FOOD_KEYWORDS import 제거 | ✅ 완료 |
| 6 | **Mo-2** | MOCK_MED_DATA 제거 (미사용 데드코드) | ✅ 완료 |
| 7 | **M-3** | 약 이력 DB API 전환 (`getMedicineAnalysisHistory`) | ✅ 완료 (localStorage 폴백 유지) |
| 8 | **Mo-3** | SharedMedicineResult 디자인 토큰 통일 | ✅ 완료 |
| 9 | **Mo-4** | `onKeyPress` → `onKeyDown` deprecated API 교체 | ✅ 완료 |
| 10 | **L-1** | FoodConfirm 헤더 `bg-white/70` → `bg-surface/70` 통일 | ✅ 완료 |
| 11 | **M-4** | SharedMedicineResult 실제 데이터 연동 | 📋 향후 (백엔드 API 필요) |
| 12 | **L-3** | 분석 로딩 메시지 중복 추출 | 📋 향후 |
