/**
 * 🆕 food_rules 데이터 상태 확인 스크립트 (간단 버전)
 *
 * 실행: npx ts-node src/scripts/check-food-rules.ts
 */

import { createClient } from "@supabase/supabase-js";
import * as dotenv from "dotenv";
import * as path from "path";
import * as fs from "fs";

// 환경변수 로드
dotenv.config({ path: path.resolve(__dirname, "../../../.env") });
if (!process.env.SUPABASE_URL) {
  dotenv.config({ path: path.resolve(__dirname, "../../.env") });
}

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error("환경변수 오류");
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

async function checkFoodRules() {
  // 모든 food_rules 조회
  const { data, error } = await supabase
    .from("food_rules")
    .select("*")
    .order("food_name");

  if (error || !data) {
    console.error("조회 실패:", error?.message);
    return;
  }

  console.log(`\n총 ${data.length}개의 food_rules 발견\n`);

  // 분석
  let stringType = 0;
  let numericType = 0;
  let noNutrients = 0;

  const report: any = {
    total: data.length,
    stringType: [],
    numericType: [],
    noNutrients: [],
  };

  for (const item of data) {
    if (!item.nutrients) {
      noNutrients++;
      report.noNutrients.push(item.food_name);
    } else if (typeof item.nutrients.calories === "string") {
      stringType++;
      report.stringType.push({
        name: item.food_name,
        sample: {
          calories: item.nutrients.calories,
          protein: item.nutrients.protein,
        },
      });
    } else if (typeof item.nutrients.calories === "number") {
      numericType++;
      report.numericType.push({
        name: item.food_name,
        sample: {
          calories: item.nutrients.calories,
          protein: item.nutrients.protein,
        },
      });
    }
  }

  console.log("=== 분석 결과 ===");
  console.log(`문자열 형식: ${stringType}개`);
  console.log(`숫자 형식: ${numericType}개`);
  console.log(`nutrients 없음: ${noNutrients}개`);

  // JSON 파일로 저장
  const outputPath = path.resolve(__dirname, "../../../food-rules-report.json");
  fs.writeFileSync(outputPath, JSON.stringify(report, null, 2), "utf-8");
  console.log(`\n상세 리포트 저장: ${outputPath}`);

  // 샘플 출력
  if (stringType > 0) {
    console.log("\n=== 문자열 형식 샘플 (처음 3개) ===");
    report.stringType.slice(0, 3).forEach((item: any) => {
      console.log(
        `${item.name}: calories=${item.sample.calories}, protein=${item.sample.protein}`
      );
    });
  }

  if (numericType > 0) {
    console.log("\n=== 숫자 형식 샘플 (처음 3개) ===");
    report.numericType.slice(0, 3).forEach((item: any) => {
      console.log(
        `${item.name}: calories=${item.sample.calories}, protein=${item.sample.protein}`
      );
    });
  }
}

checkFoodRules()
  .then(() => console.log("\n완료"))
  .catch(console.error);
