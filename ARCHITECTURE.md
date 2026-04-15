# 먹어도돼지? (PigOut) - 아키텍처 현황 문서

> **최종 갱신**: 2026-04-13  
> **기준**: 실제 코드베이스 기준 현행화 (초기 설계 문서 대체)

---

## 📐 프로젝트 개요

| 항목 | 기술 |
|------|------|
| **Frontend** | React 18 + Vite + React Router v6 + Zustand |
| **Backend** | NestJS 10 (TypeScript) |
| **Database** | Supabase (PostgreSQL + RLS) |
| **AI** | Google Gemini 2.5 Flash / Pro |
| **Style** | Tailwind CSS v3 + Pretendard 폰트 |
| **이미지 호스팅** | Supabase Storage |
| **배포** | Frontend: Vercel / Backend: Railway |

---

## 🗂️ 전체 폴더 구조

### Frontend (`src/`)

```
src/
├── App.jsx                    # 루트 라우터 (React Router v6)
├── main.jsx                   # 진입점
├── assets/                    # 이미지·폰트 등 정적 자산
├── components/                # 공통 컴포넌트
│   ├── BottomNav.jsx          # 하단 네비게이션바 (5탭)
│   ├── AnalysisCharts.jsx     # 분석 결과 차트 모음 (TimingGuideCard 등)
│   ├── AnalysisLoadingOverlay.jsx
│   ├── DosageBasedRiskAnalyzer.jsx
│   ├── FoodDrugInteractionMatrix.jsx
│   ├── ImageSourceModal.jsx
│   ├── MedicineAlertModal.jsx
│   ├── MedicineAnalyzedInfo.jsx
│   ├── MedicineComponentRiskCard.jsx
│   ├── MedicineCorrelationSummary.jsx
│   ├── MedicineDetailPopup.jsx
│   ├── MedicineInteractionNetwork.jsx
│   ├── MedicineRadarChart.jsx
│   ├── MedicineRegistrationModal.jsx
│   ├── MedicineSelectPopup.jsx
│   ├── MedicineTimingOptimizer.jsx
│   ├── NoMedicineAlertModal.jsx
│   ├── ShareModal.jsx
│   ├── StackingCard.jsx
│   └── StreamingPopup.jsx
├── layout/
│   ├── MainLayout.jsx         # 기본 레이아웃 (BottomNav 포함)
│   └── SharedLayout.jsx
├── pages/
│   ├── IntroSplash.jsx        # 앱 시작 스플래시
│   ├── SelectOption.jsx       # 분석 방법 선택 (카메라/텍스트)
│   ├── Main.jsx               # 홈 (빠른 분석 시작)
│   ├── FoodConfirm.jsx        # 음식명 확인/수정
│   ├── FoodQuickResult.jsx    # 빠른 분석 결과
│   ├── Result2.jsx            # 상세 분석 결과 (스트리밍)
│   ├── Medicine.jsx           # 복약 목록 보기
│   ├── MedicineAdd.jsx        # 약 추가 (QR·검색·텍스트)
│   ├── MedicineAnalysis.jsx   # 약물 상관관계 분석
│   ├── MedicineConfirm.jsx    # 약 등록 확인
│   ├── MedicineQuickResult.jsx
│   ├── ProfileSetup.jsx       # 사용자 프로필 설정
│   ├── Settings.jsx           # 앱 환경설정
│   ├── PrivacyPage.jsx
│   ├── TermsPage.jsx
│   └── shared/
├── services/
│   ├── api.ts                 # 백엔드 API 클라이언트
│   └── adminApi.ts            # 관리자 API 클라이언트
├── store/                     # Zustand 전역 상태
│   ├── authStore.ts           # 인증 상태 (Supabase Auth)
│   ├── medicineStore.ts       # 복약 목록 상태
│   └── analysisStore.ts       # 분석 결과 캐시 (7일 TTL)
├── hooks/                     # 커스텀 훅
└── utils/                     # 유틸리티 함수
```

### Backend (`backend/src/`)

```
backend/src/
├── app.module.ts              # 루트 모듈 (활성 모듈만 등록)
├── main.ts
├── ai/                        # AI 분석 모듈
│   ├── ai.controller.ts       # POST /ai/*
│   ├── ai.service.ts          # Gemini 기반 음식 분석 (레거시 경로)
│   ├── ai.module.ts
│   ├── dtos/
│   └── utils/
│       ├── gemini.client.ts          # Gemini API 클라이언트
│       ├── external-api.client.ts    # e약은요 / 식약처 공공 API
│       ├── medical-analysis-prompt.ts
│       └── api-usage-monitor.ts
├── food/                      # 음식 분석 메인 모듈 ★핵심
│   ├── food.controller.ts     # POST /food/*
│   ├── food.service.ts        # 퀵 + 상세 분석 통합 (3,000+ 줄)
│   ├── food-rules.ts          # food_rules DB 조회 유틸
│   └── food.module.ts
├── medicine/                  # 약물 관리 모듈
│   ├── medicine.controller.ts # POST/GET/PATCH/DELETE /medicine/*
│   ├── medicine.service.ts    # 약물 검색·분석·캐시 (2,400+ 줄)
│   └── medicine.module.ts
├── supabase/                  # DB 서비스 레이어
│   ├── supabase.service.ts    # 캐시 CRUD + getUserMedicines(인메모리 캐시)
│   └── supabase.module.ts
├── auth/                      # 인증 모듈
├── users/                     # 사용자 프로필 모듈
├── image/                     # 이미지 처리 모듈
├── opendata/                  # 공공데이터 모듈
├── recommendation/            # 음식 추천 모듈 (RewardModule 대체)
├── admin/                     # 관리자 API 모듈
└── utils/
    └── api-usage-monitor.ts
```

> ⚠️ **레거시 디렉토리** (`src/stats/`, `src/lounge/`, `src/reward/`): 파일은 남아있으나 `app.module.ts`에서 제거되어 **비활성** 상태입니다.

---

## 🔌 활성 API 엔드포인트

### Food Module (`/food`)
| Method | Path | 설명 |
|--------|------|------|
| POST | `/food/quick-analyze` | 빠른 분석 (퀵 결과) |
| POST | `/food/text-analyze-stream` | 상세 분석 SSE 스트리밍 ★주요 |
| POST | `/food/analyze` | 이미지 기반 분석 |
| POST | `/food/text-analyze` | 텍스트 기반 분석 |
| POST | `/food/simple-analyze` | 단순 분석 |
| GET | `/food/cache/stats` | 캐시 통계 |
| GET | `/food/my-history` | 분석 기록 조회 |
| GET | `/food/:id` | 단건 분석 조회 |

### Medicine Module (`/medicine`)
| Method | Path | 설명 |
|--------|------|------|
| POST | `/medicine/search` | 약물 검색 (e약은요) |
| POST | `/medicine/search-unified` | 통합 검색 (약물+건기식) |
| POST | `/medicine/analyze-image` | 처방전 이미지 분석 |
| POST | `/medicine/add` | 약물 등록 |
| GET | `/medicine/my-list` | 복약 목록 조회 |
| POST | `/medicine/analyze-interaction` | 음식-약물 상호작용 분석 |
| POST | `/medicine/analyze-quick-compatibility` | 신규 약물 호환성 빠른 체크 |
| POST | `/medicine/analyze-all-stream` | 전체 약물 상관관계 SSE 스트리밍 |
| PATCH | `/medicine/:id` | 약물 정보 수정 |
| DELETE | `/medicine/:id` | 약물 삭제 |

### Users Module (`/users`)
| Method | Path | 설명 |
|--------|------|------|
| POST | `/users/register-device` | 디바이스 등록 |
| GET | `/users/me` | 내 프로필 조회 |
| PATCH | `/users/me` | 프로필 수정 (나이/성별/질병) |
| GET | `/users/history` | 분석 이력 |
| GET | `/users/medicines` | 복약 목록 |

### Admin Module (`/admin`)
| Method | Path | 설명 |
|--------|------|------|
| GET | `/admin/food-rules` | 식품 규칙 목록 |
| POST | `/admin/food-rules` | 식품 규칙 추가 |
| PUT | `/admin/food-rules/:id` | 식품 규칙 수정 |
| DELETE | `/admin/food-rules/:id` | 식품 규칙 삭제 |
| GET | `/admin/analysis-cache` | 분석 캐시 목록 |
| DELETE | `/admin/analysis-cache/expired` | 만료 캐시 삭제 |

---

## 🗄️ 데이터베이스 스키마 (Supabase)

### 핵심 테이블

| 테이블 | 설명 | 주요 컬럼 |
|--------|------|-----------|
| `users` | 사용자 정보 | id, age, gender, diseases[] |
| `medicine_records` | 복약 기록 | user_id, name, dosage, frequency, qr_code_data, is_active |
| `food_analysis` | 음식 분석 히스토리 | user_id, food_name, score, detailed_analysis(JSONB) |
| `analysis_cache` | 전체 분석 캐시 | cache_key(MD5), food_name, diseases[], medicines[], expires_at(180일) |
| `section_cache` | 섹션별 분석 캐시 | section_type, cache_key, data(JSONB), expires_at(180일) |
| `medicine_analysis_cache` | 약물 분석 캐시 | user_id, cache_key, result(JSONB) |
| `medicine_detail_cache` | 약물 상세정보 캐시 | item_seq, detail(JSONB), expires_at(6개월) |
| `food_rules` | 식품 규칙 DB | food_name, synonyms[], disease_analysis(JSONB), timing_guide(JSONB) |
| `food_cache` | 음식 일반정보 캐시 | food_name, nutrition_json, general_analysis_json |
| `cache_statistics` | 캐시 히트/미스 통계 | cache_type, action, food_name, ai_tokens_saved |

### 캐시 키 생성 전략

| 섹션 타입 | 키 구성 요소 | 설명 |
|-----------|-------------|------|
| `nutrition` | 음식명 | 약물과 무관한 영양 정보 — 글로벌 공유 |
| `pros_cons` | 음식명 + 질병 | 질병별 장단점 — 약물과 무관 |
| `drug_interactions` | 음식명 + 약물 해시 | 약물별 상호작용 |
| `timing_guide` | 음식명 + 약물 해시 | 복약 타이밍 가이드 |
| `serving_size` | 음식명 + 질병 + 나이/성별 | 개인화 섭취량 |
| `summary` | 음식명 + 질병 + 약물 + 나이/성별 | 종합 요약 |

---

## 🤖 AI 분석 파이프라인

### 상세 분석 스트리밍 흐름 (`POST /food/text-analyze-stream`)

```
Client → SSE 연결
    │
    ├─ [Stage 1] 사용자 정보 확인 (medicines, profile)
    │
    ├─ [캐시 선조회] 약물 무관 섹션 선취
    │   ├─ getSectionCache("nutrition", foodName, {})
    │   └─ getSectionCache("pros_cons", foodName, { diseases })
    │
    ├─ [캐시 확인] 완벽 일치 캐시 → 즉시 반환
    │   └─ analysis_cache 조회 (90일 이내)
    │
    ├─ [food_rules 적중] DB 규칙 기반 분석
    │   ├─ personalizeAnalysis() (AI 1회 호출)
    │   └─ partial 이벤트 전송 (pros_cons, nutrition, interactions, timing_guide, summary)
    │
    └─ [AI 전체 분석] food_rules 미적중 시
        ├─ [Stage 2] analyzeFoodComponents() — Gemini Flash
        ├─ [Stage 3] analyzeInteractions() — e약은요 API + Rule 필터
        ├─ [Stage 4] generateFinalAnalysis() — Gemini Pro
        └─ [Stage 5] 결과 저장 + 섹션 캐시 저장 (6개 섹션)
```

### 캐시 계층 구조

```
L1: 인메모리 (프로세스 내)
    ├─ userMedicinesCache     TTL: 1분
    ├─ keywordClassificationCache  TTL: 24시간
    └─ externalApiCache       TTL: 24시간

L2: DB 캐시 (Supabase)
    ├─ analysis_cache         TTL: 180일 (전체 분석)
    ├─ section_cache          TTL: 180일 (섹션별)
    ├─ medicine_analysis_cache TTL: 180일
    └─ medicine_detail_cache   TTL: 6개월

L3: 규칙 DB (영구)
    ├─ food_rules             (약 100개 식품 규칙)
    └─ food_cache             (Gemini 생성 일반정보)
```

---

## 🔄 상태 관리 (Frontend Zustand)

| 스토어 | 파일 | 역할 |
|--------|------|------|
| `authStore` | `authStore.ts` | Supabase Auth 세션, 사용자 프로필 |
| `medicineStore` | `medicineStore.ts` | 복약 목록, 약물 상세 |
| `analysisStore` | `analysisStore.ts` | 상세 분석 결과 캐시 (7일 TTL, 음식당 최대 5건) |

---

## 📡 스트리밍 이벤트 타입 (SSE)

`/food/text-analyze-stream` 응답:

| `type` | 방향 | 주요 데이터 |
|--------|------|-------------|
| `stage` | → 클라이언트 | `{ stage, name, status, message }` |
| `partial` / `pros_cons` | → | `{ pros[], cons[] }` |
| `partial` / `nutrition` | → | `{ nutrition{}, riskFactors{} }` |
| `partial` / `interactions` | → | `{ drug_food_interactions[] }` |
| `partial` / `timing_guide` | → | `{ timing_guide{ recommendedTime, avoidTime, reason } }` |
| `partial` / `summary` | → | `{ summary, expertAdvice }` |
| `result` | → | 최종 분석 결과 전체 |
| `error` | → | `{ message }` |

---

## ⚠️ 알려진 기술 부채

| 항목 | 심각도 | 설명 |
|------|:------:|------|
| `food.service.ts` 비대 (3,000+ 줄) | 🟡 | 퀵 분석 / 상세 분석 / 캐시 로직 혼재 |
| `medicine.service.ts` 비대 (2,400+ 줄) | 🟡 | 분리 필요 |
| 비활성 레거시 디렉토리 | 🟢 | `src/stats/`, `src/lounge/`, `src/reward/` |
| `food_rules` 100개 → 500개 확장 | 🟢 | AI 호출 추가 감소 가능 |
