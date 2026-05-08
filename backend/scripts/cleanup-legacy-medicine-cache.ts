#!/usr/bin/env ts-node

import { createClient } from "@supabase/supabase-js";
import * as dotenv from "dotenv";
import * as path from "path";

dotenv.config({ path: path.resolve(__dirname, "../.env") });

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error("❌ 환경 변수가 설정되지 않았습니다:");
  console.error("   SUPABASE_URL:", SUPABASE_URL ? "✅" : "❌");
  console.error(
    "   SUPABASE_SERVICE_ROLE_KEY:",
    SUPABASE_SERVICE_ROLE_KEY ? "✅" : "❌",
  );
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

const sanitizeObject = (value: any): { value: any; changed: boolean } => {
  if (!value || typeof value !== "object") return { value, changed: false };

  const cloned = { ...value };
  let changed = false;

  if ("keyInteractions" in cloned) {
    delete cloned.keyInteractions;
    changed = true;
  }

  if ("interactions" in cloned) {
    delete cloned.interactions;
    changed = true;
  }

  return { value: cloned, changed };
};

async function cleanupLegacyMedicineCacheArtifacts() {
  console.log("🔄 레거시 약물 캐시 흔적 정리를 시작합니다...\n");

  let sectionUpdated = 0;
  let analysisUpdated = 0;

  const { data: sectionRows, error: sectionError } = await supabase
    .from("section_cache")
    .select("id, section_data")
    .eq("section_type", "medicine_interactions");

  if (sectionError) {
    console.error("❌ section_cache 조회 실패:", sectionError.message);
  } else {
    for (const row of sectionRows || []) {
      const sanitized = sanitizeObject(row.section_data);
      if (!sanitized.changed) continue;

      const { error } = await supabase
        .from("section_cache")
        .update({ section_data: sanitized.value })
        .eq("id", row.id);

      if (!error) sectionUpdated += 1;
    }
    console.log(`✅ section_cache 정리 완료: ${sectionUpdated}건`);
  }

  const { data: analysisRows, error: analysisError } = await supabase
    .from("medicine_analysis_cache")
    .select("id, analysis_result");

  if (analysisError) {
    console.error(
      "❌ medicine_analysis_cache 조회 실패:",
      analysisError.message,
    );
  } else {
    for (const row of analysisRows || []) {
      const analysisResult = row.analysis_result;
      const analysis = analysisResult?.analysis;
      if (!analysis || typeof analysis !== "object") continue;

      const sanitized = sanitizeObject(analysis);
      if (!sanitized.changed) continue;

      const nextAnalysisResult = {
        ...analysisResult,
        analysis: sanitized.value,
      };

      const { error } = await supabase
        .from("medicine_analysis_cache")
        .update({ analysis_result: nextAnalysisResult })
        .eq("id", row.id);

      if (!error) analysisUpdated += 1;
    }
    console.log(`✅ medicine_analysis_cache 정리 완료: ${analysisUpdated}건`);
  }

  console.log("\n✨ 레거시 캐시 흔적 정리가 완료되었습니다.");
  console.log(
    `🧹 정리 합계: section_cache=${sectionUpdated}, medicine_analysis_cache=${analysisUpdated}`,
  );
}

const args = process.argv.slice(2);
const forceFlag = args.includes("--force") || args.includes("-f");

if (!forceFlag) {
  console.log("⚠️  이 작업은 캐시 JSON 필드를 수정합니다:");
  console.log("   - section_cache.section_data.keyInteractions 제거");
  console.log("   - section_cache.section_data.interactions 제거");
  console.log(
    "   - medicine_analysis_cache.analysis_result.analysis.* 동일 필드 제거",
  );
  console.log("");
  console.log("계속하려면 --force 또는 -f 플래그를 추가하세요:");
  console.log(
    "   npx ts-node scripts/cleanup-legacy-medicine-cache.ts --force",
  );
  process.exit(0);
}

cleanupLegacyMedicineCacheArtifacts()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("❌ 정리 중 오류 발생:", error);
    process.exit(1);
  });
