# 음식 상세분석(Result2) 최적화 - 구현 계획서

## 목표
Result2.jsx 음식 상세분석 페이지에서 **UI-데이터 매칭 불일치**를 해소하고, **UI에서 사용하지 않는 과잉 데이터**(recipe, alternatives 등)를 프론트엔드·백엔드 양쪽에서 완전 제거하여 트래픽/토큰 비용 최적화.

---

## ✅ Phase 1: 프론트엔드 데이터 매핑 수정 (완료)

> [!NOTE]
> 이 단계는 이미 적용 완료되었습니다.

### [MODIFY] [Result2.jsx](file:///c:/kenny_work/260224_pigout_ko/src/pages/Result2.jsx)

#### 1-1. `onPartial` 핸들러에 누락된 type 추가 ✅
```diff
+ case "drug_interactions":
+ case "interactions":
+   updated.interactions = data.data.interactions
+     || data.data.drug_food_interactions
+     || updated.interactions;
+   break;
+ case "recipe":
+   // timing_guide 데이터만 추출 (bestTime→recommendedTime 변환)
+   if (data.data.timing_guide || data.data.timingGuide) { ... }
+   break;
```

#### 1-2. `onResult` 핸들러에서 약물 상호작용 데이터 추출 ✅
```diff
+ // medicalAnalysis.drug_food_interactions → 최상위 interactions
+ if (!merged.interactions || merged.interactions.length === 0) {
+   const drugInteractions = analysisData.medicalAnalysis?.drug_food_interactions
+     || analysisData.drug_food_interactions || [];
+   if (drugInteractions.length > 0) merged.interactions = drugInteractions;
+ }
+ // goodPoints/badPoints → pros/cons 호환 매핑
```

#### 1-3. 약물 상호작용 UI 개선 ✅
- **danger(🔴)/caution(🟠)/safe(🟢)** 3단계 시각적 구분
- 위험도 카운트 배지 헤더에 표시
- 각 카드에 `recommendation` 권장사항 표시
- safe 약물은 태그 칩으로 축약

---

## 🔧 Phase 2: 프론트엔드 미사용 UI 제거 및 영양 차트 수정 (예정)

### [MODIFY] [Result2.jsx](file:///c:/kenny_work/260224_pigout_ko/src/pages/Result2.jsx)

#### 2-1. 파이 차트 동적 계산
현재 `conic-gradient`가 하드코딩(`50%, 80%, 100%`)되어 실제 지방/단백질/탄수화물 비율과 무관하게 표시됨.

```diff
- style={{ background: `conic-gradient(#ad1d7d 0% 50%, #225b00 50% 80%, #ff8f00 80% 100%)` }}
+ style={{ background: `conic-gradient(
+   #ad1d7d 0% ${fatPercent}%,
+   #225b00 ${fatPercent}% ${fatPercent + proteinPercent}%,
+   #ff8f00 ${fatPercent + proteinPercent}% 100%
+ )` }}
```
`fat`, `protein`, `carbs`의 g값에서 칼로리 비율 계산(지방×9, 단백질×4, 탄수화물×4).

#### 2-2. `onPartial`에서 `recipe` 케이스의 timing_guide 처리 유지, recipe/alternatives 파싱 제거
- Phase 1에서 recipe partial의 `timing_guide`만 추출하도록 이미 수정됨
- `recipe`, `alternatives` 데이터는 UI에서 참조하지 않으므로 무시하면 됨 (추후 백엔드에서 전송 중단)

---

## 🔧 Phase 3: 백엔드 과잉 데이터 제거 (예정)

> [!IMPORTANT]
> 이 단계에서 recipe, alternatives, 기타 미사용 데이터의 **생성·전송·캐싱 로직**을 모두 제거합니다. AI 프롬프트 토큰 절약 + 네트워크 절약 + 불필요 API 호출 제거 효과.

### [MODIFY] [food.service.ts](file:///c:/kenny_work/260224_pigout_ko/backend/src/food/food.service.ts)

#### 3-1. food_rules 경로 (line 2276~2307): `partial[type=recipe]`에서 recipe/alternatives 제거

**변경 전:**
```typescript
sendEvent("partial", {
  type: "recipe",
  data: {
    recipe: foodRule.recipe ? { ... } : null,      // ❌ 제거
    alternatives: foodRule.alternatives || [],       // ❌ 제거
    timing_guide: personalAnalysis?.timing ? { ... } : foodRule.timingGuide,  // ✅ 유지
    riskFactors: { ... },                            // ❌ 제거
  },
});
```

**변경 후:**
```typescript
// timing_guide만 별도 partial로 전송
if (personalAnalysis?.timing || foodRule.timingGuide) {
  sendEvent("partial", {
    type: "timing_guide",
    data: {
      timing_guide: personalAnalysis?.timing
        ? { bestTime: ..., avoidTime: ..., reason: ... }
        : foodRule.timingGuide,
    },
  });
}
```

#### 3-2. food_rules 경로: `finalResult` 객체에서 미사용 필드 제거 (line 2254~2267)

```diff
  const finalResult = {
    foodName,
    score: foodRule.baseScore,
-   briefSummary: foodRule.summary,
-   goodPoints: foodRule.pros.split("\n").filter(...),
-   badPoints: foodRule.cons.split("\n").filter(...),
-   warnings: foodRule.warnings || [],
    summary: foodRule.summary,
+   pros: foodRule.pros.split("\n").filter(...),
+   cons: foodRule.cons.split("\n").filter(...),
-   drug_food_interactions: interactions,
+   interactions: interactions,
-   foodComponents: foodRule.nutrients?.components || [],
-   cookingTips: foodRule.cookingTips || [],
-   dataSources: ["food_rules DB", "AI 개인화"],
  };
```

#### 3-3. AI 순수 분석 경로 (line 2543~2610): recipe/alternatives 생성 로직 전체 제거

**제거 대상:**
| 라인 | 코드 | 이유 |
|---|---|---|
| 2440 | `recipeDataPromise = this.externalApiClient.getRecipeInfo(foodName)` | 🚫 레시피 API 호출 제거 |
| 2543-2544 | `recipeData = await recipeDataPromise` | 🚫 레시피 결과 대기 제거 |
| 2563-2594 | 대체 음식 이미지 병렬 검색 블록 | 🚫 alternatives 이미지 검색 제거 |
| 2596-2610 | YouTube 레시피 검색 블록 | 🚫 유튜브 API 호출 제거 |
| 2662-2669 | `sendEvent("partial", { type: "recipe" })` | 🚫 recipe partial 전송 제거 |

**대체: timing_guide만 별도 전송**

#### 3-4. AI 순수 분석 경로: `detailedAnalysis` 객체 경량화 (line 2705~2737)

```diff
  const detailedAnalysis = {
-   goodPoints: finalAnalysis.pros || [],
-   badPoints: finalAnalysis.cons || [],
-   warnings: [],
-   expertAdvice: finalAnalysis.summary,
    summary: finalAnalysis.summary,
    pros: finalAnalysis.pros,
    cons: finalAnalysis.cons,
    nutrition: finalAnalysis.nutrition,
-   recipe: finalAnalysis.recipe,               // ❌ 제거
-   alternatives: finalAnalysis.alternatives,     // ❌ 제거
+   interactions: (interactionAnalysis.interactions || []).map((i: any) => ({
+     medicine_name: i.medicine_name,
+     risk_level: i.risk_level,
+     interaction_description: i.interaction_description,
+     recommendation: i.recommendation,
+   })),
-   medicalAnalysis: { ... },                    // ❌ 중복 → interactions로 대체
-   foodComponents: foodAnalysis.components || [],  // ❌ 제거
-   riskFactors: ...,                             // ❌ 제거
-   riskFactorNotes: ...,                         // ❌ 제거
-   publicDatasets: supplementalPublicData,        // ❌ 제거
-   dataSources: ...,                              // ❌ 제거
  };
```

#### 3-5. 캐시 저장에서 제거 대상 (line 2831~2874)

```diff
  // ❌ 제거: 레시피 캐시
- cachePromises.push(this.supabaseService.saveSectionCache("recipe", ...));

  // ❌ 제거: 대안 캐시
- cachePromises.push(this.supabaseService.saveSectionCache("alternatives", ...));
```

### [MODIFY] [gemini.client.ts](file:///c:/kenny_work/260224_pigout_ko/backend/src/ai/utils/gemini.client.ts)

#### 3-6. `generateFinalAnalysisWithRecipes` 프롬프트 수정 (line 1807~1857)

**프롬프트에서 제거:**
- 항목 4 `recipe` (스마트 레시피) 전체 → 토큰 ~100개 절약
- 항목 5 `alternatives` (대체 음식 추천) 전체 → 토큰 ~80개 절약

**프롬프트에 추가:**
- `nutrition` 스키마에 `protein`, `carbs`, `fat`, `sodium`, `sugar` 포함 (현재 calories/summary/highlight만 요청)

```diff
  3. **nutrition (영양 정보)**:
     - calories: 1인분 대략적 칼로리 (숫자만)
+    - protein: 단백질 g (숫자만)
+    - carbs: 탄수화물 g (숫자만)
+    - fat: 지방 g (숫자만)
+    - sodium: 나트륨 mg (숫자만)
+    - sugar: 당류 g (숫자만)
     - summary: 영양 구성 한 줄 요약
     - highlight: 가장 돋보이는 영양 성분 1가지

- 4. **recipe (스마트 레시피)**: ...    ← 🚫 전체 제거
- 5. **alternatives (대체 음식 추천)**: ... ← 🚫 전체 제거
```

**반환 타입도 수정:**
```diff
  finalAnalysis: {
    pros: string[];
    cons: string[];
-   nutrition: { calories: number; summary: string; highlight: string; };
+   nutrition: { calories: number; protein: number; carbs: number; fat: number; sodium: number; sugar: number; summary: string; highlight: string; };
-   recipe: { substitutes: string; cookingMethod: string; intakeGuide: string; searchKeyword: string; };
-   alternatives: Array<{ name: string; reason: string; }>;
    summary: string;
  };
```

#### 3-7. `generateFinalAnalysisWithRecipes` 메서드 이름 변경 (선택사항)

`generateFinalAnalysis`로 이름 변경하고, 사용하지 않는 `recipeData` 매개변수 제거.

---

## 🔧 Phase 4: 프론트엔드 `onPartial[recipe]` → `onPartial[timing_guide]`로 변경 (예정)

### [MODIFY] [Result2.jsx](file:///c:/kenny_work/260224_pigout_ko/src/pages/Result2.jsx)

Phase 3에서 백엔드가 `partial[type=recipe]` 대신 `partial[type=timing_guide]`를 보내게 되므로, 프론트엔드도 맞춤 수정:

```diff
- case "recipe":
-   if (data.data.timing_guide || data.data.timingGuide) { ... }
-   break;
+ case "timing_guide":
+   const tg = data.data.timing_guide || data.data;
+   updated.timingGuide = {
+     recommendedTime: tg.bestTime || tg.recommendedTime || '점심',
+     avoidTime: tg.avoidTime || '취침 전',
+     reason: tg.reason || '',
+   };
+   break;
```

---

## 작업 순서 요약

| 순서 | Phase | 범위 | 상태 |
|:---:|:---:|---|:---:|
| 1 | Phase 1 | FE: onPartial/onResult 데이터 매핑 + 약물 UI 개선 | ✅ 완료 |
| 2 | Phase 2 | FE: 파이차트 동적 계산 | ⬜ 예정 |
| 3 | Phase 3 | **BE: recipe/alternatives/미사용 데이터 생성·전송·캐싱 제거** | ⬜ 예정 |
| 4 | Phase 4 | FE: recipe → timing_guide 타입 전환 | ⬜ 예정 |

---

## 예상 효과

| 항목 | 절감량 |
|---|---|
| **AI 프롬프트 토큰** | ~180 토큰 (recipe + alternatives 프롬프트 제거) |
| **외부 API 호출** | 레시피 API 1회 + YouTube API 1회 + 이미지 검색 3회 = **5건/분석당** 제거 |
| **네트워크 전송량** | result 이벤트 payload **~60% 경량화** |
| **캐시 DB 쓰기** | recipe, alternatives 섹션캐시 2건 제거 |

---

## 검증 방법

### 자동화 테스트
- 백엔드 수정 후 `npm run build` 성공 확인
- 프론트엔드에서 음식 분석 실행 → 브라우저 DevTools에서 SSE 이벤트 확인
  - `partial[type=timing_guide]` 이벤트 수신 확인
  - `partial[type=recipe]` 이벤트가 더 이상 오지 않는지 확인
  - `result` 이벤트에 recipe/alternatives/publicDatasets 등 미포함 확인

### 수동 검증
1. **food_rules 경로** (kimchi, 삼겹살 등 DB에 있는 음식): 장단점·영양·약물 상호작용·타이밍 가이드 정상 표시
2. **AI 순수 분석 경로** (DB에 없는 음식): 당류·나트륨 바가 0이 아닌 실제 값으로 표시
3. **파이 차트**: 지방/단백질/탄수화물 비율이 실제 데이터에 비례
4. **약물 상호작용**: danger(빨강)/caution(주황)/safe(초록) 3단계 정상 표시
