/**
 * JSON 파일에서 이미지 URL을 읽어 food_rules 테이블에 업데이트
 */
import { createClient } from "@supabase/supabase-js";
import * as fs from "fs";
import * as dotenv from "dotenv";

dotenv.config();

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

async function updateImagesFromJson(jsonPath: string) {
  console.log(`=== 이미지 URL 업데이트 시작: ${jsonPath} ===\n`);

  const rawData = fs.readFileSync(jsonPath, "utf-8");
  const items = JSON.parse(rawData) as Array<{
    food_name: string;
    image_url: string;
  }>;

  console.log(`처리할 항목 수: ${items.length}개\n`);

  let successCount = 0;
  let errorCount = 0;

  for (const item of items) {
    try {
      const { data, error } = await supabase
        .from("food_rules")
        .update({ image_url: item.image_url })
        .eq("food_name", item.food_name)
        .select();

      if (error) {
        console.log(`❌ ${item.food_name}: ${error.message}`);
        errorCount++;
      } else if (data && data.length > 0) {
        console.log(`✅ ${item.food_name}`);
        successCount++;
      } else {
        console.log(`⚠️ ${item.food_name}: DB에 없음`);
        errorCount++;
      }
    } catch (err: any) {
      console.log(`❌ ${item.food_name}: ${err.message}`);
      errorCount++;
    }
  }

  console.log(`\n=== 완료 ===`);
  console.log(`성공: ${successCount}개`);
  console.log(`실패: ${errorCount}개`);
}

const jsonPath = process.argv[2] || "data/food_images_remaining.json";
updateImagesFromJson(jsonPath);
