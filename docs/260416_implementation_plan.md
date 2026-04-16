# Result2 상세분석 누락 문제 종합 수정

## 문제 요약

Result2(상세분석) 페이지가 특정 경로에서 분석 데이터를 올바르게 표시하지 못하는 문제가 발생하고 있습니다.

## 핵심 문제 분석

### 🔴 문제 1: food-rules(DB 규칙 기반) 경로에서 `timingGuide` 필드 매핑 누락

**백엔드** `food.service.ts` 1635~1648줄에서 `timingGuide`를 별도 partial로 전송하고 있지만,
1667~1677줄의 `ruleDetailedAnalysis` 최종 결과 객체에는 `timingGuide`가 포함되지 않고 있습니다.

```diff
// 현재 ruleDetailedAnalysis (1667-1677줄)
const ruleDetailedAnalysis = {
  nutrition: { ... },
  pros: finalResult.pros,
  cons: finalResult.cons,
  interactions: interactions,
  summary: finalResult.summary,
+ timingGuide: timingGuideData,          // ← 누락됨
+ servingSize: servingObj || parseServingSize(foodRule.servingSize || inferServingSize(foodName)),
};
```

> [!IMPORTANT]
> `result` 이벤트의 `detailedAnalysis`에 `timingGuide`와 `servingSize`가 빠져있어, 프론트엔드 `onResult` 핸들러에서 최종 데이터를 병합할 때 partial로 받은 데이터가 덮어씌워질 수 있습니다.

### 🔴 문제 2: food-rules 경로에서 `nutrition` 필드 형식 불일치

food-rules 경로의 `ruleDetailedAnalysis.nutrition` 객체에 `calories`, `protein` 등의 숫자 필드가 없고 `servingSize`도 문자열 형태(`"100g"`)입니다. 반면 프론트엔드 Result2.jsx는 `detailedAnalysis.nutrition.calories` 같은 숫자 필드를 직접 참조합니다 (689~741줄).

```diff
// 현재
nutrition: {
  ...foodRule.nutrients,        // 이 안에 calories, protein 등은 있으나 문자열 가능성
  servingSize: foodRule.servingSize || inferServingSize(foodName),  // 문자열
  dataSource: "food_rules DB",
},

// 수정 필요 → 숫자 변환 보장
nutrition: {
+ calories: parseFloat(foodRule.nutrients?.calories) || 0,
+ protein: parseFloat(foodRule.nutrients?.protein) || 0,
+ carbs: parseFloat(foodRule.nutrients?.carbs) || 0,
+ fat: parseFloat(foodRule.nutrients?.fat) || 0,
+ sodium: parseFloat(foodRule.nutrients?.sodium) || 0,
+ sugar: parseFloat(foodRule.nutrients?.sugar) || 0,
+ fiber: parseFloat(foodRule.nutrients?.fiber) || 0,
+ potassium: parseFloat(foodRule.nutrients?.potassium) || 0,
  servingSize: foodRule.servingSize || inferServingSize(foodName),
  dataSource: "food_rules DB",
},
```

### 🔴 문제 3: `servingSize` 객체 형식 미전달 (food-rules 경로)

프론트엔드 `Result2.jsx` 804줄에서 `detailedAnalysis.servingSize.amount`와 `.unit`을 직접 참조하지만, food-rules 경로의 `ruleDetailedAnalysis`에는 `servingSize` 객체가 아예 없습니다.

### 🟡 문제 4: 프론트엔드 `onResult` 핸들러에서 `interactions` 병합 경로 불완전

`Result2.jsx` 207~240줄 `onResult` 핸들러에서 `interactions`를 최종 병합할 때, food-rules 경로의 응답 형태(`detailedAnalysis.interactions`)를 정확히 매핑하고 있지만, `timingGuide`는 `onPartial`의 `timing_guide` 타입으로만 수신되고 `onResult`에서 별도 병합 로직이 없습니다. `onResult`에서 `detailedAnalysis`를 spread하므로 `timingGuide`가 `detailedAnalysis`에만 있으면 자동 병합되지만, **현재 food-rules 경로의 `ruleDetailedAnalysis`에는 `timingGuide`가 빠져있어 `onPartial`로 받은 것만으로 렌더링**됩니다. 이는 정상이나, `onResult`의 최종 병합 시 `prev` 상태의 `timingGuide`가 지워지지 않도록 확인이 필요합니다.

### 🟡 문제 5: `timing_guide` partial의 `recommendedTime`으로의 매핑

`Result2.jsx` 189~197줄에서 `onPartial` → `timing_guide` 수신 시 `bestTime`을  `recommendedTime`으로 매핑하고 있습니다. 그런데 `Result2.jsx` 656줄 렌더링에서는 `timingGuide.recommendedTime`과 비교합니다. food-rules 경로에서는 `bestTime`을 직접 반환하므로 매핑이 필요합니다. **현재 매핑 로직은 존재**하지만 시간값이 "오전/점심/저녁" 대신 "아침 식사 후" 같은 서술형으로 올 경우 exact match가 실패하여 모두 "보통"으로 표시됩니다.

---

## 수정 계획

### [MODIFY] [food.service.ts](file:///c:/kenny_work/260224_pigout_ko/backend/src/food/food.service.ts)

#### 변경 1: `ruleDetailedAnalysis` 객체에 누락 필드 추가 (1667~1677줄)

- `timingGuide`, `servingSize`, `dataSources` 필드 추가
- `nutrition` 내 숫자 변환 보장

#### 변경 2: `timingGuide.bestTime` 정규화 (1636~1648줄)

- AI 또는 DB에서 반환되는 bestTime을 "오전/점심/저녁" 중 하나로 정규화
- Result2 프론트엔드가 exact match로 비교하므로 필수

---

### [MODIFY] [Result2.jsx](file:///c:/kenny_work/260224_pigout_ko/src/pages/Result2.jsx)

#### 변경 1: `onResult` 핸들러 보강 (207~240줄)

- `timingGuide`가 `detailedAnalysis`에 포함되어 있을 때 기존 partial 데이터와 올바르게 병합
- `servingSize` 객체를 항상 보장 (fallback)

#### 변경 2: 타이밍 가이드 렌더링에 includes 매칭 추가 (655~674줄)

- exact match 대신 includes 비교로 변경하여 "오전 식사 후" → "오전" 매칭 가능

---

## 검증 계획

### 수동 검증
1. food-rules DB에 등록된 음식(예: 삼겹살, 김치찌개 등)으로 분석 → Result2에서 장단점, 영양, 타이밍, 권장섭취량, 약물 상호작용 카드 모두 표시되는지 확인
2. food-rules에 없는 음식으로 분석 → AI 분석 경로에서도 동일한 카드가 모두 표시되는지 확인
3. 약물 등록 없는 사용자 → 약물 상호작용 섹션 숨김 + 나머지 섹션 정상 표시 확인

