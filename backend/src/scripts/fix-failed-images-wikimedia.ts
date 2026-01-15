/**
 * 실패한 이미지 URL을 Wikimedia Commons에서 검색하여 대체
 */
import { createClient } from "@supabase/supabase-js";
import axios from "axios";
import * as fs from "fs";
import * as dotenv from "dotenv";

dotenv.config();

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

async function fetchFromWikimedia(query: string): Promise<string | null> {
  try {
    // 1. 검색
    const searchUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(
      query
    )}&gsrlimit=1&prop=imageinfo&iiprop=url&format=json`;

    const searchRes = await axios.get(searchUrl);
    const pages = searchRes.data.query?.pages;

    if (!pages) return null;

    const firstPageId = Object.keys(pages)[0];
    const imageInfo = pages[firstPageId].imageinfo;

    if (imageInfo && imageInfo.length > 0) {
      return imageInfo[0].url;
    }
  } catch (e) {
    console.error(`[Wikimedia] ${query} 검색 실패:`, e.message);
  }
  return null;
}

async function fixFailedImages() {
  const failedListPath = "failed_images.json";
  if (!fs.existsSync(failedListPath)) {
    console.log("failed_images.json 파일이 없습니다.");
    return;
  }

  const failedItems = JSON.parse(fs.readFileSync(failedListPath, "utf-8"));
  console.log(`=== Wikimedia 이미지 대체 시작 (${failedItems.length}개) ===\n`);

  let successCount = 0;
  let failCount = 0;

  for (const item of failedItems) {
    const foodName = item.food_name;
    const newUrl = await fetchFromWikimedia(foodName);

    if (newUrl) {
      // DB 업데이트
      const { error } = await supabase
        .from("food_rules")
        .update({ image_url: newUrl })
        .eq("food_name", foodName);

      if (!error) {
        console.log(`✅ ${foodName}: ${newUrl}`);
        successCount++;
      } else {
        console.log(`⚠️ ${foodName}: DB 업데이트 실패 - ${error.message}`);
        failCount++;
      }
    } else {
      console.log(`❌ ${foodName}: 이미지 못 찾음`);
      failCount++;
    }

    // API 부하 방지용 지연
    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  console.log(`\n=== 완료 ===`);
  console.log(`성공: ${successCount}개`);
  console.log(`실패: ${failCount}개`);
}

fixFailedImages();
