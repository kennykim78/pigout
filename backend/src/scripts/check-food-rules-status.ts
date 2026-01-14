/**
 * food_rules 테이블 상태 확인 스크립트
 */

import { createClient } from "@supabase/supabase-js";
import * as dotenv from "dotenv";
import * as path from "path";

dotenv.config({ path: path.join(__dirname, "../../.env") });

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

async function checkStatus() {
  console.log("=== food_rules 테이블 상태 확인 ===\n");

  // 전체 개수
  const { count: total } = await supabase
    .from("food_rules")
    .select("*", { count: "exact", head: true });

  console.log("전체 음식 수: " + total + "개\n");

  // 확장 필드가 있는 음식 개수
  const { data } = await supabase
    .from("food_rules")
    .select("food_name, recipe, alternatives, timing_guide, image_url")
    .limit(100);

  let hasRecipe = 0;
  let hasAlternatives = 0;
  let hasTiming = 0;
  let hasImage = 0;

  if (data) {
    for (const food of data) {
      if (food.recipe && Object.keys(food.recipe).length > 0) hasRecipe++;
      if (food.alternatives && food.alternatives.length > 0) hasAlternatives++;
      if (food.timing_guide && Object.keys(food.timing_guide).length > 0)
        hasTiming++;
      if (food.image_url) hasImage++;
    }
  }

  console.log("확장 데이터 현황:");
  console.log("- 레시피: " + hasRecipe + "개");
  console.log("- 대체음식: " + hasAlternatives + "개");
  console.log("- 타이밍가이드: " + hasTiming + "개");
  console.log("- 이미지: " + hasImage + "개");

  // 첫 5개 음식 상세
  console.log("\n첫 5개 음식 상세:");
  if (data) {
    for (let i = 0; i < Math.min(5, data.length); i++) {
      const f = data[i];
      console.log(
        "- " +
          f.food_name +
          ": recipe=" +
          (f.recipe && Object.keys(f.recipe).length > 0 ? "O" : "X") +
          ", alt=" +
          (f.alternatives?.length || 0) +
          ", timing=" +
          (f.timing_guide && Object.keys(f.timing_guide).length > 0 ? "O" : "X")
      );
    }
  }
}

checkStatus().catch(console.error);
