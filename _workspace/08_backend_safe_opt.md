# Backend Safe Optimizations (A1 / F3 / E3)

승인된 안전 최적화 3종만 구현. 동작/반환 스키마 불변, 토큰 효율만 개선. 캐시 키 산식·모델명·throttle·배포 config 미변경.

## A1 — 프롬프트 주입 JSON pretty-print -> minify

Gemini 프롬프트 문자열에 주입되는 `JSON.stringify(x, null, 2)`를 모두 `JSON.stringify(x)`로 변경(들여쓰기 토큰 절감, 의미 손실 0). 각 위치는 변수 사용처가 프롬프트 템플릿 리터럴 내부임을 확인했다. scripts/ 내 `null, 2`(파일쓰기/console.log 가독성 용도)는 의도대로 건드리지 않음.

변경 위치(파일:라인 = 변경 전 기준):
- `backend/src/ai/utils/gemini.client.ts:649` nutritionInfo (analyzeFoodWithDisease류 프롬프트) -> minify
- `backend/src/ai/utils/gemini.client.ts:653` publicDataInfo -> minify
- `backend/src/ai/utils/gemini.client.ts:1134` nutritionInfo (일반인 영양 분석 프롬프트) -> minify
- `backend/src/ai/utils/gemini.client.ts:1681` foodAnalysis (Pigout AI 최종 리포트 프롬프트) -> minify
- `backend/src/ai/utils/gemini.client.ts:1684` interactionAnalysis -> minify
- `backend/src/ai/utils/gemini.client.ts:2805` publicDataStr (의약품 정보 분석/보완 프롬프트) -> minify
- `backend/src/ai/utils/gemini.client.ts:2933` publicDataStr (복용 시간 분석 프롬프트) -> minify
- `backend/src/ai/utils/medical-analysis-prompt.ts:135` foodNutrition (RAG 프롬프트) -> minify
- `backend/src/ai/utils/medical-analysis-prompt.ts:175` ragData.drugInteractions -> minify
- `backend/src/ai/utils/medical-analysis-prompt.ts:185` ragData.nutritionFacts -> minify
- `backend/src/ai/utils/medical-analysis-prompt.ts:192` ragData.diseaseGuidelines -> minify
- `backend/src/ai/utils/medical-analysis-prompt.ts:199` ragData.cachedGeneralInfo -> minify

총 12곳. `cachedGeneralInfo.general_benefit` 등(gemini.client.ts:661-663)은 원래부터 `null,2` 미사용이라 변경 대상 아님.

## F3 — 캐시 조회 윈도우 불일치 수정

- 저장 TTL: `backend/src/supabase/supabase.service.ts:298` `saveCachedAnalysis` -> `expiresAt.setDate(getDate() + 180)` (180일).
- 불일치 발견: `backend/src/food/food.service.ts:1263` 스트리밍 deep 분석의 "데이터 고속도로" 전체캐시 조회(`cached_analysis` 테이블, `generateCacheKey`로 만든 cache_key + analysis_mode='full' 매칭)의 created_at 윈도우가 90일이라, 90~180일 사이 저장 캐시가 miss됨.
- 수정: 90일 -> 180일로 정렬(저장 TTL과 짝이 되는 '캐시 조회' 윈도우).
  - 변경 전: `new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString()` // 90일 이내인 경우만
  - 변경 후: `new Date(Date.now() - 180 * 24 * 60 * 60 * 1000).toISOString()` // 180일 이내 (저장 TTL과 일치)
- 미변경(의도된 별개 로직): `food.service.ts:1121`, `food.service.ts:1138` — 사용자별 최근 히스토리(`food_analysis` 테이블, user_id+food_name) 즉시반환용 30일 윈도우. 캐시 키 기반 조회가 아니라 사용자 히스토리 우선반환이므로 저장 TTL과 무관, 그대로 둠.

## E3 — maxOutputTokens 미지정 메서드에 안전 상한 추가

출력 폭주/지연 방지. responseMimeType 미추가(v1 base 400 방지). temperature 미변경. 기존 패턴(callWithRestApi 5번째 인자 generationConfig / SDK generateContent의 generationConfig object form)을 따름.

- `analyzeFoodComponents` (`gemini.client.ts:1405` 부근): `proModel.generateContent(prompt)` bare string -> object form + `generationConfig.maxOutputTokens: 2048`. 출력=성분 배열+riskFactors+notes+요약(중간 규모) -> 2048.
- `generateUIOptimizedAnalysis` (`gemini.client.ts:1875` 부근): SDK 경로 `textModel.generateContent` object form + `maxOutputTokens: 2048`, REST fallback `callWithRestApi`에도 `{ maxOutputTokens: 2048 }`. 출력=pros/cons/interactions 배열/nutrition/servingSize/timingGuide/summary(큰 구조) -> 2048.
- `personalizeAnalysis` (`gemini.client.ts:3586`, `:3592` 부근): 두 callWithRestApi 호출 모두에 `{ maxOutputTokens: 1536 }`. 출력=portion/interactions(약물 수만큼, 30~50자 짧은 필드)/timing -> 여러 약물 절단 방지 위해 1536.

## tsc 검증 (verbatim)

```
> pigout-backend@1.0.0 build
> tsc

EXIT_CODE=0
```

exit 0.
