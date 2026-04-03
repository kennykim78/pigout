/**
 * food-rules.ts - 음식 규칙 기반 분석 유틸리티
 *
 * ✅ v2 리팩토링: 하드코딩 데이터 완전 제거
 * - SAFE_FOODS, DISEASE_CAUTIONS, DRUG_FOOD_INTERACTIONS → DB food_rules 테이블로 이관
 * - 유틸리티 함수만 유지 (normalizeFoodName, compressAnalysisForResult01)
 * - DB 기반 getRuleBasedAnalysis로 단일화
 *
 * 관리: 관리자 페이지에서 JSON/CSV 업로드로 food_rules DB를 관리
 */

/**
 * 음식명 정규화: 유사 표현을 표준 음식명으로 변환
 * Result01에서 사용 (캐시 히트율 향상)
 *
 * 기본 매핑 테이블 (DB synonyms 필드와 이중 체크)
 */
export function normalizeFoodName(foodName: string): string {
  if (!foodName) return "";
  const normalized = foodName.trim().toLowerCase();

  // 기본 매핑 테이블 (빠른 룩업용 - DB synonyms 필드와 보완 관계)
  const foodMap: Record<string, string> = {
    // 밥류
    쌀밥: "밥",
    백미: "밥",
    백미밥: "밥",
    흰쌀밥: "밥",
    현미: "현미밥",

    // 과일
    사과1개: "사과",
    "사과 1개": "사과",
    바나나1개: "바나나",
    "바나나 1개": "바나나",

    // 단백질
    달걀: "계란",
    삶은계란: "계란",
    계란1개: "계란",
    닭고기: "닭가슴살",
    "닭가슴살 100g": "닭가슴살",
    닭가슴살100g: "닭가슴살",

    // 채소
    브로콜리100g: "브로콜리",
    시금치나물: "시금치",

    // 음료
    물1컵: "물",
    생수: "물",
    "200ml물": "물",
  };

  return foodMap[normalized] || foodName.trim();
}

/**
 * 응답 압축: detailedAnalysis 경량화 (Result01 전용)
 * Result02는 전체 데이터 사용, Result01은 압축된 데이터 사용
 */
export function compressAnalysisForResult01(detailedAnalysis: any): any {
  if (!detailedAnalysis) return null;

  return {
    // 핵심 정보만 유지
    pros: detailedAnalysis.pros || "",
    cons: detailedAnalysis.cons || "",
    warnings: detailedAnalysis.warnings || "",
    expertAdvice: detailedAnalysis.expertAdvice || "",
    summary: detailedAnalysis.summary || "",

    // 약물 상호작용 간소화 (개수만)
    drugInteractionCount:
      detailedAnalysis.medicalAnalysis?.drug_food_interactions?.length || 0,

    // 데이터 소스 유지
    dataSources: detailedAnalysis.dataSources || ["AI 분석"],
    mode: detailedAnalysis.mode || "quick",

    // 캐시 정보 유지
    cached: detailedAnalysis.cached,
    cacheHitCount: detailedAnalysis.cacheHitCount,
  };
}

/**
 * 규칙 기반 분석 수행 (DB food_rules 테이블 기반)
 *
 * ✅ v2: DB에서 조회한 foodRule 데이터를 받아 처리
 * supabaseService.getFoodRule()과 연동하여 사용
 */
export function buildRuleBasedResult(
  foodRule: {
    baseScore: number;
    summary: string;
    pros: string | string[];
    cons: string | string[];
    nutrients?: any;
    diseaseAnalysis?: Record<string, { scoreModifier: number; risk: string; reason: string }>;
    timingGuide?: any;
    servingSize?: any;
  },
  diseases: string[],
  medicines: string[]
): {
  score: number;
  analysis: string;
  detailedAnalysis: any;
  dataSource: string;
} {
  let finalScore = foodRule.baseScore;
  const warnings: string[] = [];

  // 질병별 점수 조정 (DB disease_analysis 필드 활용)
  if (foodRule.diseaseAnalysis) {
    for (const disease of diseases) {
      const entry = foodRule.diseaseAnalysis[disease];
      if (entry) {
        finalScore += entry.scoreModifier;
        if (entry.risk === "caution" || entry.risk === "warning") {
          warnings.push(`${disease}: ${entry.reason}`);
        }
      }
    }
  }

  // 점수 범위 제한
  finalScore = Math.max(10, Math.min(100, finalScore));

  const prosStr = Array.isArray(foodRule.pros)
    ? foodRule.pros.join(", ")
    : foodRule.pros;
  const consStr = Array.isArray(foodRule.cons)
    ? foodRule.cons.join(", ")
    : foodRule.cons;

  const analysis =
    warnings.length > 0
      ? `${foodRule.summary}\n⚠️ 주의: ${warnings.join(" / ")}`
      : foodRule.summary;

  return {
    score: finalScore,
    analysis,
    detailedAnalysis: {
      pros: prosStr,
      cons: consStr + (warnings.length > 0 ? ` | ${warnings.join(", ")}` : ""),
      summary: foodRule.summary,
      warnings: warnings.join("\n") || "",
      dataSources: ["DB 규칙 기반 분석 (AI 미사용)"],
      mode: "rule-based",
      nutrients: foodRule.nutrients || null,
      timingGuide: foodRule.timingGuide || null,
      servingSize: foodRule.servingSize || null,
    },
    dataSource: "rule-based",
  };
}
