/**
 * food_rules 테이블에 레시피, 대체음식, 섭취타이밍, 이미지 정보를 일괄 생성하는 스크립트
 *
 * 실행 방법:
 *   npx ts-node src/scripts/populate-food-rules-extended.ts [startIndex] [batchSize]
 *
 * 예시:
 *   npx ts-node src/scripts/populate-food-rules-extended.ts 0 10   # 0~9번째 음식 처리
 *   npx ts-node src/scripts/populate-food-rules-extended.ts 10 10  # 10~19번째 음식 처리
 */

import { createClient } from "@supabase/supabase-js";
import { GoogleGenerativeAI } from "@google/generative-ai";
import * as dotenv from "dotenv";
import * as path from "path";

// 환경 변수 로드
dotenv.config({ path: path.join(__dirname, "../../.env") });

const supabaseUrl = process.env.SUPABASE_URL!;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const geminiApiKey = process.env.GEMINI_API_KEY!;

const supabase = createClient(supabaseUrl, supabaseKey);
const genAI = new GoogleGenerativeAI(geminiApiKey);

interface ExtendedFoodData {
  recipe: {
    healthyTip: string;
    ingredients: string[];
    cookingMethod: string;
  };
  alternatives: Array<{
    name: string;
    reason: string;
  }>;
  timing_guide: {
    bestTime: string;
    avoidTime: string;
    withMeal: boolean;
    reason: string;
  };
}

async function generateExtendedData(
  foodName: string,
  summary: string,
  pros: string,
  cons: string
): Promise<ExtendedFoodData | null> {
  try {
    const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

    const prompt = `
한국 음식 "${foodName}"에 대한 추가 정보를 JSON 형식으로 생성해주세요.

기존 정보:
- 요약: ${summary}
- 장점: ${pros}
- 단점: ${cons}

아래 JSON 형식으로 응답해주세요 (마크다운 없이 순수 JSON만):
{
  "recipe": {
    "healthyTip": "건강하게 먹는 팁 (1~2문장)",
    "ingredients": ["주요 재료 3~5개"],
    "cookingMethod": "건강한 조리법 (1~2문장)"
  },
  "alternatives": [
    {"name": "대체 음식1", "reason": "대체 이유"},
    {"name": "대체 음식2", "reason": "대체 이유"},
    {"name": "대체 음식3", "reason": "대체 이유"}
  ],
  "timing_guide": {
    "bestTime": "최적 섭취 시간대 (아침/점심/저녁/간식)",
    "avoidTime": "피해야 할 시간대",
    "withMeal": true 또는 false (식사와 함께 권장 여부),
    "reason": "이유 (1문장)"
  }
}
`;

    const result = await model.generateContent(prompt);
    const response = result.response.text();

    // JSON 파싱 (마크다운 코드블록 제거)
    const jsonStr = response.replace(/```json\n?|\n?```/g, "").trim();
    const data = JSON.parse(jsonStr);

    return data;
  } catch (error) {
    console.error(`[${foodName}] AI 생성 실패:`, error.message);
    return null;
  }
}

async function searchYoutubeImage(foodName: string): Promise<string | null> {
  try {
    // YouTube 썸네일 검색 (Google Custom Search API)
    const apiKey = process.env.GOOGLE_API_KEY;
    const searchEngineId = process.env.GOOGLE_SEARCH_ENGINE_ID;

    if (!apiKey || !searchEngineId) {
      console.log(`[${foodName}] Google API 키 없음, 이미지 검색 건너뜀`);
      return null;
    }

    const query = encodeURIComponent(`${foodName} 레시피`);
    const url = `https://www.googleapis.com/customsearch/v1?key=${apiKey}&cx=${searchEngineId}&q=${query}&searchType=image&num=1`;

    const response = await fetch(url);
    const data = await response.json();

    if (data.items && data.items.length > 0) {
      return data.items[0].link;
    }

    return null;
  } catch (error) {
    console.error(`[${foodName}] 이미지 검색 실패:`, error.message);
    return null;
  }
}

async function updateFoodRule(
  foodName: string,
  data: ExtendedFoodData,
  imageUrl: string | null
) {
  const updateData: any = {
    recipe: data.recipe,
    alternatives: data.alternatives,
    timing_guide: data.timing_guide,
  };

  if (imageUrl) {
    updateData.image_url = imageUrl;
  }

  const { error } = await supabase
    .from("food_rules")
    .update(updateData)
    .eq("food_name", foodName);

  if (error) {
    console.error(`[${foodName}] DB 업데이트 실패:`, error.message);
    return false;
  }

  return true;
}

async function main() {
  console.log("=== food_rules 확장 데이터 생성 시작 ===\n");

  // 인자 파싱
  const startIndex = parseInt(process.argv[2] || "0", 10);
  const batchSize = parseInt(process.argv[3] || "10", 10);

  console.log(`시작 인덱스: ${startIndex}, 배치 크기: ${batchSize}`);

  // 전체 음식 목록 조회
  const { data: allFoods, error } = await supabase
    .from("food_rules")
    .select(
      "food_name, summary, pros, cons, recipe, alternatives, timing_guide"
    )
    .order("food_name")
    .range(startIndex, startIndex + batchSize - 1);

  if (error) {
    console.error("DB 조회 실패:", error.message);
    process.exit(1);
  }

  if (!allFoods || allFoods.length === 0) {
    console.log("처리할 음식이 없습니다.");
    process.exit(0);
  }

  console.log(`\n처리할 음식 수: ${allFoods.length}개\n`);

  let successCount = 0;
  let skipCount = 0;
  let failCount = 0;

  for (const food of allFoods) {
    const foodName = food.food_name;

    // 이미 데이터가 있으면 건너뜀 (빈 객체/배열이 아닌 실제 데이터 확인)
    const hasRecipe =
      food.recipe &&
      Object.keys(food.recipe).length > 0 &&
      food.recipe.healthyTip;
    const hasAlternatives =
      food.alternatives &&
      Array.isArray(food.alternatives) &&
      food.alternatives.length > 0;
    const hasTiming =
      food.timing_guide &&
      Object.keys(food.timing_guide).length > 0 &&
      food.timing_guide.bestTime;

    if (hasRecipe && hasAlternatives && hasTiming) {
      console.log(`[${foodName}] ⏭️ 이미 데이터 있음, 건너뜀`);
      skipCount++;
      continue;
    }

    console.log(`\n[${foodName}] 🔄 처리 중...`);

    // 1. AI로 확장 데이터 생성
    const extendedData = await generateExtendedData(
      foodName,
      food.summary,
      food.pros,
      food.cons
    );

    if (!extendedData) {
      console.log(`[${foodName}] ❌ AI 데이터 생성 실패`);
      failCount++;
      continue;
    }

    // 2. 이미지 검색 (선택)
    const imageUrl = await searchYoutubeImage(foodName);

    // 3. DB 업데이트
    const success = await updateFoodRule(foodName, extendedData, imageUrl);

    if (success) {
      console.log(`[${foodName}] ✅ 업데이트 완료`);
      console.log(
        `  - 레시피: ${extendedData.recipe.healthyTip.substring(0, 30)}...`
      );
      console.log(
        `  - 대체음식: ${extendedData.alternatives
          .map((a) => a.name)
          .join(", ")}`
      );
      console.log(`  - 타이밍: ${extendedData.timing_guide.bestTime}`);
      if (imageUrl) {
        console.log(`  - 이미지: ${imageUrl.substring(0, 50)}...`);
      }
      successCount++;
    } else {
      failCount++;
    }

    // API 호출 간 딜레이 (1초)
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }

  console.log("\n=== 처리 완료 ===");
  console.log(`✅ 성공: ${successCount}개`);
  console.log(`⏭️ 건너뜀: ${skipCount}개`);
  console.log(`❌ 실패: ${failCount}개`);
  console.log(
    `\n다음 배치 실행: npx ts-node src/scripts/populate-food-rules-extended.ts ${
      startIndex + batchSize
    } ${batchSize}`
  );
}

main().catch(console.error);
