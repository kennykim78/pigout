/**
 * seed-food-rules-v2.ts
 *
 * food_rules 테이블을 v2 데이터로 전체 재설정하는 스크립트
 *
 * 실행: npx ts-node src/scripts/seed-food-rules-v2.ts [--dry-run]
 *   --dry-run: DB에 실제 저장하지 않고 데이터 유효성만 검사
 *
 * ⚠️ 주의: 기존 food_rules 데이터를 모두 삭제 후 재삽입합니다.
 */

import * as fs from "fs";
import * as path from "path";
import { createClient } from "@supabase/supabase-js";
import * as dotenv from "dotenv";

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error("❌ 환경 변수 누락: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY 필요");
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

interface FoodRuleV2 {
  food_name: string;
  synonyms: string[];
  base_score: number;
  summary: string;
  pros: string[];
  cons: string[];
  expert_advice: string;
  nutrients: Record<string, number>;
  serving_size: { amount: number; unit: string };
  disease_analysis: Record<string, { scoreModifier: number; risk: string; reason: string }>;
}

async function main() {
  const isDryRun = process.argv.includes("--dry-run");
  console.log(`\n🌱 food_rules v2 시딩 시작 (모드: ${isDryRun ? "DRY RUN" : "LIVE"})\n`);

  // 1. JSON 데이터 로드
  const dataPath = path.resolve(__dirname, "../../data/food_rules_v2.json");
  if (!fs.existsSync(dataPath)) {
    console.error(`❌ 데이터 파일 없음: ${dataPath}`);
    process.exit(1);
  }

  const rawData: FoodRuleV2[] = JSON.parse(fs.readFileSync(dataPath, "utf-8"));
  console.log(`📦 로드된 음식 항목: ${rawData.length}개`);

  // 2. 유효성 검사
  const errors: string[] = [];
  for (const item of rawData) {
    if (!item.food_name) errors.push(`❌ food_name 누락`);
    if (typeof item.base_score !== "number" || item.base_score < 0 || item.base_score > 100) {
      errors.push(`❌ ${item.food_name}: base_score 범위 오류 (${item.base_score})`);
    }
    if (!item.disease_analysis || Object.keys(item.disease_analysis).length === 0) {
      errors.push(`⚠️ ${item.food_name}: disease_analysis 없음`);
    }
  }

  if (errors.length > 0) {
    console.error("\n유효성 검사 실패:");
    errors.forEach((e) => console.error(e));
    if (errors.some((e) => e.startsWith("❌"))) {
      process.exit(1);
    }
  } else {
    console.log("✅ 유효성 검사 통과");
  }

  if (isDryRun) {
    console.log("\n🔍 DRY RUN 결과:");
    rawData.forEach((item, idx) => {
      console.log(
        `  ${idx + 1}. ${item.food_name} (점수: ${item.base_score}, 동의어: ${item.synonyms?.join(", ") || "없음"})`
      );
    });
    console.log("\n✅ Dry-run 완료. DB 변경 없음.");
    return;
  }

  // 3. 기존 데이터 삭제 확인
  const { count: existingCount } = await supabase
    .from("food_rules")
    .select("id", { count: "exact", head: true });

  console.log(`\n📊 기존 food_rules 데이터: ${existingCount || 0}개`);

  if ((existingCount || 0) > 0) {
    console.log("⚠️  기존 데이터를 모두 삭제하고 v2 데이터로 교체합니다...");

    // 기존 데이터 삭제
    const { error: deleteError } = await supabase
      .from("food_rules")
      .delete()
      .neq("id", "00000000-0000-0000-0000-000000000000"); // 전체 삭제 (더미 조건)

    if (deleteError) {
      console.error("❌ 삭제 실패:", deleteError.message);
      process.exit(1);
    }
    console.log(`✅ 기존 ${existingCount}개 항목 삭제 완료`);
  }

  // 4. 새 데이터 삽입
  console.log(`\n📥 ${rawData.length}개 항목 삽입 중...`);

  let successCount = 0;
  let failCount = 0;

  for (const item of rawData) {
    const dbRecord = {
      food_name: item.food_name,
      synonyms: item.synonyms || [],
      base_score: item.base_score,
      summary: item.summary,
      pros: item.pros,
      cons: item.cons,
      expert_advice: item.expert_advice,
      nutrients: item.nutrients || null,
      serving_size: item.serving_size || null,
      disease_analysis: item.disease_analysis || {},
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabase.from("food_rules").insert(dbRecord);

    if (error) {
      console.error(`  ❌ ${item.food_name} 삽입 실패:`, error.message);
      failCount++;
    } else {
      console.log(`  ✅ ${item.food_name} 삽입 완료`);
      successCount++;
    }

    // API rate limit 방지
    await new Promise((r) => setTimeout(r, 100));
  }

  // 5. 결과 보고
  console.log(`\n${"=".repeat(50)}`);
  console.log(`📊 시딩 완료 결과:`);
  console.log(`  ✅ 성공: ${successCount}개`);
  console.log(`  ❌ 실패: ${failCount}개`);
  console.log(`${"=".repeat(50)}`);

  if (failCount > 0) {
    console.error("\n⚠️ 일부 항목 삽입 실패. 위의 오류를 확인하세요.");
    process.exit(1);
  }

  // 6. 검증 쿼리
  const { count: finalCount } = await supabase
    .from("food_rules")
    .select("id", { count: "exact", head: true });

  console.log(`\n✅ DB 확인: food_rules ${finalCount}개 항목 존재`);
  console.log("\n🎉 food_rules v2 시딩 성공적으로 완료!");
}

main().catch((err) => {
  console.error("💥 예상치 못한 오류:", err);
  process.exit(1);
});
