# CheckYak 백엔드 Gemini 분석 경로 최적화 조사 (read-only)

조사일: 2026-06-09 / 대상: backend/src/ai/utils/gemini.client.ts, food.service.ts, food-quick-analysis.service.ts, ai.service.ts, supabase.service.ts, medical-analysis-prompt.ts

우선순위 = 효과 ÷ 위험. 코드 미수정, 발견사항만 정리.

## A. 바로 실행 추천 (확실히 안전한 저위험·고효과)

| # | 항목 | file:line | 현재 | 제안 | 예상 효과 | 위험 | 난이도 |
|---|------|-----------|------|------|----------|------|--------|
| A1 | pretty-print JSON minify | gemini.client.ts:649,653,1134,2805,2933 / medical-analysis-prompt.ts:135,175,185,192,199 / gemini.client.ts:1681,1684 | `JSON.stringify(x, null, 2)` | `JSON.stringify(x)` | 입력 토큰 약 20~40% 절감(들여쓰기·개행 제거). 대형 nutrition/publicData에서 큰 효과 | 저 (의미 동일) | 하 |
| A2 | 전역 1초 throttle 제거/완화 | gemini.client.ts:24,49-60,110 | `minRequestInterval=1000ms` 모든 호출 직렬 강제 | 0~200ms로 낮추거나 동시성 토큰버킷으로 교체 | 직렬 AI 호출 N개당 N초 지연 제거. quick 병렬 분석/스트리밍 deep에 직접 효과 | 저~중 (429 위험은 callWithRetry가 이미 처리) | 하~중 |
| A3 | quickAIAnalysis 모델 다운그레이드 | gemini.client.ts:935,951 (호출), 32-34 모델정의 | 2줄 출력에 gemini-2.5-flash | gemini-2.5-flash-lite | 단가↓ + 지연↓(라이트가 빠름). Result01 호출량 많아 누적 효과 큼 | 중 (점수 품질 검증 필요) | 중 (모델 인스턴스 분리) |
| A4 | analyzeFoodMedicinePair 모델 다운그레이드 | gemini.client.ts:3922,3926 | flash, 짧은 JSON 출력 | flash-lite | 약물수만큼 병렬 호출되므로 합산 절감 큼 | 중 | 중 |

## B. 직렬→병렬화 (중위험·고효과, 지연 단축)

| # | 항목 | file:line | 현재 | 제안 | 예상 효과 | 위험 | 난이도 |
|---|------|-----------|------|------|----------|------|--------|
| B1 | 스트리밍 deep 3개 AI 직렬 | food.service.ts:1908(analyzeFoodComponents) → 1948(analyzeDrugFoodInteractions) → 2010(generateFinalAnalysis) | await 3연속(앞 결과를 뒤가 사용) | components 독립; drugInteractions·finalAnalysis는 components 의존. components와 무관한 부분만 병렬화하거나 generateUIOptimizedAnalysis(단일콜)로 통합 | 지연 약 1/2~2/3 (3콜→1콜 또는 2콜). 단 throttle(A2) 미해제 시 직렬 강제됨 | 중 (finalAnalysis가 interaction 결과를 입력으로 받음 → 단순 Promise.all 불가, 통합 프롬프트 필요) | 중~상 |
| B2 | analyzeFoodByText(비스트리밍)는 이미 단일콜 | food.service.ts:811 generateUIOptimizedAnalysis | 단일 통합 호출(양호) | 스트리밍 경로(B1)도 이 단일콜 패턴으로 수렴 | 일관성+지연 | 중 | 중 |
| B3 | personalizeAnalysis throttle 직렬 | gemini.client.ts:3569 (callWithRetry→callWithRestApi) | foodRule 경로에서 별도 AI콜 | throttle(A2) 의존; 약물 상호작용(food.service.ts:1581 analyzeDrugFoodInteractions)과 직렬 | 두 콜 병렬화 시 지연↓ | 중 | 중 |

## C. 중복 AI 호출 (중위험·중효과)

| # | 항목 | file:line | 현재 | 제안 | 예상 효과 | 위험 | 난이도 |
|---|------|-----------|------|------|----------|------|--------|
| C1 | quick 점수 + deep 재산정 | quick: food-quick-analysis.service.ts:490 quickAIAnalysis(score) / deep: food.service.ts:580,848-855 Result01 점수 재사용 시도 | deep는 Result01 점수 재사용하지만, 스트리밍 deep 경로(analyzeFoodByTextStream)는 generateFinalAnalysis에서 pros/cons/nutrition 재생성 | 스트리밍 deep도 quick 캐시(briefSummary 외 항목) 최대 재사용 | quick 직후 deep 진입 시 1콜 절감 가능 | 중 (출력 형식 상이) | 중 |
| C2 | generateGeneralFoodInfo vs analyzeFoodSuitability | ai.service.ts:344 generateGeneralFoodInfo(캐시 생성) → 169 analyzeFoodSuitability(cachedGeneralInfo 주입) | 이미 캐시 1회 생성 후 재사용(설계 양호). 단 analyzeImage 경로(ai.service.ts:39~)는 레거시로 보임 | analyzeImage/analyzeText 레거시 경로 실사용 여부 확인 후 데드코드면 제거 | 호출 0 (데드코드 정리) | 저 | 하 |
| C3 | _generateFinalAnalysisLegacy 데드코드 | gemini.client.ts:1647-1779 | @deprecated, private, 미사용 | 제거(번들/유지보수) | 토큰 무관, 코드 정리 | 저 | 하 |

## D. 프롬프트 장황함 (저위험·중효과)

| # | 항목 | file:line | 현재 | 제안 | 예상 효과 | 위험 | 난이도 |
|---|------|-----------|------|------|----------|------|--------|
| D1 | analyzeImageForFood 예시 4개 | gemini.client.ts:386-390 | JSON 예시 4줄(김치찌개/타이레놀/비타민/자동차) | 예시 1~2개로 축소 | 입력 토큰 소폭↓ (vision 호출마다) | 저 | 하 |
| D2 | analyzeMedicineImage 2번째 예시 블록 | gemini.client.ts:517-524 | 실패 케이스 JSON 예시 통째 | 1줄 지시로 대체 | 입력 토큰↓ | 저 | 하 |
| D3 | analyzeFoodSuitability 장황한 지시 | gemini.client.ts:668-737 | 점수구간·각 항목 "최소 30자" 등 상세 + 큰 JSON 예시 | 지시 압축, 예시 키만 남기기 | 입력 토큰 약 15~25%↓ | 중 (출력 품질) | 중 |
| D4 | quickAIAnalysis 예시 중복 | gemini.client.ts:921-931 | JSON 스키마 + 예시 둘 다 | 예시 1개로 충분 | 입력 토큰 소폭↓ | 저 | 하 |

## E. maxOutputTokens 적정성

| # | 항목 | file:line | 현재 | 제안 | 예상 효과 | 위험 | 난이도 |
|---|------|-----------|------|------|----------|------|--------|
| E1 | quick 256 | gemini.client.ts:940,959 | 256 (2줄+score JSON) | 128로 축소 가능(출력 매우 짧음) | 출력 상한↓(과금은 실제 출력 기준이라 효과 미미), 안전망 | 저 | 하 |
| E2 | deep 2048 | gemini.client.ts:746,765,1082,1095 | 2048 | 유지 권장 (pros/cons 4~6 + tips + summary). 절단복구 로직(recoverPartialJson) 존재 = 종종 한계 근접 → 줄이면 위험 | - | - | - |
| E3 | analyzeFoodComponents/generateUIOptimized/personalize는 maxOutputTokens 미지정 | 1405,1870,3570 | 라이브러리 기본값(무제한 가까움) | 명시적 상한(예 1024) 설정으로 폭주 방지 | 비용 안전망 | 저 | 하 |

## F. 캐시 적중률 (저~중위험·고효과, 누적 절감)

| # | 항목 | file:line | 현재 | 제안 | 예상 효과 | 위험 | 난이도 |
|---|------|-----------|------|------|----------|------|--------|
| F1 | 캐시 키에 userProfile(age/gender) 미포함 but 프롬프트엔 주입 | supabase.service.ts:233-244 generateCacheKey / quickAIAnalysis는 age/gender를 프롬프트에 사용(gemini.client.ts:899) | 키=음식+질병+약물+모드. 나이/성별은 키에 없음 → 같은 키에 다른 프로필 결과가 섞여 저장/반환(품질 불일치) 또는 의도된 광역 공유 | 의도 명확화: 광역 공유면 프롬프트에서 age/gender 제거(토큰↓, 적중률↑); 개인화 유지면 키에 ageGroup 추가 | 적중률↑ 또는 일관성↑ | 중 (의미 변경 주의) | 중 |
| F2 | 캐시 키 음식명 정규화 불일치 가능 | quick: normalizeFoodName 후 키 생성(food-quick-analysis.service.ts:383) / generateCacheKey 내부 trim+lowercase(supabase.service.ts:239) | 동일 음식 다른 표기는 normalizeFoodName 의존. 정규화 안 거치는 경로(simpleAnalyzeFood:666 actualFoodName) 존재 | 모든 캐시 키 생성 전 normalizeFoodName 일관 적용 | 불필요 cache miss↓ | 저 | 하 |
| F3 | 두 캐시 테이블 만료 불일치 | analysis_cache 180일(supabase.service.ts:298) vs 스트리밍 full 캐시 조회 90일(food.service.ts:1263) | 저장 180일 / 조회 90일 → 90~180일 데이터는 살아있지만 스트리밍에서 miss | 조회 윈도우를 저장 만료와 일치(180일)시키면 적중률↑ | 적중률↑ | 저 | 하 |
| F4 | getCachedAnalysis 테이블명 vs 저장 테이블명 점검 | 조회 analysis_cache(supabase.service.ts:252) / 저장 analysis_cache(300) — 일치. 단 스트리밍은 cached_analysis 테이블 직접 조회(food.service.ts:1257) | 테이블 2종(analysis_cache, cached_analysis) 혼재 가능성 | 테이블 명명 일원화 확인(런타임 검증 필요) | miss 제거 | 중 | 중 |

## G. 불필요한 외부 호출(임계경로 지연)

| # | 항목 | file:line | 현재 | 제안 | 예상 효과 | 위험 | 난이도 |
|---|------|-----------|------|------|----------|------|--------|
| G1 | Wikipedia 썸네일이 AI 분석과 같은 await에 묶임 | food-quick-analysis.service.ts:468-486 | 이미지검색을 Promise.all로 질병정보와 병렬화(양호)했으나, 둘 다 끝나야 quickAIAnalysis 시작(483 await) | 이미지검색을 AI 분석 임계경로에서 분리(백그라운드, foodRule 경로처럼 processImageBackground 패턴). 질병정보만 AI 전에 await | Wikipedia/이미지 지연을 응답 임계경로에서 제거 | 저 (이미지는 후속 갱신 허용) | 중 |
| G2 | 비스트리밍 텍스트 분석에 YouTube 썸네일 동기 호출 | food.service.ts:316-327 (analyzeFood 이미지 경로) | searchYoutubeContent + processAndUploadImage await | 백그라운드화 | 임계경로 지연↓ | 저 | 중 |

## 결론: 바로 실행 추천 리스트 (저위험·고효과 순)

1. **A1 — pretty-print JSON minify** (전 위치): 의미 손실 0, 입력 토큰 즉시 절감. 가장 안전.
2. **F3 — 캐시 조회 윈도우 90→180일 일치**(food.service.ts:1263): 한 줄, 적중률↑.
3. **F2 — 캐시 키 음식명 정규화 일관 적용**: 불필요 miss 제거.
4. **C3 / C2 — 데드코드(_generateFinalAnalysisLegacy, 레거시 analyzeImage/analyzeText) 정리**(미사용 확인 후): 유지보수.
5. **E3 — maxOutputTokens 미지정 메서드에 상한 명시**: 비용 폭주 안전망.
6. **D1/D2/D4 — vision/quick 프롬프트 예시 축소**: 저위험 토큰 절감.

## 위험/큰 변경 (별도 검토·QA 필수)

- **A2 throttle 완화** — 효과 크지만 429 동작 변화. callWithRetry가 분당제한·백업키 처리하므로 비교적 안전하나 부하테스트 필요.
- **A3/A4 모델 다운그레이드(flash-lite)** — 단가·지연 모두 이득이나 점수/판정 품질 회귀 검증 필수. 모델 인스턴스 분리 필요.
- **B1 스트리밍 deep 병렬/통합** — finalAnalysis가 interaction 출력을 입력으로 받아 단순 Promise.all 불가. generateUIOptimizedAnalysis 단일콜로 수렴이 정공법이나 partial 이벤트 순서/스키마 영향.
- **F1 캐시 키에 프로필 포함 여부** — 적중률 vs 개인화 트레이드오프. 제품 의사결정 동반.
