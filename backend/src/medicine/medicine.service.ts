import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from "@nestjs/common";
import * as crypto from "crypto";
import { SupabaseService } from "../supabase/supabase.service";
import { ExternalApiClient } from "../ai/utils/external-api.client";
import { NaverSearchClient } from "../ai/utils/naver-search.client";

@Injectable()
export class MedicineService {
  private readonly naverSearchClient: NaverSearchClient;
  private legacyCacheCleanupDone = false;
  /**
   * medicine_analysis_cache.analysis_type 컬럼 사용 가능 여부.
   * 마이그레이션(20260423_add_analysis_type_to_medicine_analysis_cache.sql)이
   * 미적용된 환경에서는 42703이 나므로, 한 번 감지하면 해당 컬럼 없이 동작한다.
   * (캐시 조회/저장이 조용히 전부 실패해 Gemini 재호출이 반복되는 것을 막는다)
   */
  private analysisTypeColumnAvailable = true;

  /** 42703(undefined_column) + analysis_type 인지 판별 */
  private isMissingAnalysisTypeColumn(error: any): boolean {
    if (!error) return false;
    const code = String(error.code || "");
    const message = String(error.message || error).toLowerCase();
    return code === "42703" && message.includes("analysis_type");
  }

  /** analysis_type 컬럼이 없는 스키마에서도 저장되도록 payload를 정리한다 */
  private async insertMedicineAnalysisCache(
    client: any,
    row: Record<string, any>,
  ): Promise<void> {
    const payload = { ...row };
    if (!this.analysisTypeColumnAvailable) delete payload.analysis_type;

    const { error } = await client
      .from("medicine_analysis_cache")
      .insert(payload);

    if (!error) return;

    if (this.isMissingAnalysisTypeColumn(error) && payload.analysis_type) {
      console.warn(
        "[약물 분석 캐시] analysis_type 컬럼 없음 → 해당 컬럼 없이 재시도 (마이그레이션 필요)",
      );
      this.analysisTypeColumnAvailable = false;
      const { analysis_type: _dropped, ...withoutType } = payload;
      const retry = await client
        .from("medicine_analysis_cache")
        .insert(withoutType);
      if (retry.error) {
        console.warn("[약물 분석 캐시] 저장 실패:", retry.error.message);
      }
      return;
    }

    console.warn("[약물 분석 캐시] 저장 실패:", error.message);
  }

  constructor(
    private readonly supabaseService: SupabaseService,
    private readonly externalApiClient: ExternalApiClient,
  ) {
    // 의약품 검색 캐싱을 위해 SupabaseService 주입
    this.externalApiClient.setSupabaseService(supabaseService);
    // 네이버 검색 클라이언트 초기화
    this.naverSearchClient = new NaverSearchClient();
  }

  private getAgeGroup(age?: number): string {
    if (!age) return "unknown";
    if (age < 20) return "10대";
    if (age < 30) return "20대";
    if (age < 40) return "30대";
    if (age < 50) return "40대";
    if (age < 60) return "50대";
    if (age < 70) return "60대";
    return "70대+";
  }

  private normalizeMedicineName(name?: string): string {
    return String(name || "")
      .toLowerCase()
      .trim()
      .replace(/\([^)]*\)/g, " ")
      .replace(/\s+/g, " ")
      .trim(); // 괄호 제거 후 남은 앞뒤 공백 제거
  }

  private compactMedicineText(
    value: any,
    fallback: string,
    maxLength: number = 40,
  ): string {
    return (
      String(value || "")
        .replace(/\s+/g, " ")
        .trim()
        .substring(0, maxLength) || fallback
    );
  }

  private buildMedicineBaseName(medicine: any, qrData: any): string {
    return (
      String(qrData.itemName || medicine.name || "")
        .replace(/\([^)]*\)/g, " ")
        .replace(/\b\d+(?:\.\d+)?\s*(mg|mcg|g|ml|iu)\b/gi, " ")
        .replace(/\s+/g, " ")
        .trim() || String(medicine.name || "").trim()
    );
  }

  private extractKeywordTags(
    source: string,
    tagMap: Record<string, string>,
  ): string[] {
    const normalized = String(source || "").toLowerCase();
    return Array.from(
      new Set(
        Object.entries(tagMap)
          .filter(([keyword]) => normalized.includes(keyword))
          .map(([, tag]) => tag),
      ),
    ).slice(0, 4);
  }

  private stripLegacyAnalysisFields(analysisResult: any): {
    analysisResult: any;
    changed: boolean;
  } {
    const analysis = analysisResult?.analysis;
    if (!analysis || typeof analysis !== "object") {
      return { analysisResult, changed: false };
    }

    const sanitizedAnalysis = { ...analysis };
    let changed = false;

    if ("keyInteractions" in sanitizedAnalysis) {
      delete sanitizedAnalysis.keyInteractions;
      changed = true;
    }

    if ("interactions" in sanitizedAnalysis) {
      delete sanitizedAnalysis.interactions;
      changed = true;
    }

    if (!changed) {
      return { analysisResult, changed: false };
    }

    return {
      analysisResult: {
        ...analysisResult,
        analysis: sanitizedAnalysis,
      },
      changed: true,
    };
  }

  private buildMedicineClassTags(
    medicine: any,
    qrData: any,
    aiInfo: any,
  ): string[] {
    const classSource = [
      medicine.drug_class,
      aiInfo.efficacy,
      medicine.efcyQesitm,
      medicine.useMethodQesitm,
      qrData.efcyQesitm,
      qrData.useMethodQesitm,
    ]
      .filter(Boolean)
      .join(" ");

    const explicitClass = String(medicine.drug_class || "").trim();
    const inferredTags = this.extractKeywordTags(classSource, {
      혈압: "혈압약",
      고혈압: "혈압약",
      협심증: "심혈관",
      콜레스테롤: "지질약",
      고지혈증: "지질약",
      당뇨: "당뇨약",
      혈당: "당뇨약",
      통증: "진통",
      소염: "소염",
      염증: "소염",
      위산: "위장약",
      위장: "위장약",
      위궤양: "위장약",
      알레르기: "항히스타민",
      항생: "항생제",
      감염: "항생제",
      수면: "수면",
      불안: "정신신경",
    });

    return Array.from(
      new Set([explicitClass, ...inferredTags].filter(Boolean)),
    ).slice(0, 4);
  }

  private buildMedicineRiskTags(
    medicine: any,
    qrData: any,
    aiInfo: any,
  ): string[] {
    const riskSource = [
      aiInfo.precautions,
      aiInfo.interactions,
      medicine.atpnWarnQesitm,
      medicine.atpnQesitm,
      medicine.intrcQesitm,
      qrData.atpnWarnQesitm,
      qrData.atpnQesitm,
      qrData.intrcQesitm,
    ]
      .filter(Boolean)
      .join(" ");

    return this.extractKeywordTags(riskSource, {
      자몽: "자몽주의",
      알코올: "알코올주의",
      술: "알코올주의",
      출혈: "출혈주의",
      졸음: "졸림주의",
      졸리: "졸림주의",
      어지러: "어지럼주의",
      위장: "위장주의",
      신장: "신장주의",
      간: "간주의",
      칼륨: "고칼륨주의",
      카페인: "카페인주의",
      항응고: "항응고주의",
      임신: "임신주의",
    });
  }

  private buildDrugDetail(medicine: any) {
    let qrData: any = {};
    try {
      qrData = medicine.qr_code_data ? JSON.parse(medicine.qr_code_data) : {};
    } catch (e) {
      // 무시
    }

    const aiInfo =
      qrData.aiAnalyzedInfo || qrData.enhancedInfo?.summarizedInfo || {};
    const baseName = this.buildMedicineBaseName(medicine, qrData);
    const classTags = this.buildMedicineClassTags(medicine, qrData, aiInfo);
    const riskTags = this.buildMedicineRiskTags(medicine, qrData, aiInfo);

    return {
      name: medicine.name,
      dosage: medicine.dosage || "1회 분량",
      frequency: medicine.frequency || "1일 권장 횟수",
      meta: {
        baseName,
        classTags,
        riskTags,
      },
      summary: {
        efficacy: this.compactMedicineText(
          aiInfo.efficacy || medicine.efcyQesitm || qrData.efcyQesitm,
          "정보 없음",
        ),
        precautions: this.compactMedicineText(
          aiInfo.precautions ||
            medicine.atpnWarnQesitm ||
            medicine.atpnQesitm ||
            qrData.atpnWarnQesitm ||
            qrData.atpnQesitm,
          "주의사항 확인 필요",
        ),
        interactions: this.compactMedicineText(
          aiInfo.interactions || medicine.intrcQesitm || qrData.intrcQesitm,
          "병용 상호작용 정보 부족",
        ),
      },
    };
  }

  private buildGlobalMedicineCacheKey(
    analysisType: "full" | "single" | "existing" | "delta",
    medicineNames: string[],
    userProfile?: { age?: number; gender?: string; diseases?: string[] },
    focusedMedicineName?: string,
  ): string {
    const normalizedNames = Array.from(
      new Set(
        (medicineNames || [])
          .map((name) => this.normalizeMedicineName(name))
          .filter(Boolean),
      ),
    ).sort();

    const ageGroup = this.getAgeGroup(userProfile?.age);
    const genderStr = userProfile?.gender || "none";
    const diseasesStr = Array.isArray(userProfile?.diseases)
      ? userProfile.diseases
          .map((d) => String(d || "").trim())
          .filter(Boolean)
          .sort()
          .join("|") || "none"
      : "none";
    const focused = this.normalizeMedicineName(focusedMedicineName);

    const rawKey = [
      "medicine-analysis",
      analysisType,
      focused || "none",
      normalizedNames.join(",") || "none",
      ageGroup,
      genderStr,
      diseasesStr,
    ].join("|");

    return crypto.createHash("sha256").update(rawKey).digest("hex");
  }

  /**
   * 약품명, 효능(질병), 제조사로 검색 (e약은요 API 사용)
   * API 결과 없을 때 AI가 제품 유형 판단 후 올바른 탭 안내
   */
  async searchMedicine(keyword: string, numOfRows: number = 200) {
    try {
      console.log(`[약품 검색] 키워드: ${keyword}, 요청 수: ${numOfRows}`);

      // 최대값 200으로 통일 (식약처 API 안정성 및 성능 고려)
      const apiLimit = Math.min(Math.max(numOfRows, 50), 200);

      console.log(`[약품 검색] API 호출 제한: ${apiLimit}건 (최대 200)`);

      // 1️⃣ 약품명으로 검색 (1차 - 우선)
      let nameResults = await this.externalApiClient.getMedicineInfo(
        keyword,
        apiLimit,
      );

      console.log(`[약품 검색-디버그] nameResults 개수: ${nameResults.length}`);
      if (nameResults.length > 0) {
        console.log(`[약품 검색-디버그] 첫 번째 결과 샘플:`, {
          itemSeq: nameResults[0].itemSeq,
          itemName: nameResults[0].itemName,
          _isAIGenerated: nameResults[0]._isAIGenerated,
          _source: nameResults[0]._source,
        });
      }

      // 실제 데이터인지 확인 (AI 생성 데이터 제외)
      // _isAIGenerated가 없으면 실제 데이터로 간주
      const hasRealNameResults = nameResults.some(
        (item: any) =>
          item._isAIGenerated !== true &&
          item.itemSeq &&
          !item.itemSeq.startsWith("AI_"),
      );

      console.log(
        `[약품 검색-디버그] hasRealNameResults: ${hasRealNameResults}`,
      );

      let efficacyResults: any[] = [];
      let manufacturerResults: any[] = [];

      // 2️⃣ 약품명 검색 결과가 없을 때만 효능/제조사 검색 (API 절약)
      if (!hasRealNameResults) {
        console.log(`[약품 검색] 약품명 결과 없음 → 효능/제조사 검색 시작`);

        efficacyResults = await this.externalApiClient.searchMedicineByEfficacy(
          keyword,
          apiLimit,
        );
        manufacturerResults =
          await this.externalApiClient.searchMedicineByManufacturer(
            keyword,
            apiLimit,
          );
      } else {
        console.log(
          `[약품 검색] 약품명 성공 (${nameResults.length}건) → 효능/제조사 스킵 ⏭️ (API 절약)`,
        );
      }

      console.log(
        `[약품 검색] 결과 - 약품명: ${nameResults.length}건, 효능: ${efficacyResults.length}건, 제조사: ${manufacturerResults.length}건`,
      );

      // 3️⃣ 결과 병합 및 중복 제거 (itemSeq 기준)
      const combinedResults = [
        ...nameResults,
        ...efficacyResults,
        ...manufacturerResults,
      ];
      const uniqueResults = Array.from(
        new Map(combinedResults.map((item) => [item.itemSeq, item])).values(),
      );

      console.log(`[약품 검색] 중복제거 후: ${uniqueResults.length}건`);

      // 🔒 4️⃣ 최종 필터링: AI 생성 데이터만 제거 (실제 데이터만 반환)
      // 두 가지 방식으로 AI 데이터 감지:
      // 1. _isAIGenerated 플래그 (명시적 마킹)
      // 2. itemSeq 패턴 (AI_MED_*, AI_HF_*, AI_*) - 정규식 체크
      const isAIGenerated = (item: any) => {
        if (item._isAIGenerated === true) return true; // 명시적 플래그
        if (typeof item.itemSeq === "string") {
          return /^AI_/.test(item.itemSeq); // itemSeq가 "AI_"로 시작하면 AI 데이터
        }
        return false;
      };

      const realResults = uniqueResults.filter(
        (item: any) => !isAIGenerated(item),
      );

      // 📊 필터링 상세 로그
      const aiCount = uniqueResults.length - realResults.length;
      if (aiCount > 0) {
        console.log(`[약품 검색] AI 데이터 필터링: ${aiCount}건 제거`);
      }
      console.log(
        `[약품 검색] AI 데이터 필터링 후: ${realResults.length}건 (실제 약품)`,
      );

      // 실제 의약품이 없을 때만 AI fallback 결과를 허용한다.
      const aiFallbackResults = uniqueResults.filter((item: any) =>
        isAIGenerated(item),
      );
      let finalResults = realResults;

      if (finalResults.length === 0 && aiFallbackResults.length > 0) {
        finalResults = aiFallbackResults;
        console.log(
          `[약품 검색] ⚠️ 실제 약품 검색 결과 없음 - AI fallback ${finalResults.length}건 반환`,
        );
      }

      if (!finalResults || finalResults.length === 0) {
        console.log(`[약품 검색] ⚠️ 검색 결과 없음 - 빈 배열 반환`);
        return [];
      }

      // ✅ 검색 시에는 기본 정보만 반환 (상세 정보는 등록 시점에 조회)
      const results = finalResults.map((item: any) => ({
        itemSeq: item.itemSeq,
        itemName: item.itemName,
        entpName: item.entpName,
        _isAIGenerated: item._isAIGenerated === true,
        _source: item._source,
        // 상세 정보는 등록 시점에 API로 조회
      }));

      // 🆕 각 약품을 공용 캐시에 저장 (itemSeq+entpName 단위)
      for (const result of results) {
        // API 전체 결과를 캐시에 저장
        const fullMedicineData = finalResults.find(
          (item: any) =>
            item.itemSeq === result.itemSeq &&
            item.entpName === result.entpName,
        );

        if (fullMedicineData) {
          await this.supabaseService.saveMedicineDetailCache(
            result.itemSeq,
            result.entpName,
            fullMedicineData,
            "의약품(e약은요)",
          );
        }
      }

      console.log(`[약품 검색] ${results.length}건 검색됨, 캐시 저장 완료`);
      return results;
    } catch (error) {
      console.error("[약품 검색] 오류:", (error as Error).message);
      throw error;
    }
  }

  /**
   * 건강기능식품 전용 검색 (HtfsInfoService03 API 사용)
   * 의약품 검색과 분리하여 건강기능식품만 검색
   * API 결과가 없으면 AI가 제품 유형 판단 후 올바른 탭 안내 또는 정보 생성
   */
  async searchHealthFood(keyword: string, numOfRows: number = 200) {
    try {
      console.log(
        `[건강기능식품 검색] 키워드: ${keyword}, 요청 수: ${numOfRows}`,
      );

      // 최대값 200으로 통일 (식약처 API 안정성 및 성능 고려)
      const apiLimit = Math.min(Math.max(numOfRows, 50), 200);

      // 건강기능식품 API 검색
      let results = await this.externalApiClient.searchHealthFunctionalFood(
        keyword,
        apiLimit,
      );

      // 🆕 AI 생성 데이터 필터링
      const hasRealResults =
        results &&
        results.some(
          (item: any) => item.itemSeq && !item.itemSeq.startsWith("AI_HF_"),
        );

      if (!hasRealResults && results && results.length > 0) {
        console.log(`[건강기능식품 검색] AI 생성 데이터만 발견 - 제거`);
        results = [];
      }

      if (results && results.length > 0) {
        // 전체 결과 반환 (200개 제한 제거)
        let limitedResults = results;

        // ✅ 검색 시에는 기본 정보만 반환 (상세 정보는 등록 시점에 조회)
        const formattedResults = limitedResults.map((item: any) => ({
          itemSeq: item.itemSeq,
          itemName: item.itemName,
          entpName: item.entpName,
          _isHealthFunctionalFood: true,
          _rawMaterial: item._rawMaterial || "",
        }));

        // 🆕 각 건강기능식품을 공용 캐시에 저장
        for (const result of formattedResults) {
          const fullData = results.find(
            (item: any) =>
              item.itemSeq === result.itemSeq &&
              item.entpName === result.entpName,
          );

          if (fullData) {
            await this.supabaseService.saveMedicineDetailCache(
              result.itemSeq,
              result.entpName,
              fullData,
              "건강기능식품",
            );
          }
        }

        console.log(
          `[건강기능식품 검색] ✅ ${formattedResults.length}건 검색됨, 캐시 저장 완료`,
        );
        return formattedResults;
      }

      // 🆕 먼저 AI에게 제품 유형 판단 요청 (의약품 검색 전에!)
      const productType =
        await this.externalApiClient.classifyProductType(keyword);
      console.log(`[건강기능식품 검색] AI 제품 유형 판단: ${productType}`);

      // 건강기능식품으로 판단된 경우 - AI 생성 결과 반환 (의약품 탭 안내 안함)
      if (productType === "healthFood") {
        console.log(
          `[건강기능식품 검색] AI가 건강기능식품으로 판단 - AI 정보 생성`,
        );
        const aiResults = await this.externalApiClient.generateAIHealthFoodInfo(
          keyword,
          10,
        );

        if (aiResults && aiResults.length > 0) {
          console.log(`[건강기능식품 검색] ✅ AI 생성 ${aiResults.length}건`);
          return aiResults.map((item: any) => ({
            itemSeq: item.itemSeq,
            itemName: item.itemName,
            entpName: item.entpName,
            efcyQesitm: item.efcyQesitm,
            useMethodQesitm: item.useMethodQesitm,
            atpnWarnQesitm: item.atpnWarnQesitm,
            atpnQesitm: item.atpnQesitm,
            intrcQesitm: item.intrcQesitm,
            seQesitm: item.seQesitm,
            depositMethodQesitm: item.depositMethodQesitm,
            _isHealthFunctionalFood: true,
            _isAIGenerated: true,
            _rawMaterial: item._rawMaterial || "",
          }));
        }
      }

      // AI가 의약품으로 판단한 경우 - 의약품 API에서 "실제" 데이터만 확인
      if (productType === "medicine") {
        console.log(`[건강기능식품 검색] API 결과 없음 - 의약품 검색 시도`);
        let medicineResults = await this.externalApiClient.getMedicineInfo(
          keyword,
          5,
        );

        // 의약품 검색에서 AI 데이터 제거 (itemSeq가 AI_로 시작하거나 _isAIGenerated 플래그)
        const realMedicineResults = (medicineResults || []).filter(
          (item: any) =>
            item.itemSeq &&
            !item.itemSeq.startsWith("AI_") &&
            !item._isAIGenerated,
        );

        if (realMedicineResults.length > 0) {
          // 실제 의약품에서 발견됨 - 탭 이동 안내
          console.log(
            `[건강기능식품 검색] ✅ 의약품 탭에서 ${realMedicineResults.length}건 발견 - 탭 이동 안내`,
          );
          return {
            results: [],
            suggestion: {
              type: "wrongTab",
              correctTab: "add",
              message: `"${keyword}"은(는) 의약품입니다. 의약품 탭에서 검색해주세요.`,
              foundCount: realMedicineResults.length,
            },
          };
        }
      }

      // 알 수 없는 유형이거나 AI 결과만 있는 경우 - 빈 결과 반환
      console.log(`[건강기능식품 검색] 결과 없음`);
      return [];
    } catch (error) {
      console.error("[건강기능식품 검색] 오류:", (error as Error).message);
      throw error;
    }
  }

  /**
   * 통합 검색 (의약품 + 건강기능식품)
   * AI가 키워드를 분류하여 적절한 검색 전략 적용
   * 🆕 제조사/질병 검색 시 두 카테고리 모두 검색
   */
  async searchUnified(keyword: string, numOfRows: number = 100) {
    try {
      console.log(`[통합 검색] 키워드: ${keyword}`);

      // 1. AI로 키워드 분류
      const classification = await this.classifyKeyword(keyword);
      console.log(
        `[통합 검색] 분류 결과: type=${classification.type}, intent=${classification.searchIntent}`,
      );

      // 2. 비관련 키워드는 즉시 거부
      if (classification.type === "unrelated") {
        return {
          success: false,
          type: "unrelated",
          message: "의약품 또는 건강기능식품만 검색 가능합니다.",
          results: [],
          medicineResults: [],
          healthFoodResults: [],
        };
      }

      const searchQuery = classification.suggestedQuery || keyword;
      const searchIntent = classification.searchIntent || "productName";

      console.log(
        `[통합 검색] 실제 검색어: "${searchQuery}" (intent: ${searchIntent})`,
      );

      // 🆕 제조사/증상 검색 시 두 카테고리 모두 검색
      if (searchIntent === "manufacturer" || searchIntent === "symptom") {
        console.log(`[통합 검색] 제조사/증상 검색 → 두 카테고리 모두 검색`);

        // 의약품 검색
        let medicineResults = await this.searchMedicine(keyword, numOfRows);
        if (!medicineResults || medicineResults.length === 0) {
          // 네이버 백과 폴백
          medicineResults = await this.naverSearchClient.searchEncyc(
            keyword,
            20,
          );
        }

        // 건강기능식품 검색 (네이버 쇼핑)
        let healthFoodResults = await this.naverSearchClient.searchShop(
          keyword,
          30,
        );

        // 건강기능식품 공공데이터로 보완
        if (healthFoodResults.length < 5) {
          const publicResults = await this.searchHealthFood(keyword, 50);
          if (Array.isArray(publicResults)) {
            const existingNames = new Set(
              healthFoodResults.map((r: any) => r.itemName?.toLowerCase()),
            );
            const newResults = publicResults.filter(
              (r: any) => !existingNames.has(r.itemName?.toLowerCase()),
            );
            healthFoodResults = [...healthFoodResults, ...newResults];
          }
        }

        const totalCount = medicineResults.length + healthFoodResults.length;
        console.log(
          `[통합 검색] 의약품 ${medicineResults.length}건, 건강기능식품 ${healthFoodResults.length}건`,
        );

        return {
          success: totalCount > 0,
          type: "both", // 🆕 두 카테고리 모두 반환
          searchIntent: searchIntent,
          message: `의약품 ${medicineResults.length}건, 건강기능식품 ${healthFoodResults.length}건 검색됨`,
          results: [], // 기존 호환성 (deprecated)
          medicineResults: medicineResults,
          healthFoodResults: healthFoodResults,
        };
      }

      // 제품명 검색: 기존 로직 (해당 카테고리만 반환)
      if (classification.type === "medicine") {
        let results = await this.searchMedicine(searchQuery, numOfRows);

        if (!results || results.length === 0) {
          console.log(`[통합 검색] 공공데이터 없음 → 네이버 백과 폴백`);
          results = await this.naverSearchClient.searchEncyc(searchQuery, 20);
        }

        return {
          success: true,
          type: "medicine",
          searchIntent: searchIntent,
          message: `의약품 ${results.length}건 검색됨`,
          results: results,
          medicineResults: results,
          healthFoodResults: [],
        };
      }

      if (classification.type === "healthFood") {
        let results = await this.naverSearchClient.searchShop(searchQuery, 30);

        if (results.length < 5) {
          console.log(`[통합 검색] 네이버 결과 부족 → 공공데이터 보완`);
          const publicResults = await this.searchHealthFood(searchQuery, 50);
          if (Array.isArray(publicResults)) {
            const existingNames = new Set(
              results.map((r: any) => r.itemName?.toLowerCase()),
            );
            const newResults = publicResults.filter(
              (r: any) => !existingNames.has(r.itemName?.toLowerCase()),
            );
            results = [...results, ...newResults];
          }
        }

        return {
          success: true,
          type: "healthFood",
          searchIntent: searchIntent,
          message: `건강기능식품 ${results.length}건 검색됨`,
          results: results,
          medicineResults: [],
          healthFoodResults: results,
        };
      }

      // 기본 반환
      return {
        success: false,
        type: "unknown",
        message: "검색 결과가 없습니다.",
        results: [],
        medicineResults: [],
        healthFoodResults: [],
      };
    } catch (error) {
      console.error("[통합 검색] 오류:", (error as Error).message);
      throw error;
    }
  }

  // ================================================================
  // 인메모리 캐시 (키워드 분류)
  // ================================================================
  private keywordClassificationCache = new Map<
    string,
    { result: any; expires: number }
  >();

  /**
   * AI 키워드 분류기
   * 키워드가 의약품인지, 건강기능식품인지, 비관련인지 분류
   * 🆕 제조사명, 질병명 검색도 올바르게 처리
   */
  async classifyKeyword(keyword: string): Promise<{
    type: "medicine" | "healthFood" | "unrelated";
    confidence: number;
    searchIntent?: "productName" | "manufacturer" | "symptom" | "unknown";
    suggestedQuery?: string;
  }> {
    const normalizedKeyword = keyword.trim().toLowerCase();
    const now = Date.now();

    // 지연된 GC (1% 확률)
    if (Math.random() < 0.01) {
      for (const [key, value] of this.keywordClassificationCache.entries()) {
        if (value.expires <= now) {
          this.keywordClassificationCache.delete(key);
        }
      }
    }

    // 1. 인메모리 캐시 확인
    const cached = this.keywordClassificationCache.get(normalizedKeyword);
    if (cached && cached.expires > now) {
      console.log(`[키워드 분류-캐시] ✅ 히트: "${keyword}"`);
      return cached.result;
    }

    try {
      // 2. Fallback(규칙 기반) 먼저 시도 - confidence >= 0.7 이면 AI 호출 스킵!
      const fallbackResult = this.classifyKeywordFallback(keyword);
      if (fallbackResult.confidence >= 0.7) {
        console.log(
          `[키워드 분류-폴백] ✅ AI 스킵 (신뢰도 ${fallbackResult.confidence}): "${keyword}"`,
        );
        this.keywordClassificationCache.set(normalizedKeyword, {
          result: fallbackResult,
          expires: now + 86400000, // 24시간
        });
        return fallbackResult;
      }

      // 3. 신뢰도가 낮으면 AI 호출
      const { GeminiClient } = await import("../ai/utils/gemini.client");
      const geminiApiKey = process.env.GEMINI_API_KEY;
      if (!geminiApiKey) {
        // API 키 없으면 무조건 폴백
        return fallbackResult;
      }

      const geminiClient = new GeminiClient(geminiApiKey);
      const prompt = `키워드: "${keyword}"

이 키워드를 분석하여 분류하세요:

1. **type** (제품 유형):
   - "medicine": 의약품 (처방약, 일반의약품, 전문의약품, 약국에서 판매하는 약)
   - "healthFood": 건강기능식품 (비타민, 영양제, 오메가3, 유산균, 홍삼, 프로바이오틱스 등)
   - "unrelated": 위 카테고리에 해당하지 않는 것 (일반 음식, 물건, 무관한 명사)

2. **searchIntent** (검색 의도):
   - "productName": 제품명 검색 (예: 타이레놀, 센트룸, 종합비타민)
   - "manufacturer": 제조사/브랜드 검색 (예: 종근당, 유한양행, 대웅제약, 일동제약)
   - "symptom": 증상/질병/효과 검색 (예: 피로, 관절, 눈건강, 혈압, 간건강, 면역력)
   - "unknown": 알 수 없음

3. **suggestedQuery** (변환된 검색어):
   - 제조사 검색 시: "제조사명 건강기능식품" 또는 "제조사명 약"
   - 증상 검색 시: "증상에 좋은 영양제" 또는 "증상 건강기능식품"
   - 제품명 검색 시: 원본 그대로

주요 건강기능식품 제조사: 종근당, 종근당건강, 대웅제약, 유한양행, 일동제약, 동아제약, 광동제약, 녹십자, 일양약품, 한국야쿠르트, 뉴트리원, 콜마비앤에이치, GNC, 안국건강, 고려은단
주요 의약품 제조사: 한미약품, 녹십자, 유한양행, 대웅제약, 동아제약, JW중외제약, 일동제약

제조사나 브랜드명으로만 검색한 경우에도 "unrelated"가 아닌 "healthFood" 또는 "medicine"으로 분류하세요.
증상/질병명으로 검색한 경우에도 관련 건강기능식품이나 의약품을 찾으려는 것이므로 적절히 분류하세요.

JSON 형식으로만 응답:
{"type": "medicine|healthFood|unrelated", "confidence": 0.0-1.0, "searchIntent": "productName|manufacturer|symptom|unknown", "suggestedQuery": "변환된 검색어"}`;

      const rawText = await geminiClient.generateText(prompt);
      const parsed = geminiClient.extractJsonObject(rawText);

      console.log(
        `[키워드 분류-AI] "${keyword}" → type: ${parsed.type}, intent: ${parsed.searchIntent}, suggested: ${parsed.suggestedQuery} (confidence: ${parsed.confidence})`,
      );

      this.keywordClassificationCache.set(normalizedKeyword, {
        result: parsed,
        expires: now + 86400000,
      });

      return parsed;
    } catch (error) {
      console.warn(
        "[키워드 분류] AI 분류 실패, 폴백 사용:",
        (error as Error).message,
      );
      const fallback = this.classifyKeywordFallback(keyword);
      this.keywordClassificationCache.set(normalizedKeyword, {
        result: fallback,
        expires: now + 86400000, // 24시간
      });
      return fallback;
    }
  }

  /**
   * 키워드 분류 폴백 (AI 없이 규칙 기반)
   * 🆕 제조사/증상 키워드 추가
   */
  private classifyKeywordFallback(keyword: string): {
    type: "medicine" | "healthFood" | "unrelated";
    confidence: number;
    searchIntent?: "productName" | "manufacturer" | "symptom" | "unknown";
    suggestedQuery?: string;
  } {
    const lowerKeyword = keyword.toLowerCase();

    // 🆕 주요 제조사 키워드 (건강기능식품/의약품 공통)
    const manufacturerKeywords = [
      "종근당",
      "종근당건강",
      "대웅제약",
      "유한양행",
      "일동제약",
      "동아제약",
      "광동제약",
      "녹십자",
      "일양약품",
      "한국야쿠르트",
      "뉴트리원",
      "콜마비앤에이치",
      "gnc",
      "안국건강",
      "고려은단",
      "한미약품",
      "jw중외제약",
      "중외제약",
      "삼성제약",
      "셀트리온",
      "보령제약",
      "현대약품",
      "경동제약",
    ];

    // 🆕 증상/효과 키워드
    const symptomKeywords = [
      "피로",
      "관절",
      "눈건강",
      "눈",
      "혈압",
      "간건강",
      "간",
      "면역력",
      "면역",
      "수면",
      "숙면",
      "스트레스",
      "다이어트",
      "체중",
      "혈당",
      "당뇨",
      "뼈건강",
      "골다공증",
      "기억력",
      "두뇌",
      "피부",
      "탈모",
      "노화",
      "항산화",
      "장건강",
      "소화",
      "변비",
    ];

    // 의약품 키워드
    const medicineKeywords = [
      "정",
      "캡슐",
      "시럽",
      "약",
      "타이레놀",
      "아스피린",
      "이부프로펜",
      "게보린",
      "판콜",
      "감기약",
      "진통제",
      "해열제",
      "항생제",
      "연고",
      "알약",
      "처방",
      "복용",
      "성분",
      "효능",
    ];

    // 건강기능식품 키워드
    const healthFoodKeywords = [
      "비타민",
      "오메가",
      "유산균",
      "프로바이오틱스",
      "홍삼",
      "루테인",
      "칼슘",
      "마그네슘",
      "아연",
      "철분",
      "콜라겐",
      "영양제",
      "보충제",
      "건강식품",
      "건기식",
      "프로폴리스",
      "밀크씨슬",
      "글루코사민",
      "코엔자임",
      "크릴오일",
      "MSM",
    ];

    // 1. 제조사 검색 확인
    for (const kw of manufacturerKeywords) {
      if (lowerKeyword.includes(kw)) {
        return {
          type: "healthFood", // 제조사는 주로 건강기능식품 검색
          confidence: 0.8,
          searchIntent: "manufacturer",
          suggestedQuery: `${keyword} 건강기능식품`,
        };
      }
    }

    // 2. 증상/효과 검색 확인
    for (const kw of symptomKeywords) {
      if (lowerKeyword.includes(kw)) {
        return {
          type: "healthFood",
          confidence: 0.7,
          searchIntent: "symptom",
          suggestedQuery: `${keyword} 영양제`,
        };
      }
    }

    // 3. 의약품 키워드 확인
    for (const kw of medicineKeywords) {
      if (lowerKeyword.includes(kw)) {
        return {
          type: "medicine",
          confidence: 0.7,
          searchIntent: "productName",
          suggestedQuery: keyword,
        };
      }
    }

    // 4. 건강기능식품 키워드 확인
    for (const kw of healthFoodKeywords) {
      if (lowerKeyword.includes(kw)) {
        return {
          type: "healthFood",
          confidence: 0.7,
          searchIntent: "productName",
          suggestedQuery: keyword,
        };
      }
    }

    // 기본적으로 건강기능식품으로 추정 (더 넓은 범위)
    return {
      type: "healthFood",
      confidence: 0.5,
      searchIntent: "unknown",
      suggestedQuery: keyword,
    };
  }

  /**
   * 이미지에서 약품 정보 추출 (AI 분석)
   * 약 봉지, 처방전, 알약 등 촬영하여 약품명 인식
   * 다수의 약품이 포함된 경우 모두 추출하여 반환
   */
  async analyzeMedicineImage(
    imageBase64: string,
    mimeType: string = "image/jpeg",
  ) {
    try {
      console.log(`[약품 이미지 분석] 시작`);

      // Gemini API로 이미지 분석
      const { GeminiClient } = await import("../ai/utils/gemini.client");
      const geminiApiKey = process.env.GEMINI_API_KEY;
      if (!geminiApiKey) {
        throw new Error("GEMINI_API_KEY가 설정되지 않았습니다.");
      }

      const geminiClient = new GeminiClient(geminiApiKey);
      const analysisResult =
        await geminiClient.analyzeMedicineImage(imageBase64);

      console.log(
        `[약품 이미지 분석] AI 분석 결과:`,
        analysisResult.success
          ? `${analysisResult.totalCount}개 약품 감지`
          : "분석 실패",
      );

      if (!analysisResult.success || analysisResult.medicines.length === 0) {
        return {
          success: false,
          message:
            analysisResult.message ||
            "이미지에서 약품을 인식할 수 없습니다. 약품명이 잘 보이도록 다시 촬영해주세요.",
          detectedMedicines: [],
          verifiedMedicines: [],
        };
      }

      const detectedMedicines = analysisResult.medicines;

      // 🆕 감지된 약품들에 대해 공공데이터 API로 검증만 수행 (상세정보는 제외)
      // 상세정보(효능, 용법 등)는 사용자가 등록 시점에 조회
      // ⚡ TIER1 M-1: 약물별 검증을 순차 await → Promise.all 병렬화 (map은 인덱스 순서 보존)
      const verifiedMedicines = await Promise.all(
        detectedMedicines.map(async (medicine) => {
          console.log(`[약품 이미지 분석] 검증 중: ${medicine.name}`);

          // e약은요 API로 약품 검색 - 약품명/제조사만 가져오고 상세정보는 제외
          const apiResults = await this.externalApiClient.getMedicineInfo(
            medicine.name,
            3,
          );

          if (apiResults && apiResults.length > 0) {
            // API에서 찾은 결과 - 약품명/제조사만 포함 (효능/용법은 나중에 등록 시 조회)
            const matched = apiResults[0];
            return {
              detectedName: medicine.name,
              confidence: medicine.confidence / 100, // 0-100 → 0-1
              type: medicine.shape,
              verified: true,
              apiMatch: {
                itemSeq: matched.itemSeq,
                itemName: matched.itemName,
                entpName: matched.entpName,
                // 🆕 상세 정보는 제외 (등록 시 조회)
                // efcyQesitm, useMethodQesitm, atpnQesitm, intrcQesitm, seQesitm 제외
              },
              shape: medicine.shape,
              color: medicine.color,
              imprint: medicine.imprint,
            };
          } else {
            // API에서 못 찾은 경우 - 낱알정보로 시도
            const pillResults =
              await this.externalApiClient.getPillIdentificationInfo({
                itemName: medicine.name,
                numOfRows: 3,
              });

            if (pillResults && pillResults.length > 0) {
              const matched = pillResults[0];
              return {
                detectedName: medicine.name,
                confidence: medicine.confidence / 100,
                type: medicine.shape,
                verified: true,
                apiMatch: {
                  itemSeq: matched.ITEM_SEQ,
                  itemName: matched.ITEM_NAME,
                  entpName: matched.ENTP_NAME,
                  // 🆕 상세 정보는 제외 (등록 시 조회)
                },
                shape: medicine.shape || matched.DRUG_SHAPE,
                color: medicine.color || matched.COLOR_CLASS1,
                imprint: medicine.imprint || matched.PRINT_FRONT,
              };
            } else {
              // 검증 실패 - AI 감지 정보만 반환
              return {
                detectedName: medicine.name,
                confidence: medicine.confidence / 100,
                type: medicine.shape,
                verified: false,
                apiMatch: null,
                shape: medicine.shape,
                color: medicine.color,
                imprint: medicine.imprint,
                manufacturer: medicine.manufacturer,
              };
            }
          }
        }),
      );

      console.log(
        `[약품 이미지 분석] 완료 - 검증됨: ${
          verifiedMedicines.filter((m) => m.verified).length
        }건`,
      );

      return {
        success: true,
        message: `${detectedMedicines.length}개의 약품이 감지되었습니다.`,
        detectedMedicines: detectedMedicines,
        verifiedMedicines: verifiedMedicines,
        imageType: analysisResult.imageType,
        rawText: analysisResult.rawText,
        summary: {
          total: detectedMedicines.length,
          verified: verifiedMedicines.filter((m) => m.verified).length,
          unverified: verifiedMedicines.filter((m) => !m.verified).length,
        },
      };
    } catch (error) {
      console.error("[약품 이미지 분석] 오류:", (error as Error).message);
      throw error;
    }
  }

  /**
   * 검색 결과에서 약 직접 등록
   */
  async addMedicineFromSearch(userId: string, medicineData: any) {
    const client = this.supabaseService.getClient();
    const itemName = medicineData.itemName || medicineData.name;
    const entpName = medicineData.entpName || medicineData.manufacturer;
    const itemSeq = medicineData.itemSeq;
    const healthFoodKeywords = [
      "비타민",
      "영양제",
      "유산균",
      "오메가",
      "프로바이오틱스",
      "루테인",
      "밀크씨슬",
      "칼슘",
      "마그네슘",
      "아연",
      "홍삼",
    ];
    const looksLikeHealthFood = healthFoodKeywords.some((keyword) =>
      String(itemName || "").includes(keyword),
    );
    const isHealthFood =
      medicineData.isHealthFood ||
      medicineData._isHealthFunctionalFood ||
      looksLikeHealthFood;
    const isAIGenerated = medicineData._isAIGenerated === true;
    const source = medicineData._source || null;

    console.log(
      `[약 등록(Fast Track)] ${itemName} (${entpName}) - 기본 저장 후 백그라운드 분석 시작`,
    );

    // 1️⃣ 기본 정보로 먼저 DB 저장 (Fast Track)
    // 분석 상태를 'pending'으로 설정하여 프론트엔드에서 로딩/대기 UI 표시 가능하도록 함
    const basicQrData = {
      itemSeq,
      itemName,
      entpName,
      _isHealthFunctionalFood: isHealthFood,
      _isAIGenerated: isAIGenerated,
      _source: source,
      _analysisStatus: "pending", // 분석 대기 상태
    };

    const recordData = {
      user_id: userId,
      name: itemName,
      drug_class: entpName, // 임시로 제조사명 사용 (AI 분석 후 업데이트)
      dosage: medicineData.dosage || null,
      frequency: medicineData.frequency || null,
      qr_code_data: JSON.stringify(basicQrData),
      is_active: true,
    };

    const { data, error } = await client
      .from("medicine_records")
      .insert(recordData)
      .select()
      .single();

    if (error) {
      console.error("[약 등록 실패 (기본 저장)]:", error);
      throw error;
    }

    // 2️⃣ 백그라운드 분석 실행 (비동기 - await 없음)
    // 사용자에게는 즉시 응답을 보내고, 분석은 백그라운드에서 진행
    this.processBackgroundAnalysis(data.id, userId, medicineData).catch(
      (err) => {
        console.error(`⚠️ [백그라운드 분석 에러] ID: ${data.id}`, err);
      },
    );

    // 🆕 약물 추가 시 관련 캐시 무효화 (비동기)
    this.supabaseService
      .invalidateMedicineRelatedCache(userId)
      .then((r) =>
        console.log(
          `[CacheInvalidation] 약 추가 후 캐시 무효화: ${JSON.stringify(r)}`,
        ),
      )
      .catch(() => {});

    console.log(`[약 등록(Fast Track) 완료] ID: ${data.id} - 응답 반환`);
    return {
      success: true,
      medicineRecord: data,
      message: "약 등록이 완료되었습니다. 상세 분석이 진행 중입니다.",
    };
  }

  /**
   * [백그라운드] 약물 상세 정보 조회 및 AI 통합 분석 수행
   * 분석 완료 후 DB 레코드 업데이트
   */
  async processBackgroundAnalysis(
    recordId: string,
    userId: string,
    medicineData: any,
  ) {
    const client = this.supabaseService.getClient();
    const itemName = medicineData.itemName || medicineData.name;
    const entpName = medicineData.entpName || medicineData.manufacturer;
    const itemSeq = medicineData.itemSeq;
    const healthFoodKeywords = [
      "비타민",
      "영양제",
      "유산균",
      "오메가",
      "프로바이오틱스",
      "루테인",
      "밀크씨슬",
      "칼슘",
      "마그네슘",
      "아연",
      "홍삼",
    ];
    const looksLikeHealthFood = healthFoodKeywords.some((keyword) =>
      String(itemName || "").includes(keyword),
    );
    const isHealthFood =
      medicineData.isHealthFood ||
      medicineData._isHealthFunctionalFood ||
      looksLikeHealthFood;
    const isAIGenerated = medicineData._isAIGenerated === true;
    const source = medicineData._source || null;

    console.log(
      `🔄 [백그라운드 분석 시작] ID: ${recordId}, Name: ${itemName} - 상세 조회 및 AI 분석`,
    );

    // 1. 상세 정보 조회 (API)
    let detailedData = { ...medicineData };
    const needsDetailFetch =
      !detailedData.efcyQesitm || detailedData.efcyQesitm.length < 50;

    // 데이터 정규화 함수
    const normalize = (v: any) => {
      if (v === undefined || v === null) return null;
      if (typeof v === "string" && v.trim().toLowerCase() === "null")
        return null;
      return v;
    };
    const normalizeInternal = () => {
      detailedData.efcyQesitm = normalize(detailedData.efcyQesitm);
      detailedData.useMethodQesitm = normalize(detailedData.useMethodQesitm);
      detailedData.atpnWarnQesitm = normalize(detailedData.atpnWarnQesitm);
      detailedData.atpnQesitm = normalize(detailedData.atpnQesitm);
      detailedData.intrcQesitm = normalize(detailedData.intrcQesitm);
      detailedData.seQesitm = normalize(detailedData.seQesitm);
      detailedData.depositMethodQesitm = normalize(
        detailedData.depositMethodQesitm,
      );
    };

    if (needsDetailFetch && itemSeq) {
      try {
        if (detailedData._isHealthFunctionalFood) {
          const healthFoodDetail =
            await this.externalApiClient.getHealthFoodDetail(itemSeq);
          if (healthFoodDetail) Object.assign(detailedData, healthFoodDetail);
        } else {
          // 의약품
          const eDrugDetail = await this.externalApiClient.getMedicineInfo(
            itemName,
            1,
          );
          if (
            eDrugDetail &&
            eDrugDetail.length > 0 &&
            eDrugDetail[0].itemSeq === itemSeq
          ) {
            const detail = eDrugDetail[0];
            if (detail.efcyQesitm) detailedData.efcyQesitm = detail.efcyQesitm;
            if (detail.useMethodQesitm)
              detailedData.useMethodQesitm = detail.useMethodQesitm;
            if (detail.atpnWarnQesitm)
              detailedData.atpnWarnQesitm = detail.atpnWarnQesitm;
            if (detail.intrcQesitm)
              detailedData.intrcQesitm = detail.intrcQesitm;
            if (detail.seQesitm) detailedData.seQesitm = detail.seQesitm;
            if (detail.depositMethodQesitm)
              detailedData.depositMethodQesitm = detail.depositMethodQesitm;
          } else {
            const detailApiData =
              await this.externalApiClient.getDrugApprovalDetail(itemSeq);
            if (detailApiData) {
              detailedData.efcyQesitm =
                detailApiData.EE_DOC_DATA || detailedData.efcyQesitm;
              detailedData.useMethodQesitm =
                detailApiData.UD_DOC_DATA || detailedData.useMethodQesitm;
              detailedData.atpnWarnQesitm =
                detailApiData.NB_DOC_DATA || detailedData.atpnWarnQesitm;
              detailedData.seQesitm =
                detailApiData.SE_DOC_DATA || detailedData.seQesitm;
            }
          }
        }
      } catch (e) {
        console.warn(
          `⚠️ [백그라운드] 상세정보 조회 실패 (무시): ${(e as Error).message}`,
        );
      }
    }

    normalizeInternal();

    // 2. AI 통합 분석 (최적화된 1회 호출 메서드 사용)
    let aiResult: any = null;
    try {
      const { GeminiClient } = await import("../ai/utils/gemini.client");
      const geminiApiKey = process.env.GEMINI_API_KEY;
      if (geminiApiKey) {
        const geminiClient = new GeminiClient(geminiApiKey);
        aiResult = await geminiClient.analyzeMedicineComprehensive(
          itemName,
          entpName,
          detailedData,
        );
        console.log(
          `✅ [백그라운드] AI 분석 완료 (성분: ${aiResult.mainIngredient})`,
        );
      }
    } catch (e) {
      console.warn(`⚠️ [백그라운드] AI 분석 실패:`, (e as Error).message);
    }

    // 3. DB 업데이트
    // frequency 문자열 생성
    let frequencyStr = medicineData.frequency || null;
    if (aiResult?.schedule?.timesPerDay) {
      frequencyStr = `1일 ${aiResult.schedule.timesPerDay}회`;
    }
    const finalDosage =
      aiResult?.schedule?.dosagePerTime || medicineData.dosage || null;

    const qrCodeData = {
      itemSeq: itemSeq,
      itemName: itemName,
      entpName: entpName,
      _isHealthFunctionalFood: isHealthFood,
      _isAIGenerated: isAIGenerated,
      _source: source,

      // 상세 정보
      efcyQesitm: detailedData.efcyQesitm || null,
      useMethodQesitm: detailedData.useMethodQesitm || null,
      atpnWarnQesitm: detailedData.atpnWarnQesitm || null,
      atpnQesitm: detailedData.atpnQesitm || null,
      intrcQesitm: detailedData.intrcQesitm || null,
      seQesitm: detailedData.seQesitm || null,
      depositMethodQesitm: detailedData.depositMethodQesitm || null,

      // AI 분석 결과
      mainIngredient: aiResult?.mainIngredient || itemName,
      drugClass: aiResult?.drugClass || "정보 없음",
      components: aiResult?.components || [],

      // 기존 호환성 필드
      aiAnalyzedInfo: aiResult?.enhancedInfo?.summarizedInfo || null,
      aiScheduleInfo: aiResult?.schedule || null,

      // 신규 필드
      enhancedInfo: aiResult?.enhancedInfo || null,

      // 상태 완료
      _analysisStatus: "done",
    };

    const updateData = {
      drug_class: aiResult?.drugClass || entpName,
      dosage: finalDosage,
      frequency: frequencyStr,
      qr_code_data: JSON.stringify(qrCodeData),
    };

    const { error } = await client
      .from("medicine_records")
      .update(updateData)
      .eq("id", recordId);

    if (error) {
      console.error(
        `⚠️ [백그라운드] DB 업데이트 실패 (ID: ${recordId}):`,
        error,
      );
    } else {
      console.log(
        `✨ [백그라운드] 분석 완료 및 DB 업데이트 성공 (ID: ${recordId})`,
      );
    }

    // 캐시 저장
    if (itemSeq && entpName) {
      try {
        await this.supabaseService.saveMedicineDetailCache(
          itemSeq,
          entpName,
          detailedData,
          "의약품(백그라운드)",
        );
      } catch (err) {}
    }
  }

  /**
   * 사용자의 복용 약 목록 조회
   * DB의 snake_case 필드를 camelCase로 변환하여 반환
   */
  async getMyMedicines(userId: string, activeOnly: boolean = true) {
    let query = this.supabaseService
      .getClient()
      .from("medicine_records")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    if (activeOnly) {
      query = query.eq("is_active", true);
    }

    const { data, error } = await query;

    if (error) throw error;

    // DB 필드(snake_case)를 프론트엔드 필드(camelCase)로 변환
    // qr_code_data JSON과 DB 직접 필드 모두 확인
    return data.map((record, index) => {
      const sanitize = (value: any) => {
        if (value === undefined || value === null) return null;
        if (typeof value === "string" && value.trim().toLowerCase() === "null")
          return null;
        return value;
      };

      let qrData: any = {};
      try {
        qrData = record.qr_code_data ? JSON.parse(record.qr_code_data) : {};
      } catch (err: any) {
        console.warn(
          `[getMyMedicines] qr_code_data 파싱 실패 (ID: ${record.id}):`,
          err.message,
        );
      }

      // AI 보완 정보
      const aiInfo = qrData.aiAnalyzedInfo || {};
      const aiScheduleInfo = qrData.aiScheduleInfo || {};

      // 필드 정규화 (문자열 'null' 제거 및 AI 보완 정보 적용)
      const efcyQesitm =
        sanitize(record.efcy_qesitm) ||
        sanitize(qrData.efcyQesitm) ||
        sanitize(aiInfo.efficacy);
      const useMethodQesitm =
        sanitize(record.use_method_qesitm) ||
        sanitize(qrData.useMethodQesitm) ||
        sanitize(aiScheduleInfo.recommendation) ||
        sanitize(aiInfo.usage);
      const atpnWarnQesitm =
        sanitize(record.atpn_warn_qesitm) ||
        sanitize(qrData.atpnWarnQesitm) ||
        sanitize(aiInfo.precautions);
      const atpnQesitm =
        sanitize(qrData.atpnQesitm) || sanitize(aiInfo.precautions);
      const intrcQesitm =
        sanitize(record.intrc_qesitm) ||
        sanitize(qrData.intrcQesitm) ||
        sanitize(aiInfo.interactions);
      const seQesitm =
        sanitize(record.se_qesitm) ||
        sanitize(qrData.seQesitm) ||
        sanitize(aiInfo.sideEffects);
      const depositMethodQesitm =
        sanitize(record.deposit_method_qesitm) ||
        sanitize(qrData.depositMethodQesitm) ||
        sanitize(aiInfo.storageMethod);

      // 복용량/횟수 보완 (AI 분석 결과 우선)
      const dosage =
        sanitize(record.dosage) ||
        sanitize(aiScheduleInfo.dosagePerTime) ||
        sanitize(qrData.dosage);
      const frequency =
        sanitize(record.frequency) ||
        (aiScheduleInfo.timesPerDay
          ? `1일 ${aiScheduleInfo.timesPerDay}회`
          : null) ||
        sanitize(qrData.frequency);

      const result = {
        id: record.id,
        userId: record.user_id,
        name: record.name,
        itemName: record.item_name || qrData.itemName || record.name,
        drugClass: record.drug_class,
        entpName: record.entp_name || qrData.entpName || record.drug_class,
        dosage,
        frequency,
        // DB 직접 필드 우선, qr_code_data는 대체
        itemSeq: record.item_seq || qrData.itemSeq,
        efcyQesitm,
        useMethodQesitm,
        atpnWarnQesitm,
        atpnQesitm,
        intrcQesitm,
        seQesitm,
        depositMethodQesitm,
        qrCodeData: record.qr_code_data,
        _isHealthFunctionalFood: qrData._isHealthFunctionalFood === true,
        _isAIGenerated: qrData._isAIGenerated === true,
        _source: qrData._source || null,
        isActive: record.is_active,
        createdAt: record.created_at,
        updatedAt: record.updated_at,
        // 🆕 AI 추출 성분 정보 (분석 컴포넌트용)
        mainIngredient: qrData.mainIngredient || null,
        medicineClass: qrData.drugClass || null,
        components: qrData.components || [],
        aiScheduleInfo,
        aiAnalyzedInfo: aiInfo,
        // 차트용 추가 메타데이터
        _hasDetailedInfo: !!(efcyQesitm || seQesitm || intrcQesitm),
        _hasComponents: !!(qrData.components && qrData.components.length > 0),
      };

      // 첫 번째 약품의 상세 정보 로그
      if (index === 0) {
        console.log(`[getMyMedicines] 첫 번째 약품 (${result.itemName}):`, {
          "DB efcy_qesitm": record.efcy_qesitm
            ? `있음(${record.efcy_qesitm.length}자)`
            : "null",
          "DB use_method_qesitm": record.use_method_qesitm
            ? `있음(${record.use_method_qesitm.length}자)`
            : "null",
          "DB atpn_warn_qesitm": record.atpn_warn_qesitm
            ? `있음(${record.atpn_warn_qesitm.length}자)`
            : "null",
          "최종 efcyQesitm": result.efcyQesitm
            ? `있음(${result.efcyQesitm.length}자)`
            : "null",
          "최종 useMethodQesitm": result.useMethodQesitm
            ? `있음(${result.useMethodQesitm.length}자)`
            : "null",
          "최종 atpnWarnQesitm": result.atpnWarnQesitm
            ? `있음(${result.atpnWarnQesitm.length}자)`
            : "null",
          "🆕 mainIngredient": result.mainIngredient || "null",
          "🆕 components 개수": result.components?.length || 0,
        });
      }

      return result;
    });
  }

  /**
   * 약-음식 상호작용 분석
   */
  async analyzeInteraction(medicineIds: string[], foodName: string) {
    const client = this.supabaseService.getClient();

    // 약품 정보 조회
    const { data: medicines, error } = await client
      .from("medicine_list")
      .select("name, food_interactions, interactions")
      .in("id", medicineIds);

    if (error) throw error;

    const interactions = [];

    for (const medicine of medicines) {
      // 음식 상호작용 체크
      const foodInteractions = medicine.food_interactions || [];
      const hasInteraction = foodInteractions.some(
        (food) => foodName.includes(food) || food.includes(foodName),
      );

      if (hasInteraction) {
        interactions.push({
          medicine: medicine.name,
          riskLevel: "warning",
          description: `${medicine.name}은(는) ${foodName}와(과) 상호작용 가능성이 있습니다.`,
          affectedFoods: foodInteractions,
        });
      }
    }

    return {
      foodName,
      medicineCount: medicines.length,
      interactions,
      hasRisk: interactions.length > 0,
    };
  }

  /**
   * 약 복용 기록 업데이트 (비활성화, 복용 시간대 수정 등)
   */
  async updateMedicineRecord(userId: string, recordId: string, updates: any) {
    // timeSlots 정보가 있으면 qr_code_data에 저장
    if (updates.timeSlots) {
      // 기존 레코드 조회
      const { data: existingRecord, error: fetchError } =
        await this.supabaseService
          .getClient()
          .from("medicine_records")
          .select("qr_code_data")
          .eq("id", recordId)
          .eq("user_id", userId)
          .single();

      if (fetchError) throw fetchError;

      // qr_code_data 파싱 및 업데이트
      let qrData = {};
      try {
        qrData = existingRecord.qr_code_data
          ? JSON.parse(existingRecord.qr_code_data)
          : {};
      } catch (err) {
        console.warn(
          `[updateMedicineRecord] qr_code_data 파싱 실패:`,
          (err as Error).message,
        );
      }

      // aiScheduleInfo 업데이트
      qrData["aiScheduleInfo"] = {
        timeSlots: updates.timeSlots, // ['morning', 'evening'] 형식
        timesPerDay: updates.timeSlots.length,
        dosagePerTime:
          updates.dosage || qrData["aiScheduleInfo"]?.dosagePerTime || "1정",
        recommendation: `사용자가 설정한 복용 시간대: ${updates.timeSlots
          .map((s) => {
            if (s === "morning") return "아침";
            if (s === "afternoon") return "점심";
            if (s === "evening") return "저녁";
            return s;
          })
          .join(", ")}`,
        userModified: true, // 사용자가 직접 수정한 경우
      };

      // dosage, frequency도 qr_code_data에 반영
      updates.qr_code_data = JSON.stringify(qrData);
    }

    const { data, error } = await this.supabaseService
      .getClient()
      .from("medicine_records")
      .update(updates)
      .eq("id", recordId)
      .eq("user_id", userId)
      .select()
      .single();

    if (error) throw error;

    console.log(
      `✅ [약 복용 시간 업데이트] ID: ${recordId}, 시간대: ${updates.timeSlots?.join(
        ", ",
      )}`,
    );
    return data;
  }

  /**
   * 약 복용 기록 삭제
   */
  async deleteMedicineRecord(userId: string, recordId: string) {
    const { error } = await this.supabaseService
      .getClient()
      .from("medicine_records")
      .delete()
      .eq("id", recordId)
      .eq("user_id", userId);

    if (error) throw error;

    // 🆕 약물 삭제 시 관련 캐시 무효화 (비동기)
    this.supabaseService
      .invalidateMedicineRelatedCache(userId)
      .then((r) =>
        console.log(
          `[CacheInvalidation] 약 삭제 후 캐시 무효화: ${JSON.stringify(r)}`,
        ),
      )
      .catch(() => {});

    return { success: true };
  }

  /**
   * 복용 중인 모든 약물의 상관관계 종합 분석
   * 🆕 캐시 레이어 추가: 동일 약물 조합 시 180일간 캐시 재사용
   */
  async analyzeAllMedicineInteractions(
    userId: string,
    userProfile?: { age?: number; gender?: string; diseases?: string[] },
  ) {
    const client = this.supabaseService.getClient();

    // 1단계: 복용 중인 모든 약물 조회 (인메모리 캐싱된 메서드 사용)
    const medicines = await this.supabaseService.getUserMedicines(userId);

    if (!medicines || medicines.length === 0) {
      throw new NotFoundException("복용 중인 약이 없습니다.");
    }

    console.log(`\n[약물 상관관계 분석] 복용 중인 약물: ${medicines.length}개`);
    if (userProfile && userProfile.age && userProfile.gender) {
      console.log(
        `[약물 상관관계 분석] 환자 정보: ${userProfile.age}세, ${
          userProfile.gender === "male" ? "남성" : "여성"
        }`,
      );
    }

    // 🆕 1.5단계: 캐시 확인 (약품명 기반 글로벌 키)
    const medicineNamesForCache = medicines.map((m) => m?.name).filter(Boolean);
    const cacheKey = this.buildGlobalMedicineCacheKey(
      "full",
      medicineNamesForCache,
      userProfile,
    );
    const ageGroup = this.getAgeGroup(userProfile?.age);

    console.log(`[약물 분석 캐시] 캐시 키: ${cacheKey}`);

    try {
      const { data: cachedAnalysis } = await client
        .from("medicine_analysis_cache")
        .select("*")
        .eq("cache_key", cacheKey)
        .gte(
          "created_at",
          new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
        ) // 30일 이내
        .order("created_at", { ascending: false })
        .limit(1)
        .single();

      if (cachedAnalysis?.analysis_result) {
        console.log(`[약물 분석 캐시] ✅ 캐시 적중! AI 호출 생략`);
        return {
          success: true,
          fromCache: true,
          ...cachedAnalysis.analysis_result,
        };
      }
    } catch (e) {
      console.log(`[약물 분석 캐시] 캐시 미스 - 새로 분석 시작`);
    }

    // 2단계: 각 약물의 요약 정보 추출 (DB 데이터 즉시 재사용)
    console.log(`[약물 상관관계 분석] 2단계: DB 요약 데이터 로드...`);
    const drugDetails = medicines.map((medicine: any) =>
      this.buildDrugDetail(medicine),
    );

    console.log(`[약물 상관관계 분석] 3단계: 약물 상호작용 AI 단일 분석...`);

    // AI로 약물 상호작용 분석
    const { GeminiClient } = await import("../ai/utils/gemini.client");
    const geminiApiKey = process.env.GEMINI_API_KEY;
    if (!geminiApiKey) {
      throw new Error("GEMINI_API_KEY가 설정되지 않았습니다.");
    }

    const geminiClient = new GeminiClient(geminiApiKey);
    const analysisResult = await geminiClient.analyzeAllDrugInteractions(
      drugDetails,
      userProfile,
      {
        existingDrugNames: medicineNamesForCache,
      },
    );

    console.log(`[약물 상관관계 분석] 완료`);
    console.log(
      `  - 기존 복용약 상호작용: ${analysisResult.crossInteractions?.length || 0}개`,
    );

    const finalResult = {
      success: true,
      totalMedicines: medicines.length,
      medicines: medicines.map((m) => ({
        id: m.id,
        name: m.name,
      })),
      analysis: analysisResult,
      dataSources: [
        "식품의약품안전처 e약은요 API",
        "식품의약품안전처 의약품 낱알식별 정보",
        "식품의약품안전처 의약품 제품 허가정보",
        "Gemini AI 분석",
      ],
    };

    // 🆕 캐시 저장 (비동기, 실패해도 결과 반환에 영향 없음)
    try {
      await this.insertMedicineAnalysisCache(client, {
        cache_key: cacheKey,
        user_id: userId,
        medicine_ids: medicines
          .map((m) => m.id)
          .filter(Boolean)
          .sort()
          .join(","),
        analysis_type: "full",
        age: userProfile?.age,
        gender: userProfile?.gender,
        analysis_result: finalResult,
        created_at: new Date().toISOString(),
      });
      console.log(`[약물 분석 캐시] 결과 저장 완료 (연령대: ${ageGroup})`);
    } catch (cacheError) {
      console.warn(`[약물 분석 캐시] 저장 실패 (무시):`, cacheError);
    }

    return finalResult;
  }

  async analyzeQuickCompatibility(
    userId: string,
    newMedicineNames: string[],
    userProfile?: { age?: number; gender?: string },
  ) {
    const cleanNames = Array.from(
      new Set(
        (newMedicineNames || [])
          .map((name) => String(name || "").trim())
          .filter(Boolean),
      ),
    );

    if (cleanNames.length === 0) {
      throw new BadRequestException("신규 약 이름이 필요합니다.");
    }

    const client = this.supabaseService.getClient();

    const buildQuickCompatibilityCacheKey = (
      currentMedicineNames: string[],
      normalizedNewMedicineNames: string[],
    ) => {
      const normalizedCurrentNames = Array.from(
        new Set(
          (currentMedicineNames || [])
            .map((name) => this.normalizeMedicineName(name))
            .filter(Boolean),
        ),
      ).sort();

      const normalizedNewNames = Array.from(
        new Set(
          (normalizedNewMedicineNames || [])
            .map((name) => this.normalizeMedicineName(name))
            .filter(Boolean),
        ),
      ).sort();

      const ageGroup = this.getAgeGroup(userProfile?.age);
      const genderStr = userProfile?.gender || "none";

      const rawKey = [
        "medicine-quick-compatibility",
        normalizedCurrentNames.join(",") || "none",
        normalizedNewNames.join(",") || "none",
        ageGroup,
        genderStr,
      ].join("|");

      return crypto.createHash("sha256").update(rawKey).digest("hex");
    };

    const saveQuickCompatibilityCache = async (
      cacheKey: string,
      currentMedicines: any[],
      resultPayload: any,
    ) => {
      try {
        await this.insertMedicineAnalysisCache(client, {
          cache_key: cacheKey,
          user_id: userId,
          medicine_ids: (currentMedicines || [])
            .map((m: any) => m?.id)
            .filter(Boolean)
            .sort()
            .join(","),
          analysis_type: "quick",
          age: userProfile?.age,
          gender: userProfile?.gender,
          analysis_result: resultPayload,
          created_at: new Date().toISOString(),
        });
      } catch (cacheError) {
        console.warn("[약물 퀵 호환성 캐시] 저장 실패 (무시):", cacheError);
      }
    };

    // 1단계: 복용 중인 모든 약물 조회 (인메모리 캐시 사용)
    const currentMedicines =
      await this.supabaseService.getUserMedicines(userId);
    const current = currentMedicines || [];

    const currentMedicineNames = current
      .map((m: any) => m.name)
      .filter(Boolean);
    const cacheKey = buildQuickCompatibilityCacheKey(
      currentMedicineNames,
      cleanNames,
    );

    // analysis_type 컬럼이 없는 스키마(마이그레이션 미적용)에서는 해당 필터를 생략한다.
    // cache_key 자체가 quick 전용 키(buildQuickCompatibilityCacheKey)라 식별성은 유지된다.
    const buildQuickCacheQuery = (withType: boolean) => {
      let q = client
        .from("medicine_analysis_cache")
        .select("analysis_result")
        .eq("cache_key", cacheKey);
      if (withType) q = q.eq("analysis_type", "quick");
      return q
        .gte(
          "created_at",
          new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
        )
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
    };

    let quickCacheResult = await buildQuickCacheQuery(
      this.analysisTypeColumnAvailable,
    );
    if (this.isMissingAnalysisTypeColumn(quickCacheResult.error)) {
      console.warn(
        "[약물 퀵 호환성 캐시] analysis_type 컬럼 없음 → 필터 없이 재조회 (마이그레이션 필요)",
      );
      this.analysisTypeColumnAvailable = false;
      quickCacheResult = await buildQuickCacheQuery(false);
    }
    if (quickCacheResult.error) {
      console.warn(
        "[약물 퀵 호환성 캐시] 조회 실패 (무시):",
        quickCacheResult.error.message,
      );
    }
    const quickCachedData = quickCacheResult.data;

    if (quickCachedData?.analysis_result) {
      return {
        ...quickCachedData.analysis_result,
        fromCache: true,
      };
    }

    if (current.length === 0) {
      const noCurrentResult = {
        success: true,
        status: "good",
        overallSafety: "safe",
        message:
          "현재 복용 중인 약이 없어 신규 약 단독 기준으로는 이상이 없습니다.",
        currentMedicineNames: [],
        newMedicineNames: cleanNames,
        dangerousCount: 0,
        cautionCount: 0,
        topRisk: null,
      };

      await saveQuickCompatibilityCache(cacheKey, current, noCurrentResult);
      return noCurrentResult;
    }

    const normalizeName = (value: string) =>
      String(value || "")
        .toLowerCase()
        .replace(/\([^)]*\)/g, " ")
        .replace(/\d+(?:\.\d+)?\s*(mg|g|mcg|ml|%)?/gi, " ")
        .replace(/(정|캡슐|시럽|현탁액|서방정|장용정|연질캡슐|주사액)/g, " ")
        .replace(/[^a-z0-9가-힣]/gi, "")
        .trim();

    const supplementKeywords = [
      "비타민",
      "유산균",
      "오메가",
      "루테인",
      "마그네슘",
      "프로바이오틱스",
      "홍삼",
      "밀크씨슬",
      "칼슘",
      "철분",
      "아연",
      "영양",
    ];

    const buildCandidates = (name: string) => {
      const normalized = normalizeName(name);
      const words = String(name || "")
        .split(/[\s/,+-]+/)
        .map((part) => normalizeName(part))
        .filter((part) => part.length >= 2);

      return Array.from(new Set([normalized, ...words].filter(Boolean)));
    };

    const findTextHit = (text: string, name: string) => {
      const normalizedText = normalizeName(text);
      return buildCandidates(name).some(
        (candidate) =>
          candidate.length >= 2 && normalizedText.includes(candidate),
      );
    };

    const risks = [];
    let coveredCurrentCount = 0;
    let hasSupplementLikeItem = cleanNames.some((name) =>
      supplementKeywords.some((keyword) => String(name).includes(keyword)),
    );

    for (const currentMedicine of current) {
      let qrData: any = {};
      try {
        qrData = currentMedicine?.qr_code_data
          ? JSON.parse(currentMedicine.qr_code_data)
          : {};
      } catch (e) {
        qrData = {};
      }

      if (
        qrData?._isHealthFunctionalFood === true ||
        supplementKeywords.some((keyword) =>
          String(currentMedicine?.name || "").includes(keyword),
        )
      ) {
        hasSupplementLikeItem = true;
      }

      const interactionText = [
        currentMedicine?.intrc_qesitm,
        qrData?.intrcQesitm,
        currentMedicine?.atpn_warn_qesitm,
        qrData?.atpnWarnQesitm,
        qrData?.aiAnalyzedInfo?.interactions,
        qrData?.aiAnalyzedInfo?.precautions,
      ]
        .filter(Boolean)
        .join(" ");

      if (!interactionText) continue;
      coveredCurrentCount += 1;

      for (const newName of cleanNames) {
        if (!findTextHit(interactionText, newName)) continue;

        const dangerKeywords = [
          "병용금기",
          "금기",
          "복용금지",
          "투여하지",
          "치명",
        ];
        const cautionKeywords = [
          "주의",
          "신중",
          "모니터링",
          "용량조절",
          "이상반응",
        ];
        const level = dangerKeywords.some((keyword) =>
          interactionText.includes(keyword),
        )
          ? "danger"
          : cautionKeywords.some((keyword) => interactionText.includes(keyword))
            ? "caution"
            : "caution";

        risks.push({
          currentMedicine: currentMedicine.name,
          newMedicine: newName,
          level,
          source: "public-data",
        });
      }
    }

    const uniqueRisks = Array.from(
      new Map(
        risks.map((risk) => [
          `${risk.currentMedicine}:${risk.newMedicine}:${risk.level}`,
          risk,
        ]),
      ).values(),
    );

    const dangerous = uniqueRisks.filter((risk) => risk.level === "danger");
    const caution = uniqueRisks.filter((risk) => risk.level === "caution");
    const topRisk = dangerous[0] || caution[0] || null;

    if (!topRisk) {
      const needsAiFallback =
        coveredCurrentCount === 0 ||
        coveredCurrentCount < current.length ||
        hasSupplementLikeItem;

      if (needsAiFallback) {
        const { GeminiClient } = await import("../ai/utils/gemini.client");
        const geminiApiKey = process.env.GEMINI_API_KEY;

        if (geminiApiKey) {
          const geminiClient = new GeminiClient(geminiApiKey);
          const aiFallback =
            await geminiClient.analyzeQuickMedicineCompatibilityByNames(
              currentMedicineNames,
              cleanNames,
              userProfile,
            );

          const aiFallbackResult = {
            success: true,
            status: aiFallback.status === "good" ? "good" : "bad",
            overallSafety:
              aiFallback.status === "bad"
                ? "danger"
                : aiFallback.status === "caution"
                  ? "caution"
                  : "safe",
            message: aiFallback.message,
            currentMedicineNames,
            newMedicineNames: cleanNames,
            dangerousCount: aiFallback.status === "bad" ? 1 : 0,
            cautionCount: aiFallback.status === "caution" ? 1 : 0,
            topRisk:
              aiFallback.status === "good"
                ? null
                : {
                    currentMedicine: currentMedicineNames[0] || "현재 복용약",
                    newMedicine: cleanNames[0],
                    level: aiFallback.status === "bad" ? "danger" : "caution",
                    source: "gemini-fallback",
                    reason: aiFallback.reason || "",
                  },
          };

          await saveQuickCompatibilityCache(
            cacheKey,
            current,
            aiFallbackResult,
          );
          return aiFallbackResult;
        }

        // GEMINI_API_KEY 미설정 시: 데이터 기반으로 확인 불가 → caution 반환
        const unknownResult = {
          success: true,
          status: "bad" as const,
          overallSafety: "caution" as const,
          message:
            "일부 약물의 공개 데이터가 부족하여 AI 검증이 필요합니다. 복용 전 약사 또는 의사에게 문의하세요.",
          currentMedicineNames,
          newMedicineNames: cleanNames,
          dangerousCount: 0,
          cautionCount: 1,
          topRisk: {
            currentMedicine: currentMedicineNames[0] || "현재 복용약",
            newMedicine: cleanNames[0],
            level: "caution" as const,
            source: "insufficient-data",
            reason: "공개 데이터 부족 및 AI 키 미설정",
          },
        };
        await saveQuickCompatibilityCache(cacheKey, current, unknownResult);
        return unknownResult;
      }
    }

    const finalQuickResult = {
      success: true,
      status: topRisk ? "bad" : "good",
      overallSafety:
        dangerous.length > 0 ? "danger" : topRisk ? "caution" : "safe",
      message: topRisk
        ? `${topRisk.currentMedicine} 복용 중에는 ${topRisk.newMedicine} ${topRisk.level === "danger" ? "복용 비권장" : "주의 필요"}`
        : "현재 복용약과 신규 약 사이에서 확인된 병용주의 정보가 없습니다.",
      currentMedicineNames,
      newMedicineNames: cleanNames,
      dangerousCount: dangerous.length,
      cautionCount: caution.length,
      topRisk,
    };

    await saveQuickCompatibilityCache(cacheKey, current, finalQuickResult);
    return finalQuickResult;
  }

  /**
   * 🆕 약물 상관관계 종합 분석 (스트리밍 버전)
   */
  async analyzeAllMedicineInteractionsStream(
    userId: string,
    sendEvent: (event: string, data: any) => void,
    userProfile?: { age?: number; gender?: string; diseases?: string[] },
    request?: {
      medicineNames?: string[];
      existingMedicineNames?: string[];
      newMedicineNames?: string[];
    },
  ) {
    const overrideMedicineNames = request?.medicineNames || [];
    const requestedExistingMedicineNames = request?.existingMedicineNames || [];
    const requestedNewMedicineNames = request?.newMedicineNames || [];
    const isAdHoc =
      overrideMedicineNames.length > 0 ||
      requestedExistingMedicineNames.length > 0 ||
      requestedNewMedicineNames.length > 0;

    console.log(
      `[약물 상관관계 스트리밍 분석] 사용자 ${userId} 분석 시작 (${isAdHoc ? "분리 분석" : "등록 약물"})`,
    );

    // 시작 이벤트
    sendEvent("start", {
      message: "약물 상관관계 분석을 시작합니다...",
      stages: [
        "약물 목록 조회",
        "캐시 확인",
        "약물 정보 정규화",
        "약물 상호작용 AI 분석",
      ],
    });

    try {
      // 1단계: 약물 목록 조회
      sendEvent("stage", {
        stage: 1,
        name: "약물 목록 조회",
        status: "in-progress",
        message: isAdHoc
          ? "분석 대상 약물 정보를 정리하는 중..."
          : "등록된 약물 정보를 불러오는 중...",
      });

      let registeredMedicines: any[];
      const client = this.supabaseService.getClient();

      const data = await this.supabaseService.getUserMedicines(userId);
      registeredMedicines = data ?? [];

      const medicineByNormalizedName = new Map<string, any>();
      registeredMedicines.forEach((medicine: any) => {
        const normalized = this.normalizeMedicineName(medicine?.name);
        if (normalized && !medicineByNormalizedName.has(normalized)) {
          medicineByNormalizedName.set(normalized, medicine);
        }
      });

      const toMedicineEntity = (name: string, fallbackIndex: number) => {
        const normalized = this.normalizeMedicineName(name);
        const matched = medicineByNormalizedName.get(normalized);
        if (matched) return matched;

        return {
          id: `adhoc_${fallbackIndex}`,
          name,
          dosage: "1회 분량",
          frequency: "1일 권장 횟수",
          qr_code_data: null,
          is_active: true,
        };
      };

      const normalizedUniqueNames = (names: string[]) =>
        Array.from(
          new Set(
            (names || [])
              .map((name) => String(name || "").trim())
              .filter(Boolean)
              .map((name) => this.normalizeMedicineName(name)),
          ),
        );

      const hasSeparatedPayload =
        requestedExistingMedicineNames.length > 0 ||
        requestedNewMedicineNames.length > 0;

      const existingNames = hasSeparatedPayload
        ? normalizedUniqueNames(requestedExistingMedicineNames)
        : [];
      const newNames = hasSeparatedPayload
        ? normalizedUniqueNames(requestedNewMedicineNames)
        : normalizedUniqueNames(overrideMedicineNames);

      const existingMedicines = hasSeparatedPayload
        ? existingNames.map((name, idx) => toMedicineEntity(name, idx))
        : [];

      const newMedicines = newNames.map((name, idx) =>
        toMedicineEntity(name, existingMedicines.length + idx),
      );

      const medicines = hasSeparatedPayload
        ? [...existingMedicines, ...newMedicines]
        : newMedicines.length > 0
          ? newMedicines
          : registeredMedicines;

      const resolvedExistingMedicines = hasSeparatedPayload
        ? existingMedicines
        : newMedicines.length > 0
          ? []
          : registeredMedicines;

      if (!medicines || medicines.length === 0) {
        sendEvent("stage", {
          stage: 1,
          status: "complete",
          message: "등록된 약이 없습니다.",
        });
        sendEvent("result", {
          success: false,
          message: "분석할 약이 없습니다. 먼저 약을 등록해주세요.",
        });
        return;
      }

      sendEvent("stage", {
        stage: 1,
        status: "complete",
        message: `${medicines.length}개 약물 조회 완료 (기존 ${resolvedExistingMedicines.length} / 신규 ${newMedicines.length})`,
      });

      if (!this.legacyCacheCleanupDone) {
        this.legacyCacheCleanupDone = true;
        this.supabaseService
          .cleanupLegacyMedicineInteractionArtifacts()
          .catch((e) =>
            console.warn("[CacheCleanup] 레거시 캐시 정리 실패:", e.message),
          );
      }

      // 2단계: 캐시 확인 (임시 분석은 캐시 스킵)
      sendEvent("stage", {
        stage: 2,
        name: "캐시 확인",
        status: "in-progress",
        message: "글로벌 캐시를 확인하는 중...",
      });

      const analysisType: "full" | "single" | "existing" | "delta" =
        newMedicines.length > 0 && resolvedExistingMedicines.length > 0
          ? "delta"
          : newMedicines.length === 1
            ? "single"
            : newMedicines.length > 1
              ? "full"
              : "existing";

      const focusMedicine =
        newMedicines.length > 0
          ? newMedicines
              .map((m) => m?.name)
              .filter(Boolean)
              .sort()
              .join(",")
          : undefined;

      const medicineNamesForCache = medicines
        .map((m) => m?.name)
        .filter(Boolean);
      const cacheKey = this.buildGlobalMedicineCacheKey(
        analysisType,
        medicineNamesForCache,
        userProfile,
        focusMedicine,
      );
      const ageGroup = this.getAgeGroup(userProfile?.age);
      const genderStr = userProfile?.gender || "none";

      console.log(
        `[약물 분석 캐시] 캐시 키: ${cacheKey.substring(0, 16)}... (type=${analysisType})`,
      );

      let cachedAnalysis: any = null;
      const { data: fullCachedData } = await client
        .from("medicine_analysis_cache")
        .select("*")
        .eq("cache_key", cacheKey)
        .gte(
          "created_at",
          new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
        )
        .order("created_at", { ascending: false })
        .limit(1)
        .single();

      cachedAnalysis = fullCachedData;

      if (cachedAnalysis) {
        const sanitized = this.stripLegacyAnalysisFields(
          cachedAnalysis.analysis_result,
        );

        if (sanitized.changed && cachedAnalysis.id) {
          await client
            .from("medicine_analysis_cache")
            .update({ analysis_result: sanitized.analysisResult })
            .eq("id", cachedAnalysis.id);
        }

        console.log(`[약물 분석 캐시] 캐시 적중! 저장된 결과 반환`);

        sendEvent("stage", {
          stage: 2,
          status: "complete",
          message: "이전 분석 결과를 찾았습니다 (즉시 로드)",
        });

        // 캐시된 결과를 그대로 전송
        sendEvent("result", {
          success: true,
          fromCache: true,
          data: sanitized.analysisResult,
        });

        console.log(`[약물 상관관계 스트리밍 분석] 캐시로부터 완료`);
        return;
      }

      console.log(`[약물 분석 캐시] 캐시 미스 - 새로 분석 시작`);

      sendEvent("stage", {
        stage: 2,
        status: "complete",
        message: "캐시 없음 - 새로 분석을 시작합니다",
      });

      // 3단계: 약물 기본 정보 및 요약 데이터 로드 (DB 즉각 재사용)
      sendEvent("stage", {
        stage: 3,
        name: "약물 정보 로드",
        status: "in-progress",
        message: "신규/기존 약물 컨텍스트를 준비합니다...",
      });

      const drugDetails = medicines.map((medicine: any) =>
        this.buildDrugDetail(medicine),
      );

      sendEvent("stage", {
        stage: 3,
        status: "complete",
        message: `약물 정보 로드 완료`,
      });

      // 3.5단계: 섹션 캐시 번들 재사용 시도
      const sectionConditions = { ageGroup, gender: genderStr };
      const cacheOptions = {
        analysisType,
        focusMedicineName: focusMedicine,
      };

      const sectionCacheMap =
        await this.supabaseService.getMedicineSectionCacheBatch(
          [
            {
              sectionType: "safety",
              medicineNames: medicineNamesForCache,
              conditions: {},
            },
            {
              sectionType: "interactions",
              medicineNames: medicineNamesForCache,
              conditions: {},
            },
            {
              sectionType: "guide",
              medicineNames: medicineNamesForCache,
              conditions: { ageGroup },
            },
            {
              sectionType: "summary",
              medicineNames: medicineNamesForCache,
              conditions: sectionConditions,
            },
          ],
          cacheOptions,
        );

      const cachedSafety = sectionCacheMap["safety"];
      const cachedInteractions = sectionCacheMap["interactions"];
      const cachedGuide = sectionCacheMap["guide"];
      const cachedSummary = sectionCacheMap["summary"];

      const hasSectionBundle =
        !!cachedSafety &&
        !!cachedInteractions &&
        !!cachedGuide &&
        !!cachedSummary;

      const hasUsableDeltaNewDrugAnalysis =
        analysisType !== "delta" ||
        !!cachedInteractions?.newDrugAnalysis?.efficacy ||
        !!cachedInteractions?.newDrugAnalysis?.sideEffects ||
        !!cachedInteractions?.newDrugAnalysis?.precautions;

      if (hasSectionBundle && hasUsableDeltaNewDrugAnalysis) {
        const sectionAnalysis = {
          overallSafety: cachedSafety.overallSafety,
          overallScore: cachedSafety.overallScore,
          scoreReason: cachedSafety.scoreReason,
          newDrugAnalysis: cachedInteractions.newDrugAnalysis || null,
          crossInteractions: cachedInteractions.crossInteractions || [],
          actionGuide: cachedGuide.actionGuide || [],
          foodGuide: cachedSummary.foodGuide || null,
          summary: cachedSummary.summary,
        };

        const finalResultFromSections = {
          totalMedicines: medicines.length,
          existingMedicines: resolvedExistingMedicines
            .map((m) => m?.name)
            .filter(Boolean),
          newMedicines: newMedicines.map((m) => m?.name).filter(Boolean),
          medicines: medicines.map((m) => ({
            id: m.id,
            name: m.name,
          })),
          analysis: sectionAnalysis,
          dataSources: ["Section Global Cache"],
        };

        sendEvent("stage", {
          stage: 4,
          status: "complete",
          message: "섹션 캐시 재사용으로 분석을 완료했습니다",
        });

        sendEvent("result", {
          success: true,
          fromCache: true,
          fromSectionCache: true,
          data: finalResultFromSections,
        });

        console.log(`[약물 상관관계 스트리밍 분석] 섹션 캐시로 완료`);
        return;
      }

      // 4단계: 약물 상호작용 AI 분석
      sendEvent("stage", {
        stage: 4,
        name: "약물 상호작용 AI 분석",
        status: "in-progress",
        message: "AI가 약물 간 상호작용을 분석 중...",
      });

      const { GeminiClient } = await import("../ai/utils/gemini.client");
      const geminiApiKey = process.env.GEMINI_API_KEY;
      if (!geminiApiKey) {
        throw new Error("GEMINI_API_KEY가 설정되지 않았습니다.");
      }

      const geminiClient = new GeminiClient(geminiApiKey);
      const existingMedicineNames = resolvedExistingMedicines
        .map((m) => m?.name)
        .filter(Boolean);

      let existingBaselineAnalysis: any = null;

      if (analysisType === "delta" && existingMedicineNames.length > 0) {
        const existingOnlyCacheKey = this.buildGlobalMedicineCacheKey(
          "existing",
          existingMedicineNames,
          userProfile,
        );

        const { data: existingOnlyCached } = await client
          .from("medicine_analysis_cache")
          .select("*")
          .eq("cache_key", existingOnlyCacheKey)
          .gte(
            "created_at",
            new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
          )
          .order("created_at", { ascending: false })
          .limit(1)
          .single();

        if (existingOnlyCached?.analysis_result?.analysis) {
          existingBaselineAnalysis =
            existingOnlyCached.analysis_result.analysis;
          console.log("[약물 분석 캐시] existing baseline 캐시 적중");
        }
        // 캐시 미스 시 추가 AI 호출 없이 baseline=null로 계속 진행
      }

      const existingBaselineSummary = existingBaselineAnalysis?.summary
        ? String(existingBaselineAnalysis.summary)
            .replace(/\s+/g, " ")
            .trim()
            .substring(0, 120)
        : undefined;

      const analysisResult: any = await geminiClient.analyzeAllDrugInteractions(
        drugDetails,
        userProfile,
        {
          existingDrugNames: existingMedicineNames,
          newDrugNames: newMedicines.map((m) => m?.name).filter(Boolean),
          existingBaselineSummary,
        },
      );

      sendEvent("stage", {
        stage: 4,
        status: "complete",
        message: "약물 상호작용 분석 완료",
      });

      // 최종 결과 데이터 구성
      const finalResult = {
        totalMedicines: medicines.length,
        existingMedicines: resolvedExistingMedicines
          .map((m) => m?.name)
          .filter(Boolean),
        newMedicines: newMedicines.map((m) => m?.name).filter(Boolean),
        medicines: medicines.map((m) => ({
          id: m.id,
          name: m.name,
        })),
        analysis: analysisResult,
        dataSources: [
          "식품의약품안전처 e약은요 API",
          "식품의약품안전처 의약품 낱알식별 정보",
          "식품의약품안전처 의약품 제품 허가정보",
          "Gemini AI 분석",
        ],
      };

      // 🆕 섹션별 글로벌 캐시 저장 (비동기) - 임시 분석 및 fallback은 스킵
      const medicineNames = medicines.map((m) => m.name);
      const dataSources = ["식품의약품안전처 e약은요 API", "Gemini AI 분석"];

      if (!(analysisResult as any)._isFallback) {
        // 1. 안전도 (약물 조합만)
        this.supabaseService
          .saveMedicineSectionCache(
            "safety",
            medicineNames,
            {},
            {
              overallSafety: analysisResult.overallSafety,
              overallScore: analysisResult.overallScore,
              scoreReason: analysisResult.scoreReason,
            },
            dataSources,
            {
              analysisType,
              focusMedicineName: focusMedicine,
            },
          )
          .catch((e) =>
            console.warn("[MedicineSectionCache] safety 저장 실패:", e.message),
          );

        // 2. 상호작용 (신규약 중심)
        this.supabaseService
          .saveMedicineSectionCache(
            "interactions",
            medicineNames,
            {},
            {
              newDrugAnalysis: analysisResult.newDrugAnalysis || null,
              crossInteractions: analysisResult.crossInteractions || [],
            },
            dataSources,
            {
              analysisType,
              focusMedicineName: focusMedicine,
            },
          )
          .catch((e) =>
            console.warn(
              "[MedicineSectionCache] interactions 저장 실패:",
              e.message,
            ),
          );

        // 3. 복용 가이드 (약물 + 연령대)
        this.supabaseService
          .saveMedicineSectionCache(
            "guide",
            medicineNames,
            { ageGroup },
            {
              actionGuide: analysisResult.actionGuide || [],
            },
            dataSources,
            {
              analysisType,
              focusMedicineName: focusMedicine,
            },
          )
          .catch((e) =>
            console.warn("[MedicineSectionCache] guide 저장 실패:", e.message),
          );

        // 4. 한줄 요약 (약물 + 연령대 + 성별)
        this.supabaseService
          .saveMedicineSectionCache(
            "summary",
            medicineNames,
            sectionConditions,
            {
              summary: analysisResult.summary,
              foodGuide: analysisResult.foodGuide || null,
            },
            dataSources,
            {
              analysisType,
              focusMedicineName: focusMedicine,
            },
          )
          .catch((e) =>
            console.warn(
              "[MedicineSectionCache] summary 저장 실패:",
              e.message,
            ),
          );

        // 전체 분석 결과 캐시 저장
        try {
          await this.insertMedicineAnalysisCache(client, {
            cache_key: cacheKey,
            user_id: userId,
            medicine_ids: medicines
              .map((m) => m.id)
              .filter(Boolean)
              .sort()
              .join(","),
            analysis_type: analysisType,
            age: userProfile?.age,
            gender: userProfile?.gender,
            analysis_result: finalResult,
            created_at: new Date().toISOString(),
          });
          console.log(`[약물 분석 캐시] 결과 저장 완료 (연령대: ${ageGroup})`);
        } catch (cacheError) {
          console.error(`[약물 분석 캐시] 저장 실패:`, cacheError);
        }
      } else {
        console.warn("[약물 분석 캐시] fallback 결과는 캐시하지 않음");
      }

      // 최종 결과 전송
      sendEvent("result", {
        success: true,
        fromCache: false,
        data: finalResult,
      });

      console.log(`[약물 상관관계 스트리밍 분석] 완료`);
    } catch (error) {
      console.error("[약물 상관관계 스트리밍 분석] 오류:", error);
      throw error;
    }
  }

  /**
   * 약 분석 이력 저장 (DB)
   */
  async saveAnalysisHistory(
    userId: string,
    data: {
      medicineNames: string[];
      verifiedMedicines?: any[];
      existingMedicineNames?: string[];
      newMedicineNames?: string[];
      quickCheck?: { status: string; message: string };
      detailedAnalysis?: any;
      overallScore?: number;
      overallSafety?: string;
      inputImageUrl?: string;
    },
  ) {
    try {
      return await this.supabaseService.saveMedicineAnalysis({
        userId,
        ...data,
      });
    } catch (error) {
      console.error("[분석이력저장] 오류:", error);
      throw error;
    }
  }

  /**
   * 약 분석 이력 조회
   */
  async getAnalysisHistory(
    userId: string,
    limit: number = 10,
    offset: number = 0,
  ) {
    try {
      return await this.supabaseService.getMedicineAnalysisHistory(
        userId,
        limit,
        offset,
      );
    } catch (error) {
      console.error("[분석이력조회] 오류:", error);
      return [];
    }
  }
}
