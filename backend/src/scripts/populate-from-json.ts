/**
 * 미리 생성된 JSON 데이터를 food_rules 테이블에 업데이트하는 스크립트
 *
 * 실행 방법:
 *   npx ts-node src/scripts/populate-from-json.ts [jsonFilePath]
 */

import { createClient } from "@supabase/supabase-js";
import * as fs from "fs";
import * as path from "path";
import * as dotenv from "dotenv";

// 환경 변수 로드
dotenv.config({ path: path.join(__dirname, "../../.env") });

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

async function searchYoutubeImage(foodName: string): Promise<string | null> {
  try {
    const apiKey = process.env.GOOGLE_API_KEY;
    const searchEngineId = process.env.GOOGLE_SEARCH_ENGINE_ID;

    if (!apiKey || !searchEngineId) return null;

    const query = encodeURIComponent(`${foodName} 레시피`);
    const url = `https://www.googleapis.com/customsearch/v1?key=${apiKey}&cx=${searchEngineId}&q=${query}&searchType=image&num=1`;

    const response = await fetch(url);
    const data = await response.json();

    if (data.items && data.items.length > 0) {
      return data.items[0].link;
    }
    return null;
  } catch (error) {
    console.error(`이미지 검색 실패 (${foodName}):`, error.message);
    return null;
  }
}

async function main() {
  const jsonPath = process.argv[2] || "data/food_rules_batch_0.json";
  const absolutePath = path.resolve(process.cwd(), jsonPath);

  console.log(`=== JSON 데이터 DB 업데이트 시작: ${jsonPath} ===\n`);

  if (!fs.existsSync(absolutePath)) {
    console.error(`파일을 찾을 수 없습니다: ${absolutePath}`);
    process.exit(1);
  }

  const fileContent = fs.readFileSync(absolutePath, "utf-8");
  const items = JSON.parse(fileContent);

  console.log(`처리할 항목 수: ${items.length}개\n`);

  let successCount = 0;
  let failCount = 0;

  for (const item of items) {
    const { food_name, recipe, alternatives, timing_guide } = item;
    console.log(`[${food_name}] 처리 중...`);

    // 1. 이미지 검색 (옵션)
    // const imageUrl = await searchYoutubeImage(food_name);
    // console.log(`  - 이미지: ${imageUrl || "검색 실패"}`);

    const updateData: any = {
      recipe,
      alternatives,
      timing_guide,
    };

    // if (imageUrl) {
    //   updateData.image_url = imageUrl;
    // }

    const { error } = await supabase
      .from("food_rules")
      .update(updateData)
      .eq("food_name", food_name);

    if (error) {
      console.error(`  ❌ 업데이트 실패: ${error.message}`);
      failCount++;
    } else {
      console.log(`  ✅ 업데이트 완료`);
      successCount++;
    }

    // API 제한 고려하여 약간 딜레이 (이미지 검색 시)
    // await new Promise(resolve => setTimeout(resolve, 500));
  }

  console.log("\n=== 완료 ===");
  console.log(`성공: ${successCount}개`);
  console.log(`실패: ${failCount}개`);
}

main().catch(console.error);
