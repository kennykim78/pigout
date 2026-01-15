/**
 * 업데이트가 필요한 음식 목록 조회
 */
import { createClient } from "@supabase/supabase-js";
import * as dotenv from "dotenv";

dotenv.config();

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

async function listFoodsNeedingUpdate() {
  const { data } = await supabase
    .from("food_rules")
    .select("food_name, recipe")
    .order("food_name");

  if (!data) {
    console.log("데이터 없음");
    return;
  }

  const needUpdate = data.filter((d) => {
    // recipe가 없거나 빈 객체이거나 healthyTip이 없는 경우
    const hasValidRecipe =
      d.recipe && Object.keys(d.recipe).length > 0 && d.recipe.healthyTip;
    return !hasValidRecipe;
  });

  console.log(
    "=== 업데이트 필요한 음식 목록 (" + needUpdate.length + "개) ===\n"
  );
  needUpdate.forEach((d, i) => {
    console.log(`${i + 1}. ${d.food_name}`);
  });
}

listFoodsNeedingUpdate();
