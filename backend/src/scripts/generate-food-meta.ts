/**
 * 음식 이름 기반으로 유의어(Synonyms)와 알레르기(Allergens) 정보를 생성하는 스크립트
 * 생성된 데이터는 backend/data/food_meta_update.json 에 저장됨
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

// 알레르기 규칙
const allergenRules: Record<string, string[]> = {
  우유: ["milk"],
  치즈: ["milk"],
  요거트: ["milk"],
  아이스크림: ["milk"],
  라떼: ["milk"],
  계란: ["egg"],
  달걀: ["egg"],
  오무라이스: ["egg"],
  빵: ["wheat", "egg", "milk"],
  국수: ["wheat"],
  면: ["wheat"],
  라면: ["wheat"],
  짜장: ["wheat", "soybean", "pork"],
  짬뽕: ["wheat", "shrimp", "squid"],
  튀김: ["wheat", "soybean"],
  치킨: ["chicken", "wheat", "soybean"],
  닭: ["chicken"],
  땅콩: ["peanut"],
  아몬드: ["tree_nut"],
  호두: ["walnut"],
  견과: ["peanut", "walnut", "tree_nut"],
  새우: ["shrimp"],
  게: ["crab"],
  생선: ["mackerel"], // 고등어 대표
  고등어: ["mackerel"],
  참치: ["fish"],
  오징어: ["squid"],
  조개: ["shellfish"],
  소고기: ["beef"],
  돼지: ["pork"],
  햄: ["pork"],
  소세지: ["pork"],
  삼겹살: ["pork"],
  돈가스: ["pork", "wheat", "egg"],
  두부: ["soybean"],
  콩: ["soybean"],
  된장: ["soybean"],
  간장: ["soybean"],
  복숭아: ["peach"],
  토마토: ["tomato"],
};

// 유의어 사전
const synonymDict: Record<string, string[]> = {
  감자튀김: ["감튀", "프렌치 프라이", "포테이토"],
  김치찌개: ["김치찌게"],
  된장찌개: ["된장찌게"],
  떡볶이: ["떡복이", "라볶이"],
  제육볶음: ["두루치기", "제육"],
  탕수육: ["탕슉"],
  짜장면: ["자장면", "짜장"],
  짬뽕: ["짬봉"],
  치킨: ["통닭", "닭튀김"],
  피자: ["PIZZA"],
  햄버거: ["버거"],
  콜라: ["코크", "탄산음료"],
  사이다: ["스프라이트"],
  삼겹살: ["오겹살", "돼지구이"],
  돈가스: ["돈까스", "포크커틀릿"],
  초밥: ["스시"],
  회: ["사시미"],
  우동: ["가락국수"],
  냉면: ["물냉면", "비빔냉면"],
  불고기: ["소불고기"],
  갈비: ["소갈비", "돼지갈비"],
  닭볶음탕: ["닭도리탕"],
  계란말이: ["달걀말이"],
  계란찜: ["달걀찜"],
  곰탕: ["설렁탕", "나주곰탕"], // 유사함
  설렁탕: ["곰탕"],
  순대: ["순대국"],
  족발: ["보쌈"], // 같이 검색되게
  보쌈: ["족발"],
  육회: ["육사시미"],
  비빔밥: ["돌솥비빔밥"],
  김밥: ["꼬마김밥"],
  만두: ["군만두", "물만두", "찐만두"],
  아메리카노: ["커피"],
  카페라떼: ["라떼"],
  샌드위치: ["토스트"],
};

async function generateMeta() {
  // 1. 모든 음식 가져오기
  const { data: foods, error } = await supabase
    .from("food_rules")
    .select("food_name")
    .order("food_name");

  if (error || !foods) {
    console.error("음식 목록 조회 실패:", error);
    return;
  }

  console.log(`총 ${foods.length}개 음식 분석 시작...`);

  const metaList = foods.map((food) => {
    const name = food.food_name;
    let synonyms: string[] = synonymDict[name] || [];
    let allergens: Set<string> = new Set();

    // 알레르기 유추
    for (const [key, reaction] of Object.entries(allergenRules)) {
      if (name.includes(key)) {
        reaction.forEach((a) => allergens.add(a));
      }
    }

    // 특수 케이스
    if (name === "우유") allergens.add("milk");
    if (name === "계란") allergens.add("egg");
    if (name === "밀가루") allergens.add("wheat");

    return {
      food_name: name,
      synonyms: synonyms,
      allergens: Array.from(allergens),
    };
  });

  const outputPath = path.join(__dirname, "../../data/food_meta_update.json");
  fs.writeFileSync(outputPath, JSON.stringify(metaList, null, 2), "utf-8");

  console.log(`✅ 생성 완료: ${metaList.length}개 항목`);
  console.log(`📁 저장 경로: ${outputPath}`);

  // 샘플 출력
  console.log("\n=== 샘플 데이터 (5개) ===");
  metaList.slice(0, 5).forEach((item) => {
    console.log(
      `${item.food_name}: 유의어=[${item.synonyms}], 알레르기=[${item.allergens}]`
    );
  });
}

generateMeta();
