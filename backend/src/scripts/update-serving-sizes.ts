import { createClient } from "@supabase/supabase-js";
import * as dotenv from "dotenv";

dotenv.config();

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

// 음식 유형별 서빙 사이즈 매핑
const servingSizeMap: Record<string, { amount: number; unit: string }> = {
  // 음료류 (ml 단위)
  녹차: { amount: 200, unit: "ml" },
  커피: { amount: 300, unit: "ml" },
  콜라: { amount: 350, unit: "ml" },
  사이다: { amount: 350, unit: "ml" },
  주스: { amount: 200, unit: "ml" },
  우유: { amount: 200, unit: "ml" },
  막걸리: { amount: 300, unit: "ml" },
  소주: { amount: 50, unit: "ml" },
  맥주: { amount: 500, unit: "ml" },

  // 국물류 (1인분)
  갈비탕: { amount: 1, unit: "인분" },
  곰탕: { amount: 1, unit: "인분" },
  설렁탕: { amount: 1, unit: "인분" },
  삼계탕: { amount: 1, unit: "인분" },
  김치찌개: { amount: 1, unit: "인분" },
  된장찌개: { amount: 1, unit: "인분" },
  부대찌개: { amount: 1, unit: "인분" },
  순두부찌개: { amount: 1, unit: "인분" },
  감자탕: { amount: 1, unit: "인분" },
  육개장: { amount: 1, unit: "인분" },
  짬뽕: { amount: 1, unit: "인분" },
  라면: { amount: 1, unit: "인분" },
  우동: { amount: 1, unit: "인분" },
  칼국수: { amount: 1, unit: "인분" },
  떡국: { amount: 1, unit: "인분" },
  미역국: { amount: 1, unit: "인분" },
  냉면: { amount: 1, unit: "인분" },
  물냉면: { amount: 1, unit: "인분" },
  비빔냉면: { amount: 1, unit: "인분" },

  // 밥류 (1공기 또는 1인분)
  비빔밥: { amount: 1, unit: "인분" },
  김밥: { amount: 1, unit: "줄" },
  볶음밥: { amount: 1, unit: "인분" },
  덮밥: { amount: 1, unit: "인분" },
  쌀밥: { amount: 1, unit: "공기" },
  현미밥: { amount: 1, unit: "공기" },
  잡곡밥: { amount: 1, unit: "공기" },
  죽: { amount: 1, unit: "인분" },

  // 면류 (1인분)
  짜장면: { amount: 1, unit: "인분" },
  파스타: { amount: 1, unit: "인분" },
  스파게티: { amount: 1, unit: "인분" },
  국수: { amount: 1, unit: "인분" },
  잔치국수: { amount: 1, unit: "인분" },
  쫄면: { amount: 1, unit: "인분" },
  막국수: { amount: 1, unit: "인분" },

  // 개별 음식 (개수 단위)
  계란: { amount: 1, unit: "개" },
  삶은계란: { amount: 1, unit: "개" },
  계란프라이: { amount: 1, unit: "개" },
  만두: { amount: 5, unit: "개" },
  떡볶이: { amount: 1, unit: "인분" },
  순대: { amount: 1, unit: "인분" },
  어묵: { amount: 3, unit: "개" },
  김치전: { amount: 2, unit: "장" },
  파전: { amount: 1, unit: "장" },
  빈대떡: { amount: 1, unit: "장" },
  고구마: { amount: 1, unit: "개" },
  감자: { amount: 1, unit: "개" },
  바나나: { amount: 1, unit: "개" },
  사과: { amount: 1, unit: "개" },
  귤: { amount: 2, unit: "개" },
  토마토: { amount: 1, unit: "개" },

  // 고기류 (1인분 기준)
  삼겹살: { amount: 200, unit: "g" },
  갈비: { amount: 200, unit: "g" },
  돼지갈비: { amount: 200, unit: "g" },
  소갈비: { amount: 200, unit: "g" },
  불고기: { amount: 150, unit: "g" },
  제육볶음: { amount: 1, unit: "인분" },
  보쌈: { amount: 200, unit: "g" },
  족발: { amount: 200, unit: "g" },
  치킨: { amount: 2, unit: "조각" },
  통닭: { amount: 2, unit: "조각" },
  닭갈비: { amount: 1, unit: "인분" },
  닭볶음탕: { amount: 1, unit: "인분" },
  삼계탕: { amount: 1, unit: "인분" },

  // 해산물 (1인분 또는 개수)
  초밥: { amount: 8, unit: "개" },
  회: { amount: 1, unit: "인분" },
  생선구이: { amount: 1, unit: "토막" },
  고등어: { amount: 1, unit: "토막" },
  갈치: { amount: 1, unit: "토막" },
  조개구이: { amount: 1, unit: "인분" },
  굴: { amount: 10, unit: "개" },
  새우: { amount: 5, unit: "마리" },
  오징어: { amount: 1, unit: "마리" },
  낙지: { amount: 1, unit: "마리" },
  해물파전: { amount: 1, unit: "장" },

  // 빵/디저트류 (개수)
  빵: { amount: 1, unit: "개" },
  식빵: { amount: 2, unit: "장" },
  케이크: { amount: 1, unit: "조각" },
  도넛: { amount: 1, unit: "개" },
  쿠키: { amount: 3, unit: "개" },
  과자: { amount: 1, unit: "봉지" },
  초콜릿: { amount: 30, unit: "g" },
  아이스크림: { amount: 1, unit: "개" },
  호떡: { amount: 1, unit: "개" },
  붕어빵: { amount: 2, unit: "개" },

  // 분식류
  김밥: { amount: 1, unit: "줄" },
  라볶이: { amount: 1, unit: "인분" },
  튀김: { amount: 3, unit: "개" },
  핫도그: { amount: 1, unit: "개" },
  햄버거: { amount: 1, unit: "개" },
  피자: { amount: 2, unit: "조각" },
  샌드위치: { amount: 1, unit: "개" },
  토스트: { amount: 1, unit: "개" },

  // 반찬류 (1회 섭취량)
  김치: { amount: 50, unit: "g" },
  깍두기: { amount: 50, unit: "g" },
  나물: { amount: 70, unit: "g" },
  시금치: { amount: 70, unit: "g" },
  콩나물: { amount: 70, unit: "g" },
  미역: { amount: 50, unit: "g" },
  두부: { amount: 100, unit: "g" },
  멸치볶음: { amount: 30, unit: "g" },
  장조림: { amount: 50, unit: "g" },
  젓갈: { amount: 20, unit: "g" },

  // 기타
  샐러드: { amount: 1, unit: "인분" },
  떡: { amount: 3, unit: "개" },
  약과: { amount: 2, unit: "개" },
  한과: { amount: 3, unit: "개" },
  양갱: { amount: 1, unit: "개" },
  떡갈비: { amount: 2, unit: "개" },
  돈까스: { amount: 1, unit: "인분" },
  탕수육: { amount: 1, unit: "인분" },
  깐풍기: { amount: 1, unit: "인분" },
  양장피: { amount: 1, unit: "인분" },
  찐빵: { amount: 1, unit: "개" },
  왕만두: { amount: 2, unit: "개" },
  군만두: { amount: 5, unit: "개" },
  물만두: { amount: 8, unit: "개" },
};

async function updateServingSizes() {
  console.log("=== Serving Size 업데이트 시작 ===\n");

  // 모든 음식 조회
  const { data: foods, error } = await supabase
    .from("food_rules")
    .select("id, food_name, serving_size");

  if (error) {
    console.error("음식 목록 조회 실패:", error);
    return;
  }

  let updatedCount = 0;
  let skippedCount = 0;

  for (const food of foods) {
    // 매핑에서 정확히 일치하는 것 찾기
    let newServingSize = servingSizeMap[food.food_name];

    // 부분 일치 검색 (예: "녹차라떼"에 "녹차" 적용)
    if (!newServingSize) {
      for (const [key, value] of Object.entries(servingSizeMap)) {
        if (food.food_name.includes(key)) {
          newServingSize = value;
          break;
        }
      }
    }

    if (newServingSize) {
      const { error: updateError } = await supabase
        .from("food_rules")
        .update({ serving_size: newServingSize })
        .eq("id", food.id);

      if (updateError) {
        console.error(`[실패] ${food.food_name}:`, updateError.message);
      } else {
        console.log(
          `[업데이트] ${food.food_name}: ${newServingSize.amount}${newServingSize.unit}`
        );
        updatedCount++;
      }
    } else {
      // 매핑에 없는 음식은 기존 값 유지 또는 기본값 설정
      if (
        !food.serving_size ||
        (food.serving_size.amount === 100 && food.serving_size.unit === "g")
      ) {
        // 음식명에서 단위 추론 시도
        let inferredSize = { amount: 1, unit: "인분" }; // 기본값: 1인분

        if (
          food.food_name.includes("탕") ||
          food.food_name.includes("찌개") ||
          food.food_name.includes("국")
        ) {
          inferredSize = { amount: 1, unit: "인분" };
        } else if (
          food.food_name.includes("밥") ||
          food.food_name.includes("죽")
        ) {
          inferredSize = { amount: 1, unit: "공기" };
        } else if (
          food.food_name.includes("면") ||
          food.food_name.includes("국수")
        ) {
          inferredSize = { amount: 1, unit: "인분" };
        }

        const { error: updateError } = await supabase
          .from("food_rules")
          .update({ serving_size: inferredSize })
          .eq("id", food.id);

        if (!updateError) {
          console.log(
            `[추론] ${food.food_name}: ${inferredSize.amount}${inferredSize.unit}`
          );
          updatedCount++;
        }
      } else {
        skippedCount++;
      }
    }
  }

  console.log("\n=== 완료 ===");
  console.log(`업데이트: ${updatedCount}개`);
  console.log(`스킵(이미 설정됨): ${skippedCount}개`);
}

updateServingSizes();
