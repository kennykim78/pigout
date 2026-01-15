/**
 * food_rules 테이블에 이미지 URL 직접 업데이트
 * 10개 음식: 갈비, 갈비탕, 감자, 감자탕, 감자튀김, 견과류, 계란, 계란말이, 계란찜, 고구마
 */
import { createClient } from "@supabase/supabase-js";
import * as dotenv from "dotenv";

dotenv.config();

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

// 10개 음식별 이미지 URL (Pixabay - 실제 접근 가능한 URL)
const foodImages: Record<string, string> = {
  갈비: "https://cdn.pixabay.com/photo/2016/06/28/17/32/korean-bbq-1485555_640.jpg",
  갈비탕: "https://cdn.pixabay.com/photo/2019/10/25/09/19/soup-4576441_640.jpg",
  감자: "https://cdn.pixabay.com/photo/2016/08/11/08/43/potatoes-1585060_640.jpg",
  감자탕:
    "https://cdn.pixabay.com/photo/2023/01/05/10/42/pork-backbone-stew-7698888_640.jpg",
  감자튀김:
    "https://cdn.pixabay.com/photo/2016/11/20/09/06/french-fries-1842007_640.jpg",
  견과류: "https://cdn.pixabay.com/photo/2017/09/23/16/50/nuts-2778554_640.jpg",
  계란: "https://cdn.pixabay.com/photo/2016/07/23/15/24/egg-1536990_640.jpg",
  계란말이:
    "https://cdn.pixabay.com/photo/2019/03/22/22/05/egg-rolls-4074396_640.jpg",
  계란찜:
    "https://cdn.pixabay.com/photo/2020/05/17/04/22/korean-food-5179762_640.jpg",
  고구마:
    "https://cdn.pixabay.com/photo/2018/01/13/19/02/sweet-potato-3081259_640.jpg",
};

async function updateFoodImages() {
  console.log("=== food_rules 이미지 URL 업데이트 시작 ===\n");

  let successCount = 0;
  let errorCount = 0;

  for (const [foodName, imageUrl] of Object.entries(foodImages)) {
    try {
      const { data, error } = await supabase
        .from("food_rules")
        .update({ image_url: imageUrl })
        .eq("food_name", foodName)
        .select();

      if (error) {
        console.log(`❌ ${foodName}: 업데이트 실패 - ${error.message}`);
        errorCount++;
      } else if (data && data.length > 0) {
        console.log(`✅ ${foodName}: 이미지 업데이트 완료`);
        successCount++;
      } else {
        console.log(`⚠️ ${foodName}: 해당 음식이 DB에 없음`);
        errorCount++;
      }
    } catch (err: any) {
      console.log(`❌ ${foodName}: 에러 - ${err.message}`);
      errorCount++;
    }
  }

  console.log(`\n=== 업데이트 완료 ===`);
  console.log(`성공: ${successCount}개, 실패: ${errorCount}개`);
}

updateFoodImages();
