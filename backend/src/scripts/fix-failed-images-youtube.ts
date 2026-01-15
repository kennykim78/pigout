/**
 * 실패한 이미지 URL을 YouTube 검색 썸네일로 대체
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

async function fetchYoutubeThumbnail(query: string): Promise<string | null> {
  try {
    const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(
      query
    )}`;

    // 봇 차단 방지 헤더
    const headers = {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36",
      "Accept-Language": "ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7",
    };

    const { data: html } = await axios.get(searchUrl, { headers });

    // ytInitialData 추출
    const match = html.match(/var ytInitialData = ({.*?});/s);
    if (!match) {
      // console.log("ytInitialData not found");
      // 백업: 간단한 정규식으로 videoId 찾기 (HTML 내 "videoId":"..." 패턴)
      const vidMatch = html.match(/"videoId":"([a-zA-Z0-9_-]{11})"/);
      if (vidMatch) {
        return `https://img.youtube.com/vi/${vidMatch[1]}/hqdefault.jpg`;
      }
      return null;
    }

    const jsonStr = match[1];
    const data = JSON.parse(jsonStr);

    // 깊은 구조 탐색
    const contents =
      data.contents?.twoColumnSearchResultsRenderer?.primaryContents
        ?.sectionListRenderer?.contents?.[0]?.itemSectionRenderer?.contents;

    if (contents) {
      for (const item of contents) {
        if (item.videoRenderer) {
          const videoId = item.videoRenderer.videoId;
          // 썸네일 품질: maxresdefault가 있으면 좋겠지만 보장되지 않으므로 safe하게 hqdefault (480x360) 또는 sddefault (640x480)
          // hqdefault가 가장 무난함 (모든 영상에 존재)
          return `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
        }
      }
    }
  } catch (e: any) {
    console.error(`[YouTube] ${query} 검색 실패:`, e.message);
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
  console.log(`=== YouTube 썸네일 대체 시작 (${failedItems.length}개) ===\n`);

  let successCount = 0;
  let failCount = 0;

  for (const item of failedItems) {
    const foodName = item.food_name;
    // 음식명만 검색하면 때로는 이상한게 나오므로 "음식명 + 먹방" 조합이 썸네일이 훨씬 화려함
    // 하지만 안전하게 그냥 음식명으로 함
    const newUrl = await fetchYoutubeThumbnail(foodName);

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

    // 봇 탐지 방지 지연
    await new Promise((resolve) =>
      setTimeout(resolve, 1000 + Math.random() * 1000)
    );
  }

  console.log(`\n=== 완료 ===`);
  console.log(`성공: ${successCount}개`);
  console.log(`실패: ${failCount}개`);
}

fixFailedImages();
