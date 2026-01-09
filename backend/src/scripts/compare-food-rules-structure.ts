/**
 * food_rules DB 구조와 Result2 기대 구조 비교 분석
 *
 * 실행: npx ts-node src/scripts/compare-food-rules-structure.ts
 */

import { createClient } from "@supabase/supabase-js";
import * as dotenv from "dotenv";
import * as path from "path";
import * as fs from "fs";

// 환경변수 로드
dotenv.config({ path: path.resolve(__dirname, "../../../.env") });
if (!process.env.SUPABASE_URL) {
  dotenv.config({ path: path.resolve(__dirname, "../../.env") });
}

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY!
);

// Result2가 기대하는 데이터 구조 (detailedAnalysis)
const RESULT2_EXPECTED_STRUCTURE = {
  // 장단점 (TagCloudSection)
  pros: "string[] - 장점 태그 배열 (예: ['고단백', '비타민B풍부'])",
  cons: "string[] - 단점 태그 배열 (예: ['나트륨주의', '고칼로리'])",
  goodPoints: "string[] - pros의 별칭",
  badPoints: "string[] - cons의 별칭",

  // 영양 정보 (NutritionSection, PersonalizedPortionSection)
  nutrition: {
    calories: "number - 칼로리 (kcal)",
    protein: "number - 단백질 (g)",
    carbs: "number - 탄수화물 (g)",
    fat: "number - 지방 (g)",
    sodium: "number - 나트륨 (mg)",
    sugar: "number - 당류 (g)",
    fiber: "number - 식이섬유 (g)",
    potassium: "number - 칼륨 (mg)",
    summary: "string - 영양 요약",
    highlight: "string - 주요 특징",
    servingSize: "string - 1회 제공량 (예: '100g')",
  },

  // 서빙 사이즈 (PersonalizedPortionSection)
  servingSize: {
    amount: "number - 수량 (예: 100)",
    unit: "string - 단위 (예: 'g')",
  },

  // 위험 요소 (TimingGuideSection, NutritionSection)
  riskFactors: {
    highSodium: "boolean - 고나트륨",
    highSugar: "boolean - 고당류",
    highFat: "boolean - 고지방",
    highCholesterol: "boolean - 고콜레스테롤",
    caffeine: "boolean - 카페인 함유",
    alcohol: "boolean - 알코올 함유",
  },

  // 약물 상호작용 (DrugInteractionSection)
  medicalAnalysis: {
    drug_food_interactions:
      "Array<{medicine_name, risk_level, interaction_description, recommendation}>",
  },

  // 레시피 (SmartRecipeSection)
  recipe: {
    substitutes: "string - 대체 재료 팁",
    cookingMethod: "string - 건강한 조리법",
    intakeGuide: "string - 섭취 가이드",
    searchKeyword: "string - YouTube 검색 키워드",
    videoId: "string - YouTube 비디오 ID (optional)",
  },

  // 대체 음식 (AlternativeFoodSection)
  alternatives: "Array<{name, reason, imageUrl}>",

  // 종합 분석 (FinalAnalysisSection)
  summary: "string - 종합 요약",
  expertAdvice: "string - 전문가 조언",

  // 기타
  warnings: "string[] - 경고 메시지",
  cookingTips: "string[] - 조리 팁",
};

async function compareStructure() {
  console.log("=".repeat(80));
  console.log("🔍 food_rules DB 구조 vs Result2 기대 구조 비교 분석");
  console.log("=".repeat(80));

  // DB에서 샘플 데이터 조회
  const { data, error } = await supabase
    .from("food_rules")
    .select("*")
    .limit(3);

  if (error || !data || data.length === 0) {
    console.error("DB 조회 실패:", error?.message);
    return;
  }

  console.log(`\n📊 샘플 데이터 ${data.length}개 조회됨\n`);

  // 첫 번째 샘플의 전체 구조 분석
  const sample = data[0];

  console.log("=".repeat(80));
  console.log("1️⃣ food_rules DB 테이블 컬럼 구조");
  console.log("=".repeat(80));

  const dbColumns = Object.keys(sample);
  console.log("\n컬럼 목록:", dbColumns.join(", "));

  console.log("\n각 컬럼 상세:");
  for (const col of dbColumns) {
    const value = sample[col];
    const type = typeof value;
    const preview =
      value === null
        ? "null"
        : type === "object"
        ? JSON.stringify(value).substring(0, 100) + "..."
        : String(value).substring(0, 50);
    console.log(`  - ${col}: [${type}] ${preview}`);
  }

  console.log("\n" + "=".repeat(80));
  console.log(
    "2️⃣ food_rules에서 Result2로 매핑되는 구조 (food.service.ts 기준)"
  );
  console.log("=".repeat(80));

  // 현재 getFoodRule 함수의 매핑
  const currentMapping = {
    "DB: base_score": "→ baseScore",
    "DB: summary": "→ summary",
    "DB: pros": "→ pros (문자열, 줄바꿈으로 분리)",
    "DB: cons": "→ cons (문자열, 줄바꿈으로 분리)",
    "DB: expert_advice": "→ expertAdvice",
    "DB: nutrients": "→ nutrients (JSON 객체)",
    "DB: disease_analysis": "→ diseaseAnalysis (JSON 객체)",
    "DB: warnings": "→ warnings (배열)",
    "DB: cooking_tips": "→ cookingTips (배열)",
  };

  console.log("\n현재 매핑:");
  for (const [from, to] of Object.entries(currentMapping)) {
    console.log(`  ${from} ${to}`);
  }

  console.log("\n" + "=".repeat(80));
  console.log("3️⃣ 구조 비교 분석 (불일치 항목)");
  console.log("=".repeat(80));

  const issues: any[] = [];

  // nutrients 구조 분석
  if (sample.nutrients) {
    console.log("\n📦 nutrients 구조:");
    const nutrientKeys = Object.keys(sample.nutrients);
    console.log("  DB 필드:", nutrientKeys.join(", "));

    const expectedNutrientKeys = [
      "calories",
      "protein",
      "carbs",
      "fat",
      "sodium",
      "sugar",
      "fiber",
      "potassium",
      "servingSize",
    ];
    const missingKeys = expectedNutrientKeys.filter(
      (k) => !nutrientKeys.includes(k)
    );
    const extraKeys = nutrientKeys.filter(
      (k) => !expectedNutrientKeys.includes(k)
    );

    if (missingKeys.length > 0) {
      issues.push({
        field: "nutrients",
        issue: "누락된 필드",
        keys: missingKeys,
      });
      console.log("  ⚠️ 누락된 필드:", missingKeys.join(", "));
    }
    if (extraKeys.length > 0) {
      console.log("  ℹ️ 추가 필드:", extraKeys.join(", "));
    }

    // 타입 확인
    for (const key of nutrientKeys) {
      const value = sample.nutrients[key];
      const type = typeof value;
      if (
        [
          "calories",
          "protein",
          "carbs",
          "fat",
          "sodium",
          "sugar",
          "fiber",
          "potassium",
        ].includes(key)
      ) {
        if (type !== "number") {
          issues.push({
            field: `nutrients.${key}`,
            issue: "타입 불일치",
            expected: "number",
            actual: type,
            value,
          });
        }
      }
    }
  }

  // pros/cons 구조 분석
  console.log("\n📦 pros/cons 구조:");
  console.log(`  pros 타입: ${typeof sample.pros}`);
  console.log(`  cons 타입: ${typeof sample.cons}`);

  if (typeof sample.pros === "string") {
    console.log("  ℹ️ pros는 문자열 (줄바꿈으로 분리 필요)");
    const prosArray = sample.pros.split("\n").filter((p: string) => p.trim());
    console.log(`  → 배열 변환 시 ${prosArray.length}개 항목`);
  }

  // disease_analysis 구조 분석
  if (sample.disease_analysis) {
    console.log("\n📦 disease_analysis 구조:");
    const diseases = Object.keys(sample.disease_analysis);
    console.log(
      "  지원 질병:",
      diseases.slice(0, 5).join(", ") + (diseases.length > 5 ? "..." : "")
    );

    const sampleDisease = sample.disease_analysis[diseases[0]];
    if (sampleDisease) {
      console.log(
        "  질병별 데이터 예시:",
        JSON.stringify(sampleDisease, null, 2)
      );
    }
  }

  // Result2에서 필요하지만 food_rules에 없는 필드
  console.log("\n📦 Result2에서 필요하지만 food_rules에 없는 필드:");
  const missingFromFoodRules = [
    "riskFactors - 위험 요소 (highSodium, highFat 등)",
    "medicalAnalysis - 약물 상호작용 (AI 생성 필요)",
    "recipe - 레시피 팁 (AI 생성 필요)",
    "alternatives - 대체 음식 (AI 생성 필요)",
    "servingSize - 객체 형태 ({amount, unit})",
  ];

  for (const item of missingFromFoodRules) {
    console.log(`  - ${item}`);
  }

  console.log("\n" + "=".repeat(80));
  console.log("4️⃣ 권장 수정 사항");
  console.log("=".repeat(80));

  const recommendations = [
    {
      priority: "높음",
      item: "riskFactors 자동 생성",
      description:
        "nutrients 기반으로 highSodium, highFat, highSugar 등을 자동 계산",
      location: "food.service.ts - food_rules 분기에서 partial 이벤트 전송 시",
    },
    {
      priority: "중간",
      item: "servingSize 객체 변환",
      description:
        "nutrients.servingSize ('100g') → {amount: 100, unit: 'g'} 변환",
      location: "food.service.ts 또는 Result2.jsx",
    },
    {
      priority: "낮음",
      item: "pros/cons 배열 변환",
      description: "이미 처리됨 - split('\\n')으로 배열화",
      location: "food.service.ts",
    },
  ];

  console.log("\n권장 수정:");
  for (const rec of recommendations) {
    console.log(`\n[${rec.priority}] ${rec.item}`);
    console.log(`  설명: ${rec.description}`);
    console.log(`  위치: ${rec.location}`);
  }

  // 리포트 저장
  const report = {
    sampleData: data[0],
    dbColumns,
    result2ExpectedStructure: RESULT2_EXPECTED_STRUCTURE,
    issues,
    recommendations,
  };

  const outputPath = path.resolve(
    __dirname,
    "../../../food-rules-structure-report.json"
  );
  fs.writeFileSync(outputPath, JSON.stringify(report, null, 2), "utf-8");
  console.log(`\n📄 상세 리포트 저장: ${outputPath}`);

  console.log("\n" + "=".repeat(80));
  console.log("✅ 분석 완료");
  console.log("=".repeat(80));
}

compareStructure()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("오류:", err);
    process.exit(1);
  });
