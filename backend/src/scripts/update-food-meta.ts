/**
 * food_meta_update.json 데이터를 읽어 food_rules 테이블 업데이트
 */
import { createClient } from "@supabase/supabase-js";
import * as fs from "fs";
import * as path from "path";
import * as dotenv from "dotenv";

dotenv.config();

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

async function updateMeta() {
  const jsonPath = path.join(__dirname, "../../data/food_meta_update.json");

  if (!fs.existsSync(jsonPath)) {
    console.error("데이터 파일이 없습니다:", jsonPath);
    return;
  }

  const items = JSON.parse(fs.readFileSync(jsonPath, "utf-8"));
  console.log(`총 ${items.length}개 항목 업데이트 시작...`);

  let success = 0;
  let fail = 0;

  for (const item of items) {
    const { food_name, synonyms, allergens } = item;

    // synonyms와 allergens만 업데이트
    const { error } = await supabase
      .from("food_rules")
      .update({
        synonyms: synonyms,
        allergens: allergens,
      })
      .eq("food_name", food_name);

    if (!error) {
      process.stdout.write("."); // 진행 표시
      success++;
    } else {
      console.log(`\n❌ ${food_name} 실패: ${error.message}`);
      fail++;
    }

    // 속도 조절
    await new Promise((resolve) => setTimeout(resolve, 50));
  }

  console.log(`\n=== 완료 ===`);
  console.log(`성공: ${success}, 실패: ${fail}`);
}

updateMeta();
