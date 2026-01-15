/**
 * food_rules 테이블의 nutrients 필드 형식 및 expert_advice 확인
 */
import { createClient } from "@supabase/supabase-js";
import * as dotenv from "dotenv";

dotenv.config();

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

async function checkDataQuality() {
  const { data, error } = await supabase
    .from("food_rules")
    .select("food_name, nutrients, expert_advice")
    .limit(10); // 샘플 10개만

  if (error || !data) {
    console.log("에러:", error?.message);
    return;
  }

  console.log("=== Nutrients 데이터 형식 샘플 ===");
  data.forEach((item) => {
    console.log(`[${item.food_name}]`);
    console.log("  Nutrients:", JSON.stringify(item.nutrients));
    console.log("  Expert Advice:", item.expert_advice ? "있음" : "없음");
  });
}

checkDataQuality();
