/**
 * food_rules 테이블 데이터 전체 검증
 */
import { createClient } from "@supabase/supabase-js";
import * as dotenv from "dotenv";

dotenv.config();

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

async function verifyFoodRulesData() {
  const { data, error } = await supabase
    .from("food_rules")
    .select("food_name, recipe, alternatives, timing_guide, image_url")
    .order("food_name");

  if (error || !data) {
    console.log("에러:", error?.message);
    return;
  }

  console.log("=== food_rules 데이터 전체 검증 ===\n");
  console.log(`전체 음식 수: ${data.length}개\n`);

  // 분류
  const missingRecipe: string[] = [];
  const missingAlternatives: string[] = [];
  const missingTimingGuide: string[] = [];
  const missingImage: string[] = [];
  const complete: string[] = [];

  for (const food of data) {
    const hasRecipe =
      food.recipe &&
      Object.keys(food.recipe).length > 0 &&
      food.recipe.healthyTip;
    const hasAlternatives =
      food.alternatives &&
      Array.isArray(food.alternatives) &&
      food.alternatives.length > 0;
    const hasTimingGuide =
      food.timing_guide && Object.keys(food.timing_guide).length > 0;
    const hasImage = food.image_url && food.image_url.length > 0;

    if (!hasRecipe) missingRecipe.push(food.food_name);
    if (!hasAlternatives) missingAlternatives.push(food.food_name);
    if (!hasTimingGuide) missingTimingGuide.push(food.food_name);
    if (!hasImage) missingImage.push(food.food_name);

    if (hasRecipe && hasAlternatives && hasTimingGuide && hasImage) {
      complete.push(food.food_name);
    }
  }

  console.log("=== 누락 현황 ===");
  console.log(`✅ 완전한 데이터: ${complete.length}개`);
  console.log(`❌ 레시피 누락: ${missingRecipe.length}개`);
  console.log(`❌ 대체음식 누락: ${missingAlternatives.length}개`);
  console.log(`❌ 타이밍가이드 누락: ${missingTimingGuide.length}개`);
  console.log(`❌ 이미지 누락: ${missingImage.length}개\n`);

  if (missingRecipe.length > 0) {
    console.log("=== 레시피 누락 음식 ===");
    missingRecipe.forEach((name, i) => console.log(`${i + 1}. ${name}`));
    console.log("");
  }

  if (missingImage.length > 0) {
    console.log("=== 이미지 누락 음식 ===");
    missingImage.forEach((name, i) => console.log(`${i + 1}. ${name}`));
  }
}

verifyFoodRulesData();
