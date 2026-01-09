/**
 * 🆕 food_rules nutrients 마이그레이션 스크립트
 *
 * 목적: 기존 문자열 형식의 영양 데이터를 숫자형으로 변환
 *
 * 실행: npx ts-node src/scripts/migrate-food-rules.ts
 *
 * 기존 형식:
 * {
 *   "calories": "130kcal/100g",
 *   "protein": "2.7g",
 *   "carbs": "28g",
 *   ...
 * }
 *
 * 변환 형식:
 * {
 *   "calories": 130,
 *   "protein": 2.7,
 *   "carbs": 28,
 *   "fat": 0.3,
 *   "fiber": 0.4,
 *   "sodium": 1,
 *   "potassium": 29,
 *   "sugar": 0.1,
 *   "servingSize": "100g"
 * }
 */

import { createClient } from "@supabase/supabase-js";
import * as dotenv from "dotenv";
import * as path from "path";

// 환경변수 로드 (.env 파일 경로 명시 - backend/.env)
dotenv.config({ path: path.resolve(__dirname, "../../../.env") });

// 환경변수가 없으면 상위 폴더에서 재시도
if (!process.env.SUPABASE_URL) {
  dotenv.config({ path: path.resolve(__dirname, "../../.env") });
}

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error(
    "❌ SUPABASE_URL 또는 SUPABASE_SERVICE_ROLE_KEY가 설정되지 않았습니다."
  );
  console.error("   현재 환경변수:", {
    SUPABASE_URL: SUPABASE_URL ? "설정됨" : "없음",
    SUPABASE_KEY: SUPABASE_KEY ? "설정됨" : "없음",
  });
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

/**
 * 문자열에서 숫자 추출
 * "130kcal/100g" -> 130
 * "2.7g" -> 2.7
 * "1mg" -> 1
 */
function parseNutrientValue(value: string | number | undefined): number {
  if (value === undefined || value === null) return 0;
  if (typeof value === "number") return value;

  const cleaned = String(value).trim();
  const match = cleaned.match(/^([\d.]+)/);
  return match ? parseFloat(match[1]) : 0;
}

/**
 * 1회 제공량 추출
 * "130kcal/100g" -> "100g"
 * "28g" -> null (기본값 사용)
 */
function extractServingSize(caloriesStr: string | undefined): string {
  if (!caloriesStr) return "100g";

  const match = String(caloriesStr).match(/\/(\d+\s*[gml]+)/i);
  return match ? match[1].replace(/\s/g, "") : "100g";
}

/**
 * 기존 nutrients를 숫자형으로 변환
 */
function convertNutrients(oldNutrients: any): any {
  if (!oldNutrients) return null;

  // 이미 숫자형인지 확인
  if (typeof oldNutrients.calories === "number") {
    console.log("  → 이미 숫자형 데이터");
    return oldNutrients;
  }

  const servingSize = extractServingSize(oldNutrients.calories);

  return {
    calories: parseNutrientValue(oldNutrients.calories),
    protein: parseNutrientValue(oldNutrients.protein),
    carbs: parseNutrientValue(oldNutrients.carbs),
    fat: parseNutrientValue(oldNutrients.fat),
    fiber: parseNutrientValue(oldNutrients.fiber),
    sodium: parseNutrientValue(oldNutrients.sodium),
    potassium: parseNutrientValue(oldNutrients.potassium),
    sugar: parseNutrientValue(oldNutrients.sugar),
    servingSize: servingSize,
  };
}

/**
 * 메인 마이그레이션 함수
 */
async function migrateFoodRules() {
  console.log("=".repeat(60));
  console.log("🔄 food_rules nutrients 마이그레이션 시작");
  console.log("=".repeat(60));

  // 1. 모든 food_rules 조회
  const { data: foodRules, error } = await supabase
    .from("food_rules")
    .select("*")
    .order("food_name");

  if (error) {
    console.error("❌ food_rules 조회 실패:", error.message);
    return;
  }

  if (!foodRules || foodRules.length === 0) {
    console.log("⚠️ food_rules 데이터가 없습니다.");
    return;
  }

  console.log(`📊 총 ${foodRules.length}개의 food_rules 발견\n`);

  // 2. 현재 데이터 분석 (변환 전)
  console.log("📋 현재 데이터 샘플:");
  console.log("-".repeat(60));

  const sample = foodRules.slice(0, 3);
  for (const rule of sample) {
    console.log(`\n🍽️ ${rule.food_name}:`);
    console.log(`  nutrients:`, JSON.stringify(rule.nutrients, null, 2));
  }

  console.log("\n" + "-".repeat(60));

  // 3. 변환 시뮬레이션 (dry-run)
  console.log("\n🔍 변환 시뮬레이션 (미리보기):");
  console.log("-".repeat(60));

  let needsMigration = 0;
  let alreadyNumeric = 0;
  let noNutrients = 0;

  for (const rule of foodRules) {
    if (!rule.nutrients) {
      noNutrients++;
      continue;
    }

    if (typeof rule.nutrients.calories === "number") {
      alreadyNumeric++;
      continue;
    }

    needsMigration++;

    // 처음 3개만 미리보기 출력
    if (needsMigration <= 3) {
      const converted = convertNutrients(rule.nutrients);
      console.log(`\n🍽️ ${rule.food_name}:`);
      console.log(
        `  기존: calories=${rule.nutrients.calories}, protein=${rule.nutrients.protein}`
      );
      console.log(
        `  변환: calories=${converted.calories}, protein=${converted.protein}, servingSize=${converted.servingSize}`
      );
    }
  }

  console.log("\n" + "=".repeat(60));
  console.log(`📊 분석 결과:`);
  console.log(`  - 마이그레이션 필요: ${needsMigration}개`);
  console.log(`  - 이미 숫자형: ${alreadyNumeric}개`);
  console.log(`  - nutrients 없음: ${noNutrients}개`);
  console.log("=".repeat(60));

  // 4. 사용자 확인
  if (needsMigration === 0) {
    console.log("\n✅ 마이그레이션이 필요한 데이터가 없습니다.");
    return;
  }

  // 환경변수로 자동 실행 여부 확인
  const autoRun = process.env.AUTO_MIGRATE === "true";

  if (!autoRun) {
    console.log("\n⚠️ 실제 마이그레이션을 실행하려면:");
    console.log(
      "   AUTO_MIGRATE=true npx ts-node src/scripts/migrate-food-rules.ts"
    );
    console.log("\n현재는 미리보기만 출력합니다.");
    return;
  }

  // 5. 실제 마이그레이션 실행
  console.log("\n🚀 마이그레이션 실행 중...\n");

  let success = 0;
  let failed = 0;

  for (const rule of foodRules) {
    if (!rule.nutrients || typeof rule.nutrients.calories === "number") {
      continue;
    }

    const converted = convertNutrients(rule.nutrients);

    const { error: updateError } = await supabase
      .from("food_rules")
      .update({ nutrients: converted })
      .eq("id", rule.id);

    if (updateError) {
      console.error(`❌ ${rule.food_name}: ${updateError.message}`);
      failed++;
    } else {
      console.log(`✅ ${rule.food_name}`);
      success++;
    }
  }

  console.log("\n" + "=".repeat(60));
  console.log("📊 마이그레이션 완료:");
  console.log(`  - 성공: ${success}개`);
  console.log(`  - 실패: ${failed}개`);
  console.log("=".repeat(60));
}

// 실행
migrateFoodRules()
  .then(() => {
    console.log("\n✨ 스크립트 완료");
    process.exit(0);
  })
  .catch((error) => {
    console.error("❌ 스크립트 오류:", error);
    process.exit(1);
  });
