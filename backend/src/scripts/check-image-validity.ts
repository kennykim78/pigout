/**
 * food_rules 테이블의 이미지 URL 유효성 검사 (HTTP Head/Get 요청)
 */
import { createClient } from "@supabase/supabase-js";
import axios from "axios";
import * as dotenv from "dotenv";

dotenv.config();

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

async function checkImageUrls() {
  const { data } = await supabase
    .from("food_rules")
    .select("food_name, image_url")
    .order("food_name");

  if (!data) {
    console.log("데이터 없음");
    return;
  }

  console.log(`=== 이미지 URL 유효성 검사 (${data.length}개) ===\n`);

  let validCount = 0;
  let invalidCount = 0;
  let emptyCount = 0;
  const invalidItems: { food_name: string; image_url: string }[] = [];

  // 병렬 처리 제한 (배치 단위로 처리)
  const BATCH_SIZE = 10;

  for (let i = 0; i < data.length; i += BATCH_SIZE) {
    const batch = data.slice(i, i + BATCH_SIZE);

    await Promise.all(
      batch.map(async (item) => {
        if (!item.image_url) {
          console.log(`⚠️ [Empty] ${item.food_name}`);
          emptyCount++;
          return;
        }

        try {
          await axios.head(item.image_url, {
            timeout: 5000,
            headers: {
              "User-Agent":
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36",
            },
          });
          // console.log(`✅ [OK] ${item.food_name}`);
          validCount++;
          process.stdout.write("."); // 진행 표시
        } catch (error: any) {
          // HEAD가 막혀있을 수 있으니 GET으로 재시도 (Range 헤더로 아주 조금만)
          try {
            await axios.get(item.image_url, {
              timeout: 5000,
              headers: {
                Range: "bytes=0-100",
                "User-Agent":
                  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36",
              },
            });
            // console.log(`✅ [OK(GET)] ${item.food_name}`);
            validCount++;
            process.stdout.write(".");
          } catch (getErr) {
            // console.log(`\n❌ [Invalid] ${item.food_name}: ${item.image_url}`);
            invalidItems.push({
              food_name: item.food_name,
              image_url: item.image_url,
            });
            invalidCount++;
          }
        }
      })
    );
  }

  // 실패 목록 저장
  if (invalidItems.length > 0) {
    console.log(
      `\n❌ 실패한 ${invalidItems.length}개 이미지 목록을 failed_images.json에 저장합니다.`
    );
    require("fs").writeFileSync(
      "failed_images.json",
      JSON.stringify(invalidItems, null, 2)
    );
  }

  console.log(`\n\n=== 검사 완료 ===`);
  console.log(`✅ 유효함: ${validCount}`);
  console.log(`❌ 유효하지 않음: ${invalidCount}`);
  console.log(`⚠️ URL 없음: ${emptyCount}`);
}

checkImageUrls();
