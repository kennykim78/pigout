import { Injectable, HttpException, HttpStatus } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import * as crypto from "crypto";
import { setUsageSink } from "../ai/utils/ai-usage-logger";

@Injectable()
export class SupabaseService {
  /**
   * 기기ID로 사용자를 찾지 못했을 때 서비스 계층이 사용하는 센티널 UUID.
   * users 테이블에는 실제로 존재하지 않으므로 FK 대상 컬럼에 기록해서는 안 된다.
   */
  static readonly ANONYMOUS_USER_ID = "00000000-0000-0000-0000-000000000000";

  private supabase: SupabaseClient;
  private medicineDetailCacheAvailable = true;

  private sanitizeLegacyMedicineInteractionSectionData(sectionData: any): {
    sectionData: any;
    changed: boolean;
  } {
    if (!sectionData || typeof sectionData !== "object") {
      return { sectionData, changed: false };
    }

    const sanitized = { ...sectionData };
    let changed = false;

    if ("keyInteractions" in sanitized) {
      delete sanitized.keyInteractions;
      changed = true;
    }

    if ("interactions" in sanitized) {
      delete sanitized.interactions;
      changed = true;
    }

    return { sectionData: sanitized, changed };
  }

  constructor(private configService: ConfigService) {
    const supabaseUrl =
      this.configService.get<string>("SUPABASE_URL") ||
      process.env.SUPABASE_URL;
    const supabaseKey =
      this.configService.get<string>("SUPABASE_SERVICE_ROLE_KEY") ||
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      this.configService.get<string>("SUPABASE_ANON_KEY") ||
      process.env.SUPABASE_ANON_KEY;

    if (!supabaseUrl || !supabaseKey) {
      // 보다 친절한 오류 메시지 + 가짜 클라이언트 생성 (기본 기능은 비활성)
      console.warn(
        "[Supabase] 환경변수 누락: SUPABASE_URL 또는 SUPABASE_ANON_KEY. Mock 클라이언트 사용",
      );
      // 간단한 mock 객체 (필요 메서드 최소 구현)
      // 실제 호출 시 에러를 던져 문제를 빨리 발견하도록 함
      this.supabase = {
        from: () => ({
          select: () => ({ data: null, error: new Error("Supabase 미설정") }),
          insert: () => ({ data: null, error: new Error("Supabase 미설정") }),
          update: () => ({ data: null, error: new Error("Supabase 미설정") }),
          delete: () => ({ error: new Error("Supabase 미설정") }),
          eq: () => ({ data: null, error: new Error("Supabase 미설정") }),
          in: () => ({ data: null, error: new Error("Supabase 미설정") }),
          order: () => ({ data: null, error: new Error("Supabase 미설정") }),
        }),
        storage: {
          from: () => ({
            upload: () => ({ data: null, error: new Error("Supabase 미설정") }),
            getPublicUrl: () => ({ data: { publicUrl: "" } }),
          }),
        },
      } as any;
      return;
    }

    this.supabase = createClient(supabaseUrl, supabaseKey);

    // AI 사용량 기록기에 service-role 클라이언트를 공유 (lazy 생성 회피).
    // setUsageSink는 절대 throw하지 않는 단순 대입이며, 실패해도 무관.
    try {
      setUsageSink(this.supabase);
    } catch {
      /* no-op */
    }
  }

  getClient(): SupabaseClient {
    return this.supabase;
  }

  /**
   * 약품 상세 캐시 테이블이 없을 때 캐시 기능을 조용히 비활성화하여 반복 오류를 막는다.
   */
  private handleMedicineDetailCacheMissing(
    error: any,
    context: string,
  ): boolean {
    const message = String(error?.message || error || "").toLowerCase();
    if (message.includes("medicine_detail_cache")) {
      if (this.medicineDetailCacheAvailable) {
        console.warn(
          `[MedicineDetailCache] 테이블 없음 → 캐시 비활성화 (${context}): ${message}`,
        );
      }
      this.medicineDetailCacheAvailable = false;
      return true;
    }
    return false;
  }

  // 음식 정보 저장
  async saveFoodAnalysis(data: {
    id?: string;
    foodName: string;
    imageUrl?: string;
    score?: number;
    analysis?: string;
    diseases?: string[];
    detailedAnalysis?: string;
    userId?: string;
    analysisMode?: string;
  }) {
    // camelCase를 snake_case로 변환
    const dbData: any = {
      food_name: data.foodName,
    };

    if (data.imageUrl !== undefined) dbData.image_url = data.imageUrl;
    if (data.score !== undefined) dbData.score = data.score;
    if (data.analysis !== undefined) dbData.analysis = data.analysis;
    if (data.diseases !== undefined) dbData.diseases = data.diseases;
    if (data.analysisMode !== undefined)
      dbData.analysis_mode = data.analysisMode;
    // 🛠️ [FK 위반 방지] 기기ID로 사용자를 찾지 못한 호출부가 센티널 UUID
    // "00000000-...-000000000000" 을 그대로 넘기면 food_analysis_user_id_fkey 위반(23503)으로
    // 저장이 통째로 실패한다. user_id 컬럼은 NULL 허용이므로 익명 저장으로 강등한다.
    if (
      data.userId !== undefined &&
      data.userId !== null &&
      data.userId !== SupabaseService.ANONYMOUS_USER_ID
    ) {
      dbData.user_id = data.userId;
    }
    if (data.detailedAnalysis !== undefined)
      dbData.detailed_analysis = data.detailedAnalysis;

    if (data.id) {
      // ID가 있으면 업데이트
      const { data: result, error } = await this.supabase
        .from("food_analysis")
        .update(dbData)
        .eq("id", data.id)
        .select();

      if (error) {
        console.error("Supabase update error:", error);
        throw new HttpException(
          `데이터베이스 업데이트 실패: ${error.message}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
      return result;
    } else {
      // ID가 없으면 신규 삽입
      // 신규 삽입시에는 기본값 보장
      if (dbData.analysis_mode === undefined) dbData.analysis_mode = "full";
      if (dbData.diseases === undefined) dbData.diseases = [];

      const { data: result, error } = await this.supabase
        .from("food_analysis")
        .insert([dbData])
        .select();

      if (error) {
        console.error("Supabase save error:", error);
        throw new HttpException(
          `데이터베이스 저장 실패: ${error.message}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
      return result;
    }
  }

  // 음식 정보 조회
  async getFoodAnalysis(id: string) {
    const { data, error } = await this.supabase
      .from("food_analysis")
      .select("*")
      .eq("id", id)
      .single();

    if (error) throw error;
    return data;
  }

  // ================================================================
  // 캐시 관련 메서드
  // ================================================================

  /**
   * 캐시 키 생성: 음식명 + 질병목록 + 약물목록 + 분석모드의 MD5 해시
   * @param analysisMode 분석 모드 ('quick' | 'full') - Result01과 Result02 캐시 분리용
   */
  generateCacheKey(
    foodName: string,
    diseases: string[],
    medicines: string[],
    analysisMode: string = "full",
  ): string {
    const normalizedFood = foodName.trim().toLowerCase();
    const sortedDiseases = [...diseases].sort().join(",").toLowerCase();
    const sortedMedicines = [...medicines].sort().join(",").toLowerCase();
    const raw = `${normalizedFood}|${sortedDiseases}|${sortedMedicines}|${analysisMode}`;
    return crypto.createHash("md5").update(raw).digest("hex");
  }

  /**
   * 캐시 조회: 동일한 음식+질병+약물 조합이 있으면 반환
   */
  async getCachedAnalysis(cacheKey: string): Promise<any | null> {
    try {
      const { data, error } = await this.supabase
        .from("analysis_cache")
        .select("*")
        .eq("cache_key", cacheKey)
        .gt("expires_at", new Date().toISOString())
        .single();

      if (error || !data) {
        return null;
      }

      // 캐시 히트 카운트 증가 (비동기로 처리)
      this.supabase
        .from("analysis_cache")
        .update({
          hit_count: data.hit_count + 1,
          last_hit_at: new Date().toISOString(),
        })
        .eq("id", data.id)
        .then(() =>
          console.log(
            `[Cache] 히트: ${data.food_name} (${data.hit_count + 1}회)`,
          ),
        );

      return data;
    } catch (error) {
      console.warn("[Cache] 조회 실패:", error.message);
      return null;
    }
  }

  /**
   * 캐시 저장: 분석 결과를 캐시에 저장
   */
  async saveCachedAnalysis(data: {
    cacheKey: string;
    foodName: string;
    diseases: string[];
    medicines: string[];
    score: number;
    analysis: string;
    detailedAnalysis: any;
    analysisMode?: string;
  }): Promise<void> {
    try {
      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + 180); // 180일(6개월) 후 만료

      const { error } = await this.supabase.from("analysis_cache").upsert(
        [
          {
            cache_key: data.cacheKey,
            food_name: data.foodName,
            diseases: data.diseases,
            medicines: data.medicines,
            score: data.score,
            analysis: data.analysis,
            detailed_analysis: data.detailedAnalysis,
            analysis_mode: data.analysisMode || "quick-ai",
            expires_at: expiresAt.toISOString(),
          },
        ],
        {
          onConflict: "cache_key",
        },
      );

      if (error) {
        console.warn("[Cache] 저장 실패:", error.message);
      } else {
        console.log(
          `[Cache] 저장 완료: ${data.foodName} (키: ${data.cacheKey.substring(
            0,
            8,
          )}...)`,
        );
      }
    } catch (error) {
      console.warn("[Cache] 저장 중 오류:", error.message);
    }
  }

  /**
   * 캐시 통계 조회
   */
  async getCacheStatistics(): Promise<any> {
    try {
      const { data, error } = await this.supabase
        .from("analysis_cache")
        .select("hit_count, created_at, food_name");

      if (error) {
        console.warn("[Cache] 통계 조회 실패:", error.message);
        return null;
      }

      const totalEntries = data.length;
      const totalHits = data.reduce(
        (sum, item) => sum + (item.hit_count || 0),
        0,
      );
      const avgHits = totalEntries > 0 ? totalHits / totalEntries : 0;

      return {
        totalEntries,
        totalHits,
        avgHits: avgHits.toFixed(2),
        estimatedSavings: `약 ${(totalHits * 0.01).toFixed(
          2,
        )}달러 (AI API 비용 기준)`,
      };
    } catch (error) {
      console.warn("[Cache] 통계 조회 중 오류:", error.message);
      return null;
    }
  }

  // ================================================================
  // 🆕 섹션별 글로벌 캐싱 (8개 섹션)
  // ================================================================

  /**
   * 섹션별 캐시 키 생성
   * - nutrition, recipe: 음식명만
   * - pros_cons, alternatives: 음식명 + 질병
   * - drug_interactions, timing_guide: 음식명 + 약물
   * - serving_size: 음식명 + 질병 + 나이/성별
   * - summary: 음식명 + 질병 + 약물 + 나이/성별
   */
  generateSectionCacheKey(
    sectionType: string,
    foodName: string,
    conditions: {
      diseases?: string[];
      medicines?: string[];
      ageGroup?: string;
      gender?: string;
    },
  ): string {
    const normalizedFood = foodName.trim().toLowerCase();
    let raw = `${sectionType}|${normalizedFood}`;

    // 섹션별 조건 추가
    switch (sectionType) {
      case "nutrition":
      case "recipe":
        // 음식명만
        break;

      case "pros_cons":
      case "alternatives":
        // 음식명 + 질병
        const sortedDiseases1 = [...(conditions.diseases || [])]
          .sort()
          .join(",")
          .toLowerCase();
        raw += `|${sortedDiseases1}`;
        break;

      case "drug_interactions":
      case "timing_guide":
        // 음식명 + 약물
        const sortedMedicines = [...(conditions.medicines || [])]
          .sort()
          .join(",")
          .toLowerCase();
        raw += `|${sortedMedicines}`;
        break;

      case "serving_size":
        // 음식명 + 질병 + 나이/성별
        const sortedDiseases2 = [...(conditions.diseases || [])]
          .sort()
          .join(",")
          .toLowerCase();
        raw += `|${sortedDiseases2}|${conditions.ageGroup || "unknown"}|${
          conditions.gender || "unknown"
        }`;
        break;

      case "summary":
        // 모든 조건
        const sortedDiseases3 = [...(conditions.diseases || [])]
          .sort()
          .join(",")
          .toLowerCase();
        const sortedMedicines2 = [...(conditions.medicines || [])]
          .sort()
          .join(",")
          .toLowerCase();
        raw += `|${sortedDiseases3}|${sortedMedicines2}|${
          conditions.ageGroup || "unknown"
        }|${conditions.gender || "unknown"}`;
        break;
    }

    return crypto.createHash("md5").update(raw).digest("hex");
  }

  /**
   * 섹션별 캐시 조회
   */
  async getSectionCache(
    sectionType: string,
    foodName: string,
    conditions: {
      diseases?: string[];
      medicines?: string[];
      ageGroup?: string;
      gender?: string;
    },
  ): Promise<any | null> {
    try {
      const cacheKey = this.generateSectionCacheKey(
        sectionType,
        foodName,
        conditions,
      );

      const { data, error } = await this.supabase
        .from("section_cache")
        .select("*")
        .eq("cache_key", cacheKey)
        .gt("expires_at", new Date().toISOString())
        .single();

      if (error || !data) {
        return null;
      }

      // 히트 카운트 증가 (비동기)
      this.supabase
        .from("section_cache")
        .update({
          hit_count: (data.hit_count || 0) + 1,
          last_hit_at: new Date().toISOString(),
        })
        .eq("id", data.id)
        .then(() =>
          console.log(
            `[SectionCache] ✅ 캐시 히트: ${sectionType}/${foodName} (${
              data.hit_count + 1
            }회)`,
          ),
        );

      return data.section_data;
    } catch (error) {
      console.warn(`[SectionCache] 조회 실패 (${sectionType}):`, error.message);
      return null;
    }
  }

  /**
   * 섹션별 캐시 저장 (90일 만료)
   */
  async saveSectionCache(
    sectionType: string,
    foodName: string,
    conditions: {
      diseases?: string[];
      medicines?: string[];
      ageGroup?: string;
      gender?: string;
    },
    sectionData: any,
    dataSources: string[] = [],
  ): Promise<void> {
    try {
      const cacheKey = this.generateSectionCacheKey(
        sectionType,
        foodName,
        conditions,
      );

      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + 180); // 180일(6개월) 만료

      const { error } = await this.supabase.from("section_cache").upsert(
        [
          {
            cache_key: cacheKey,
            section_type: sectionType,
            food_name: foodName.trim().toLowerCase(),
            diseases: conditions.diseases || [],
            medicines: conditions.medicines || [],
            age_group: conditions.ageGroup || null,
            gender: conditions.gender || null,
            section_data: sectionData,
            data_sources: dataSources,
            expires_at: expiresAt.toISOString(),
          },
        ],
        {
          onConflict: "cache_key",
        },
      );

      if (error) {
        console.warn(
          `[SectionCache] 저장 실패 (${sectionType}):`,
          error.message,
        );
      } else {
        console.log(
          `[SectionCache] 저장 완료: ${sectionType}/${foodName} (키: ${cacheKey.substring(
            0,
            8,
          )}...)`,
        );
      }
    } catch (error) {
      console.warn(`[SectionCache] 저장 오류 (${sectionType}):`, error.message);
    }
  }

  // ================================================================
  // 🆕 약물 분석 섹션별 글로벌 캐싱 (5개 섹션)
  // ================================================================

  /**
   * 약물 섹션별 캐시 키 생성
   * - safety, interactions: 약물 조합만
   * - guide, alternatives: 약물 조합 + 연령대
   * - summary: 약물 조합 + 연령대 + 성별
   */
  generateMedicineSectionCacheKey(
    sectionType: string,
    medicineNames: string[],
    conditions: {
      ageGroup?: string;
      gender?: string;
    },
    cacheOptions?: {
      analysisType?: "single" | "delta" | "full" | "existing";
      focusMedicineName?: string;
    },
  ): string {
    const sortedMedicines = [...medicineNames].sort().join(",").toLowerCase();
    let raw = `medicine_${sectionType}|${
      cacheOptions?.analysisType || "full"
    }|${(cacheOptions?.focusMedicineName || "none").toLowerCase()}|${sortedMedicines}`;

    // 섹션별 조건 추가
    switch (sectionType) {
      case "safety":
      case "interactions":
        // 약물 조합만
        break;

      case "guide":
      case "alternatives":
        // 약물 조합 + 연령대
        raw += `|${conditions.ageGroup || "unknown"}`;
        break;

      case "summary":
        // 모든 조건
        raw += `|${conditions.ageGroup || "unknown"}|${
          conditions.gender || "unknown"
        }`;
        break;
    }

    return crypto.createHash("md5").update(raw).digest("hex");
  }

  /**
   * 약물 섹션별 캐시 조회
   */
  async getMedicineSectionCache(
    sectionType: string,
    medicineNames: string[],
    conditions: {
      ageGroup?: string;
      gender?: string;
    },
    cacheOptions?: {
      analysisType?: "single" | "delta" | "full" | "existing";
      focusMedicineName?: string;
    },
  ): Promise<any | null> {
    try {
      const cacheKey = this.generateMedicineSectionCacheKey(
        sectionType,
        medicineNames,
        conditions,
        cacheOptions,
      );

      const { data, error } = await this.supabase
        .from("section_cache")
        .select("*")
        .eq("cache_key", cacheKey)
        .gt("expires_at", new Date().toISOString())
        .single();

      if (error || !data) {
        return null;
      }

      // 히트 카운트 증가 (비동기)
      this.supabase
        .from("section_cache")
        .update({
          hit_count: (data.hit_count || 0) + 1,
          last_hit_at: new Date().toISOString(),
        })
        .eq("id", data.id)
        .then(() =>
          console.log(
            `[MedicineSectionCache] ✅ 캐시 히트: ${sectionType} (${
              data.hit_count + 1
            }회)`,
          ),
        );

      return data.section_data;
    } catch (error) {
      console.warn(
        `[MedicineSectionCache] 조회 실패 (${sectionType}):`,
        error.message,
      );
      return null;
    }
  }

  /**
   * 약물 섹션 캐시 배치 조회 (단일 쿼리)
   */
  async getMedicineSectionCacheBatch(
    requests: Array<{
      sectionType: string;
      medicineNames: string[];
      conditions: {
        ageGroup?: string;
        gender?: string;
      };
    }>,
    cacheOptions?: {
      analysisType?: "single" | "delta" | "full" | "existing";
      focusMedicineName?: string;
    },
  ): Promise<Record<string, any | null>> {
    const result: Record<string, any | null> = {};

    try {
      if (!requests || requests.length === 0) {
        return result;
      }

      const keyMeta = requests.map((request) => {
        const cacheKey = this.generateMedicineSectionCacheKey(
          request.sectionType,
          request.medicineNames,
          request.conditions,
          cacheOptions,
        );
        return {
          sectionType: request.sectionType,
          cacheKey,
        };
      });

      const cacheKeys = keyMeta.map((item) => item.cacheKey);

      const { data, error } = await this.supabase
        .from("section_cache")
        .select("id, cache_key, hit_count, section_data")
        .in("cache_key", cacheKeys)
        .gt("expires_at", new Date().toISOString());

      if (error || !data) {
        keyMeta.forEach((item) => {
          result[item.sectionType] = null;
        });
        return result;
      }

      const cacheByKey = new Map<string, any>();
      data.forEach((row: any) => cacheByKey.set(row.cache_key, row));

      keyMeta.forEach((item) => {
        const row = cacheByKey.get(item.cacheKey);
        let sectionData = row?.section_data || null;
        let hadLegacyFields = false;

        if (item.sectionType === "interactions" && sectionData) {
          const sanitized =
            this.sanitizeLegacyMedicineInteractionSectionData(sectionData);
          sectionData = sanitized.sectionData;
          hadLegacyFields = sanitized.changed;
        }

        result[item.sectionType] = sectionData;

        if (row?.id) {
          const updatePayload: any = {
            hit_count: (row.hit_count || 0) + 1,
            last_hit_at: new Date().toISOString(),
          };

          if (hadLegacyFields) {
            updatePayload.section_data = sectionData;
          }

          this.supabase
            .from("section_cache")
            .update(updatePayload)
            .eq("id", row.id)
            .then(() => {
              if (hadLegacyFields) {
                console.log(
                  `[MedicineSectionCache] 레거시 필드 정리 완료: ${item.sectionType}`,
                );
              }
              console.log(
                `[MedicineSectionCache] ✅ 배치 캐시 히트: ${item.sectionType}`,
              );
            });
        }
      });

      return result;
    } catch (error) {
      console.warn(`[MedicineSectionCache] 배치 조회 실패:`, error.message);
      requests?.forEach((request) => {
        result[request.sectionType] = null;
      });
      return result;
    }
  }

  /**
   * 약물 섹션별 캐시 저장 (90일 만료)
   */
  async saveMedicineSectionCache(
    sectionType: string,
    medicineNames: string[],
    conditions: {
      ageGroup?: string;
      gender?: string;
    },
    sectionData: any,
    dataSources: string[] = [],
    cacheOptions?: {
      analysisType?: "single" | "delta" | "full" | "existing";
      focusMedicineName?: string;
    },
  ): Promise<void> {
    try {
      const cacheKey = this.generateMedicineSectionCacheKey(
        sectionType,
        medicineNames,
        conditions,
        cacheOptions,
      );

      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + 180); // 180일(6개월) 만료

      const { error } = await this.supabase.from("section_cache").upsert(
        [
          {
            cache_key: cacheKey,
            section_type: `medicine_${sectionType}`,
            food_name: medicineNames.join("+").toLowerCase(), // 약물 조합을 food_name에 저장
            diseases: [],
            medicines: medicineNames,
            age_group: conditions.ageGroup || null,
            gender: conditions.gender || null,
            section_data: sectionData,
            data_sources: dataSources,
            expires_at: expiresAt.toISOString(),
          },
        ],
        {
          onConflict: "cache_key",
        },
      );

      if (error) {
        console.warn(
          `[MedicineSectionCache] 저장 실패 (${sectionType}):`,
          error.message,
        );
      } else {
        console.log(
          `[MedicineSectionCache] 저장 완료: ${sectionType} (키: ${cacheKey.substring(
            0,
            8,
          )}...)`,
        );
      }
    } catch (error) {
      console.warn(
        `[MedicineSectionCache] 저장 오류 (${sectionType}):`,
        error.message,
      );
    }
  }

  /**
   * 레거시 약물 분석 캐시 필드(keyInteractions/interactions)를 정리한다.
   * - section_cache( medicine_interactions )
   * - medicine_analysis_cache( analysis_result.analysis )
   */
  async cleanupLegacyMedicineInteractionArtifacts(
    batchSize: number = 500,
  ): Promise<{
    sectionCacheUpdated: number;
    analysisCacheUpdated: number;
  }> {
    const result = { sectionCacheUpdated: 0, analysisCacheUpdated: 0 };

    try {
      const { data: sectionRows, error: sectionError } = await this.supabase
        .from("section_cache")
        .select("id, section_data")
        .eq("section_type", "medicine_interactions")
        .limit(batchSize);

      if (!sectionError && sectionRows?.length) {
        for (const row of sectionRows) {
          const sanitized = this.sanitizeLegacyMedicineInteractionSectionData(
            row.section_data,
          );
          if (!sanitized.changed) continue;

          const { error } = await this.supabase
            .from("section_cache")
            .update({ section_data: sanitized.sectionData })
            .eq("id", row.id);

          if (!error) result.sectionCacheUpdated += 1;
        }
      }

      const { data: analysisRows, error: analysisError } = await this.supabase
        .from("medicine_analysis_cache")
        .select("id, analysis_result")
        .limit(batchSize);

      if (!analysisError && analysisRows?.length) {
        for (const row of analysisRows) {
          const analysisResult = row.analysis_result;
          const analysis = analysisResult?.analysis;

          if (!analysis || typeof analysis !== "object") continue;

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

          if (!changed) continue;

          const nextAnalysisResult = {
            ...analysisResult,
            analysis: sanitizedAnalysis,
          };

          const { error } = await this.supabase
            .from("medicine_analysis_cache")
            .update({ analysis_result: nextAnalysisResult })
            .eq("id", row.id);

          if (!error) result.analysisCacheUpdated += 1;
        }
      }
    } catch (error) {
      console.warn("[CacheCleanup] 레거시 약물 캐시 정리 실패:", error.message);
    }

    if (result.sectionCacheUpdated > 0 || result.analysisCacheUpdated > 0) {
      console.log(
        `[CacheCleanup] 레거시 캐시 정리 완료: section_cache=${result.sectionCacheUpdated}, medicine_analysis_cache=${result.analysisCacheUpdated}`,
      );
    }

    return result;
  }

  /**
   * 음식 규칙 조회 (DB에서)
   */
  async getFoodRule(foodName: string): Promise<any> {
    try {
      // 1. Primary Name으로 검색
      let { data, error } = await this.supabase
        .from("food_rules")
        .select("*")
        .eq("food_name", foodName)
        .maybeSingle();

      // 2. 없으면 Synonyms로 검색 (2차 시도)
      if (!data) {
        const { data: synData } = await this.supabase
          .from("food_rules")
          .select("*")
          .contains("synonyms", [foodName])
          .maybeSingle();

        if (synData) {
          data = synData;
          error = null;
        }
      }

      if (error || !data) {
        return null;
      }

      return {
        baseScore: data.base_score,
        summary: data.summary,
        pros: data.pros,
        cons: data.cons,
        nutrients: data.nutrients,
        diseaseAnalysis: data.disease_analysis,
        imageUrl: data.image_url || null,
        timingGuide: data.timing_guide || null,
        servingSize: data.serving_size || { amount: 100, unit: "g" },
      };
    } catch (error) {
      console.warn(`[FoodRule] ${foodName} 조회 실패:`, error.message);
      return null;
    }
  }

  // ================================================================
  // 음식 대표 이미지 URL 캐시 (food_image_cache)
  // ================================================================

  /**
   * 음식 대표 이미지 URL 캐시 조회
   * @param foodName 음식명 (정규화: trim + toLowerCase)
   * @returns 캐시된 image_url 또는 null (미스/오류 시)
   */
  async getFoodImageCache(foodName: string): Promise<string | null> {
    try {
      const normalizedFood = foodName.trim().toLowerCase();

      const { data, error } = await this.supabase
        .from("food_image_cache")
        .select("image_url")
        .eq("food_name", normalizedFood)
        .maybeSingle();

      if (error || !data) {
        return null;
      }

      return data.image_url || null;
    } catch (error) {
      console.warn(`[FoodImageCache] 조회 오류:`, (error as Error).message);
      return null;
    }
  }

  /**
   * 음식 대표 이미지 URL 캐시 저장 (upsert)
   * @param foodName 음식명 (정규화: trim + toLowerCase)
   * @param imageUrl 대표 이미지 URL
   * @param source 데이터 출처 (wikipedia, youtube 등)
   */
  async upsertFoodImageCache(
    foodName: string,
    imageUrl: string,
    source: string,
  ): Promise<void> {
    try {
      const normalizedFood = foodName.trim().toLowerCase();

      const { error } = await this.supabase.from("food_image_cache").upsert(
        [
          {
            food_name: normalizedFood,
            image_url: imageUrl,
            source: source,
            updated_at: new Date().toISOString(),
          },
        ],
        {
          onConflict: "food_name",
        },
      );

      if (error) {
        console.warn(`[FoodImageCache] 저장 실패:`, error.message);
      }
    } catch (error) {
      console.warn(`[FoodImageCache] 저장 오류:`, (error as Error).message);
    }
  }

  /**
   * 모든 음식 규칙 이름 조회 (캐싱용)
   */
  async getAllFoodRuleNames(): Promise<string[]> {
    try {
      const { data, error } = await this.supabase
        .from("food_rules")
        .select("food_name");

      if (error || !data) {
        return [];
      }

      return data.map((row: any) => row.food_name);
    } catch (error) {
      console.warn("[FoodRule] 전체 목록 조회 실패:", error.message);
      return [];
    }
  }

  /**
   * 🆕 모든 음식 규칙 데이터 조회 (마이그레이션용)
   */
  async getAllFoodRules(): Promise<any[]> {
    try {
      const { data, error } = await this.supabase
        .from("food_rules")
        .select("*")
        .order("food_name");

      if (error || !data) {
        console.error("[FoodRule] 전체 조회 실패:", error?.message);
        return [];
      }

      console.log(`[FoodRule] 전체 ${data.length}개 조회 완료`);
      return data;
    } catch (error) {
      console.warn("[FoodRule] 전체 조회 오류:", error.message);
      return [];
    }
  }

  /**
   * 🆕 food_rules nutrients를 숫자형으로 마이그레이션
   * 기존: { calories: "130kcal/100g", protein: "2.7g", ... }
   * 변경: { calories: 130, protein: 2.7, ..., servingSize: "100g" }
   */
  async migrateFoodRuleNutrients(
    foodName: string,
    numericNutrients: any,
  ): Promise<boolean> {
    try {
      const { error } = await this.supabase
        .from("food_rules")
        .update({ nutrients: numericNutrients })
        .eq("food_name", foodName);

      if (error) {
        console.error(
          `[FoodRule] ${foodName} 마이그레이션 실패:`,
          error.message,
        );
        return false;
      }

      console.log(`[FoodRule] ✅ ${foodName} 마이그레이션 완료`);
      return true;
    } catch (error) {
      console.error(`[FoodRule] ${foodName} 마이그레이션 오류:`, error.message);
      return false;
    }
  }

  // ================================================================
  // Phase 2: 연령대 기반 음식 분석 캐시 (약물 제외)
  // ================================================================

  /**
   * 연령대 그룹화 헬퍼 함수
   */
  private getAgeGroup(age?: number): string {
    if (!age || age < 0) return "미입력";
    if (age < 20) return "10대";
    if (age < 30) return "20대";
    if (age < 40) return "30대";
    if (age < 50) return "40대";
    if (age < 60) return "50대";
    if (age < 70) return "60대";
    return "70대+";
  }

  /**
   * 연령대 기반 음식 분석 캐시 조회 (약물 정보 제외)
   * @param foodName 음식명
   * @param ageGroup 연령대 ('20대', '30대', ...)
   * @param gender 성별 ('male', 'female')
   * @returns 캐시된 분석 결과 또는 null
   */
  async getCachedFoodAnalysis(
    foodName: string,
    ageGroup: string,
    gender: string,
  ): Promise<any | null> {
    try {
      // 최근 180일(6개월) 이내의 캐시만 조회
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 180);

      const { data, error } = await this.supabase
        .from("food_analysis")
        .select("*")
        .eq("food_name", foodName)
        .eq("age_group", ageGroup)
        .eq("gender", gender)
        .gte("created_at", thirtyDaysAgo.toISOString())
        .order("created_at", { ascending: false })
        .limit(1)
        .single();

      if (error || !data) {
        console.log(`[음식 캐시] 미스: ${foodName} (${ageGroup}, ${gender})`);
        return null;
      }

      console.log(
        `[음식 캐시] 적중: ${foodName} (${ageGroup}, ${gender}) - 토큰 절약`,
      );
      return {
        score: data.score,
        analysis: data.analysis,
        detailedAnalysis: data.detailed_analysis_json,
        dataSources: data.data_sources || [],
        isFromFoodRules: data.is_from_food_rules || false,
        cachedAt: data.created_at,
      };
    } catch (error) {
      console.warn("[음식 캐시] 조회 실패:", error.message);
      return null;
    }
  }

  /**
   * 연령대 기반 음식 분석 캐시 저장 (약물 정보 제외)
   * @param data 저장할 분석 데이터
   */
  async saveFoodAnalysisCache(data: {
    foodName: string;
    age?: number;
    gender?: string;
    score: number;
    analysis: string;
    detailedAnalysis: any;
    dataSources: string[];
    isFromFoodRules?: boolean;
    userId?: string;
  }): Promise<void> {
    try {
      const ageGroup = this.getAgeGroup(data.age);

      await this.supabase.from("food_analysis").insert({
        user_id: data.userId,
        food_name: data.foodName,
        age_group: ageGroup,
        gender: data.gender || null,
        score: data.score,
        analysis: data.analysis,
        detailed_analysis_json: data.detailedAnalysis,
        data_sources: data.dataSources,
        is_from_food_rules: data.isFromFoodRules || false,
        created_at: new Date().toISOString(),
      });

      console.log(
        `[음식 캐시] 저장 완료: ${data.foodName} (${ageGroup}, ${data.gender})`,
      );
    } catch (error) {
      console.error("[음식 캐시] 저장 실패:", error.message);
      // 캐시 저장 실패는 무시 (핵심 기능 아님)
    }
  }

  // ================================================================
  // 의약품 검색 결과 캐싱 (API 호출 절약)
  // ================================================================

  /**
   * 의약품 검색 캐시 조회
   * @param searchKeyword 검색 키워드
   * @returns 캐시된 검색 결과 또는 null
   */
  async getMedicineCached(searchKeyword: string): Promise<any[] | null> {
    try {
      const normalizedKeyword = searchKeyword.trim().toLowerCase();

      // ⚡ TIER1 M-5: .single() → .maybeSingle()
      // 같은 search_keyword 다행 존재 시 .single()은 PostgREST 에러 → 캐시미스 → 재fetch
      // .order+limit(1)로 단일 행만 가져오고, 0행이면 null 반환(기존 미스 동작과 동일)
      const { data, error } = await this.supabase
        .from("medicine_cache")
        .select("*")
        .eq("search_keyword", normalizedKeyword)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error || !data) {
        return null;
      }

      // 캐시 만료 확인 (6개월)
      const expiresAt = new Date(data.expires_at);
      if (expiresAt < new Date()) {
        console.log(`[MedicineCache] 캐시 만료됨: ${searchKeyword}`);
        return null;
      }

      // 히트 카운트 증가
      await this.supabase
        .from("medicine_cache")
        .update({
          hit_count: (data.hit_count || 0) + 1,
          last_hit_at: new Date().toISOString(),
        })
        .eq("id", data.id);

      console.log(
        `[MedicineCache] ✅ 캐시 히트: ${searchKeyword} (${
          data.result_count
        }건, 히트: ${data.hit_count + 1}회)`,
      );

      return data.results;
    } catch (error) {
      console.warn(`[MedicineCache] 조회 오류:`, error.message);
      return null;
    }
  }

  /**
   * 의약품 검색 결과 캐시 저장
   * @param searchKeyword 검색 키워드
   * @param results 검색 결과 배열
   * @param source 데이터 출처 (e약은요, 의약품허가, 건강기능식품, AI)
   */
  async saveMedicineCache(
    searchKeyword: string,
    results: any[],
    source: string,
  ): Promise<void> {
    try {
      const normalizedKeyword = searchKeyword.trim().toLowerCase();
      const expiresAt = new Date();
      expiresAt.setMonth(expiresAt.getMonth() + 6); // 6개월 후 만료

      const { error } = await this.supabase.from("medicine_cache").upsert(
        [
          {
            search_keyword: normalizedKeyword,
            results: results,
            result_count: results.length,
            source: source,
            hit_count: 0,
            expires_at: expiresAt.toISOString(),
            created_at: new Date().toISOString(),
          },
        ],
        {
          onConflict: "search_keyword",
        },
      );

      if (error) {
        console.warn(`[MedicineCache] 저장 실패:`, error.message);
      } else {
        console.log(
          `[MedicineCache] 저장 완료: ${searchKeyword} (${results.length}건, 출처: ${source})`,
        );
      }
    } catch (error) {
      console.warn(`[MedicineCache] 저장 오류:`, error.message);
    }
  }

  /**
   * 무효한 의약품 캐시 삭제
   * @param searchKeyword 검색 키워드
   */
  async deleteMedicineCache(searchKeyword: string): Promise<void> {
    try {
      const normalizedKeyword = searchKeyword.trim().toLowerCase();

      const { error } = await this.supabase
        .from("medicine_cache")
        .delete()
        .eq("search_keyword", normalizedKeyword);

      if (error) {
        console.warn(`[MedicineCache] 삭제 실패:`, error.message);
      } else {
        console.log(`[MedicineCache] 무효 캐시 삭제: ${searchKeyword}`);
      }
    } catch (error) {
      console.warn(`[MedicineCache] 삭제 오류:`, error.message);
    }
  }

  /**
   * 의약품 캐시 통계 조회
   */
  async getMedicineCacheStatistics(): Promise<any> {
    try {
      const { data, error } = await this.supabase
        .from("medicine_cache")
        .select("search_keyword, result_count, hit_count, source, created_at");

      if (error || !data) {
        return null;
      }

      const totalEntries = data.length;
      const totalHits = data.reduce(
        (sum, item) => sum + (item.hit_count || 0),
        0,
      );
      const bySource = data.reduce(
        (acc, item) => {
          acc[item.source] = (acc[item.source] || 0) + 1;
          return acc;
        },
        {} as Record<string, number>,
      );

      return {
        totalEntries,
        totalHits,
        apiCallsSaved: totalHits, // 캐시 히트 = API 호출 절약
        bySource,
      };
    } catch (error) {
      console.warn(`[MedicineCache] 통계 조회 오류:`, error.message);
      return null;
    }
  }

  /**
   * 약품 단위 캐시 조회 (itemSeq + entpName 조합)
   * 모든 사용자가 공유하는 공용 캐시
   * @param itemSeq 약품 시리즈 코드
   * @param entpName 제조사명
   * @returns 캐시된 약품 정보 또는 null
   */
  async getMedicineDetailCache(
    itemSeq: string,
    entpName: string,
  ): Promise<any> {
    try {
      if (!this.medicineDetailCacheAvailable) {
        return null;
      }

      const cacheKey = `${itemSeq}|${entpName}`.toLowerCase().trim();

      const { data, error } = await this.supabase
        .from("medicine_detail_cache")
        .select("*")
        .eq("cache_key", cacheKey)
        .single();

      if (error) {
        if (this.handleMedicineDetailCacheMissing(error, "get")) {
          return null;
        }
        return null;
      }

      if (!data) {
        return null;
      }

      // 캐시 만료 확인 (6개월)
      const expiresAt = new Date(data.expires_at);
      if (expiresAt < new Date()) {
        console.log(
          `[MedicineDetailCache] 캐시 만료됨: ${itemSeq} / ${entpName}`,
        );
        return null;
      }

      // 히트 카운트 증가 및 마지막 조회 시간 업데이트
      try {
        await this.supabase
          .from("medicine_detail_cache")
          .update({
            hit_count: (data.hit_count || 0) + 1,
            last_hit_at: new Date().toISOString(),
          })
          .eq("id", data.id);
      } catch (err) {
        console.warn(
          "[MedicineDetailCache] 히트 카운트 업데이트 실패:",
          err.message,
        );
      }

      console.log(
        `[MedicineDetailCache] ✅ 캐시 히트: ${itemSeq} (${
          data.hit_count + 1
        }회)`,
      );

      return data.medicine_data;
    } catch (error) {
      console.warn(`[MedicineDetailCache] 조회 오류:`, error.message);
      return null;
    }
  }

  /**
   * 약품 단위 캐시 저장
   * 공용 캐시: 모든 사용자가 동일 약품(itemSeq+entpName)을 조회 시 활용
   * @param itemSeq 약품 시리즈 코드
   * @param entpName 제조사명
   * @param medicineData 완전한 약품 정보 (efcyQesitm, useMethodQesitm, seQesitm, etc.)
   * @param source 데이터 출처 (e약은요, 건강기능식품, AI)
   */
  async saveMedicineDetailCache(
    itemSeq: string,
    entpName: string,
    medicineData: any,
    source: string = "e약은요",
  ): Promise<void> {
    try {
      if (!this.medicineDetailCacheAvailable) {
        return;
      }

      const cacheKey = `${itemSeq}|${entpName}`.toLowerCase().trim();
      const expiresAt = new Date();
      expiresAt.setMonth(expiresAt.getMonth() + 6); // 6개월 후 만료

      const { error } = await this.supabase
        .from("medicine_detail_cache")
        .upsert(
          [
            {
              cache_key: cacheKey,
              item_seq: itemSeq,
              entp_name: entpName,
              medicine_data: medicineData,
              source: source,
              hit_count: 0,
              expires_at: expiresAt.toISOString(),
              created_at: new Date().toISOString(),
            },
          ],
          {
            onConflict: "cache_key",
          },
        );

      if (error) {
        if (this.handleMedicineDetailCacheMissing(error, "save")) {
          return;
        }
        console.warn(`[MedicineDetailCache] 저장 실패:`, error.message);
      } else {
        console.log(
          `[MedicineDetailCache] 저장 완료: ${itemSeq} / ${entpName} (출처: ${source})`,
        );
      }
    } catch (error) {
      if (this.handleMedicineDetailCacheMissing(error, "save")) {
        return;
      }
      console.warn(`[MedicineDetailCache] 저장 오류:`, error.message);
    }
  }

  /**
   * 만료된 약품 캐시 자동 정리 (배치 작업용)
   */
  async cleanupExpiredMedicineCache(): Promise<number> {
    try {
      if (!this.medicineDetailCacheAvailable) {
        return 0;
      }

      const { data, error } = await this.supabase
        .from("medicine_detail_cache")
        .delete()
        .lt("expires_at", new Date().toISOString())
        .select("id");

      if (error) {
        if (this.handleMedicineDetailCacheMissing(error, "cleanup")) {
          return 0;
        }
        console.warn(`[MedicineDetailCache] 정리 실패:`, error.message);
        return 0;
      }

      console.log(
        `[MedicineDetailCache] 만료 캐시 ${data?.length || 0}건 삭제됨`,
      );
      return data?.length || 0;
    } catch (error) {
      console.warn(`[MedicineDetailCache] 정리 오류:`, error.message);
      return 0;
    }
  }

  /**
   * 약품 캐시 통계
   */
  async getMedicineDetailCacheStatistics(): Promise<any> {
    try {
      if (!this.medicineDetailCacheAvailable) {
        return null;
      }

      const { data, error } = await this.supabase
        .from("medicine_detail_cache")
        .select("item_seq, entp_name, hit_count, source, created_at");

      if (error || !data) {
        if (error && this.handleMedicineDetailCacheMissing(error, "stats")) {
          return null;
        }
        return null;
      }

      const totalEntries = data.length;
      const totalHits = data.reduce(
        (sum, item) => sum + (item.hit_count || 0),
        0,
      );
      const bySource = data.reduce(
        (acc, item) => {
          acc[item.source] = (acc[item.source] || 0) + 1;
          return acc;
        },
        {} as Record<string, number>,
      );

      return {
        totalEntries,
        totalHits,
        apiCallsSaved: totalHits,
        bySource,
      };
    } catch (error) {
      console.warn(`[MedicineDetailCache] 통계 조회 오류:`, error.message);
      return null;
    }
  }

  /**
   * 질병별 강화 정보 조회 (없으면 자동 생성)
   * - DB에 있는 질병: 즉시 조회
   * - DB에 없는 질병: AI로 생성 후 DB에 저장
   * @param diseaseNames 질병명 배열
   * @param geminiClient Gemini 클라이언트 (자동 생성용)
   * @returns 질병별 강화 정보
   */
  async getDiseaseEnhancedInfo(
    diseaseNames: string[],
    geminiClient?: any,
  ): Promise<any[]> {
    try {
      if (!diseaseNames || diseaseNames.length === 0) {
        return [];
      }

      console.log(`[질병 강화 정보] 조회 시작: ${diseaseNames.join(", ")}`);

      // 1. DB에서 조회
      const { data, error } = await this.supabase
        .from("disease_enhanced_info")
        .select("*")
        .in("disease_name", diseaseNames);

      if (error) {
        console.error(`[질병 강화 정보] 조회 오류:`, error);
        return [];
      }

      const foundDiseases = data || [];
      const foundNames = foundDiseases.map((d) => d.disease_name);
      const missingNames = diseaseNames.filter(
        (name) => !foundNames.includes(name),
      );

      console.log(
        `[질병 강화 정보] DB 조회: ${foundDiseases.length}개 / 미등록: ${missingNames.length}개`,
      );

      // 2. DB에 없는 질병이 있고 geminiClient가 제공된 경우 자동 생성
      if (missingNames.length > 0 && geminiClient) {
        console.log(
          `[질병 강화 정보] AI 생성 시작: ${missingNames.join(", ")}`,
        );

        const newDiseases = [];
        for (const diseaseName of missingNames) {
          try {
            // AI로 강화 정보 생성
            const enhancedInfo =
              await geminiClient.generateDiseaseEnhancedInfo(diseaseName);

            // DB에 저장
            const { data: savedData, error: saveError } = await this.supabase
              .from("disease_enhanced_info")
              .upsert(
                {
                  disease_name: diseaseName,
                  category: enhancedInfo.category,
                  severity: enhancedInfo.severity,
                  chronic_type: enhancedInfo.chronicType,
                  tags: enhancedInfo.tags,
                  recommended_foods: enhancedInfo.recommendedFoods,
                  avoid_foods: enhancedInfo.avoidFoods,
                  caution_foods: enhancedInfo.cautionFoods,
                  dietary_reason: enhancedInfo.dietaryReason,
                  key_nutrients: enhancedInfo.keyNutrients,
                  complication_risks: enhancedInfo.complicationRisks,
                  general_precautions: enhancedInfo.generalPrecautions,
                  updated_at: new Date().toISOString(),
                },
                {
                  onConflict: "disease_name",
                },
              )
              .select();

            if (saveError) {
              console.error(
                `[질병 강화 정보] ${diseaseName} 저장 실패:`,
                saveError.message,
              );
            } else if (savedData && savedData.length > 0) {
              console.log(`[질병 강화 정보] ${diseaseName} 생성 및 저장 완료`);
              newDiseases.push(savedData[0]);
            }
          } catch (genError) {
            console.error(
              `[질병 강화 정보] ${diseaseName} 생성 실패:`,
              genError.message,
            );
          }
        }

        // 3. 기존 데이터 + 새로 생성된 데이터 반환
        const allDiseases = [...foundDiseases, ...newDiseases];
        console.log(
          `[질병 강화 정보] 총 ${allDiseases.length}개 반환 (DB: ${foundDiseases.length}, 신규: ${newDiseases.length})`,
        );
        return allDiseases;
      }

      // geminiClient가 없거나 모든 질병이 DB에 있는 경우
      if (missingNames.length > 0) {
        console.warn(
          `[질병 강화 정보] 미등록 질병 ${
            missingNames.length
          }개 (AI 생성 불가): ${missingNames.join(", ")}`,
        );
      }

      console.log(`[질병 강화 정보] ${foundDiseases.length}개 조회 완료`);
      return foundDiseases;
    } catch (error) {
      console.error(`[질병 강화 정보] 예외 발생:`, error.message);
      return [];
    }
  }

  // ================================================================
  // 🆕 캐시 무효화 (약물 변경 시)
  // ================================================================

  /**
   * 사용자의 약물 변경 시 개인 약물 캐시만 무효화
   * - medicine_analysis_cache: 사용자 전용 약물 분석 히스토리 삭제
   * - analysis_cache나 section_cache는 약물 조합 기반(글로벌 공유)이므로, 약물 변경 시 자연스레 새 조합의 키를 생성하므로 굳이 지울 필요가 없음 (다른 사용자가 쓸 수 있음)
   */
  async invalidateMedicineRelatedCache(userId: string): Promise<{
    medicineAnalysis: number;
    sectionCache: number;
    analysisCache: number;
  }> {
    const result = { medicineAnalysis: 0, sectionCache: 0, analysisCache: 0 };

    try {
      // 1. medicine_analysis_cache에서 해당 사용자 캐시 삭제 (개인화된 분석 결과)
      try {
        const { data: deletedMedCache, error: err1 } = await this.supabase
          .from("medicine_analysis_cache")
          .delete()
          .eq("user_id", userId)
          .select("id");

        if (!err1 && deletedMedCache) {
          result.medicineAnalysis = deletedMedCache.length;
        }
      } catch (e) {
        console.warn(
          "[CacheInvalidation] medicine_analysis_cache 삭제 실패:",
          e.message,
        );
      }

      // 2. 다른 글로벌 캐시는 삭제하지 않도록 변경 (과도한 무효화 방어)
      console.log(
        `[CacheInvalidation] 사용자 ${userId} 캐시 정리 완료 (안전 모드):`,
        `medicine_analysis=${result.medicineAnalysis}건 삭제됨.`,
      );

      return result;
    } catch (error) {
      console.error("[CacheInvalidation] 전체 무효화 실패:", error.message);
      return result;
    }
  }

  /**
   * 특정 약물 조합의 섹션 캐시 무효화
   * 약물 목록이 변경되었을 때, 기존 약물 조합의 캐시를 삭제
   */
  async invalidateMedicineSectionCaches(
    medicineNames: string[],
  ): Promise<number> {
    try {
      if (!medicineNames || medicineNames.length === 0) return 0;

      // section_cache에서 medicine_ 접두어 섹션 중 해당 약물 포함 건 삭제
      const { data: deleted, error } = await this.supabase
        .from("section_cache")
        .delete()
        .like("section_type", "medicine_%")
        .select("id");

      if (error) {
        console.warn(
          "[CacheInvalidation] section_cache 삭제 실패:",
          error.message,
        );
        return 0;
      }

      const count = deleted?.length || 0;
      console.log(
        `[CacheInvalidation] 약물 섹션 캐시 ${count}건 무효화 (약물: ${medicineNames.join(", ")})`,
      );
      return count;
    } catch (error) {
      console.warn("[CacheInvalidation] 섹션 캐시 무효화 실패:", error.message);
      return 0;
    }
  }

  /**
   * 사용자의 음식 분석 캐시 중 약물이 포함된 건 무효화
   * 약물 변경 시 음식 분석 결과도 달라질 수 있으므로 삭제
   */
  async invalidateUserFoodCaches(userId: string): Promise<number> {
    try {
      // food_analysis 테이블에서 해당 사용자의 전체 캐시 삭제는 과도하므로
      // analysis_cache에서 약물 포함된 항목만 삭제
      const { data: deleted, error } = await this.supabase
        .from("section_cache")
        .delete()
        .in("section_type", ["drug_interactions", "timing_guide", "summary"])
        .select("id");

      if (error) {
        console.warn(
          "[CacheInvalidation] 음식 관련 캐시 삭제 실패:",
          error.message,
        );
        return 0;
      }

      const count = deleted?.length || 0;
      console.log(
        `[CacheInvalidation] 사용자 ${userId}의 약물 관련 음식 캐시 ${count}건 무효화`,
      );
      return count;
    } catch (error) {
      console.warn("[CacheInvalidation] 음식 캐시 무효화 실패:", error.message);
      return 0;
    }
  }

  // ================================================================
  // 사용자 약물 인메모리 캐시 (잦은 조회 최적화)
  // ================================================================
  private userMedicinesCache = new Map<
    string,
    { data: any[]; expires: number }
  >();

  /**
   * 사용자의 복용 중인 약물을 조회합니다. (1분 인메모리 캐싱 적용)
   */
  async getUserMedicines(userId: string): Promise<any[]> {
    if (!userId || userId === "00000000-0000-0000-0000-000000000000") return [];

    const now = Date.now();

    // 지연된 GC (1% 확률로 실행하여 만료된 캐시 청소 - 메모리 릭 방지)
    if (Math.random() < 0.01) {
      for (const [key, value] of this.userMedicinesCache.entries()) {
        if (value.expires <= now) {
          this.userMedicinesCache.delete(key);
        }
      }
    }
    const cached = this.userMedicinesCache.get(userId);
    if (cached && cached.expires > now) {
      return cached.data;
    }

    const { data: medicines } = await this.supabase
      .from("medicine_records")
      .select(
        "id, name, drug_class, dosage, frequency, is_active, qr_code_data, ingredients",
      )
      .eq("user_id", userId)
      .eq("is_active", true);

    if (medicines) {
      // 1분(60000ms) 동안 캐시 유지
      this.userMedicinesCache.set(userId, {
        data: medicines,
        expires: now + 60000,
      });
    }

    return medicines || [];
  }

  // ================================================================
  // 캐시 통계 기록
  // ================================================================

  /**
   * 캐시 이벤트를 cache_statistics 테이블에 비동기로 기록한다.
   * 실패해도 메인 로직에 영향을 주지 않도록 fire-and-forget 방식.
   */
  recordCacheEvent(params: {
    cacheType: "analysis" | "section" | "medicine" | "food_rules" | "keyword";
    action: "hit" | "miss" | "save" | "invalidate";
    cacheKeyHash?: string;
    userId?: string;
    foodName?: string;
    sectionType?: string;
    medicineCount?: number;
    responseTimeMs?: number;
    aiTokensSaved?: number;
  }): void {
    // fire-and-forget — 실패해도 main flow 무영향
    this.supabase
      .from("cache_statistics")
      .insert({
        cache_type: params.cacheType,
        action: params.action,
        cache_key_hash: params.cacheKeyHash ?? null,
        user_id: params.userId ?? null,
        food_name: params.foodName ?? null,
        section_type: params.sectionType ?? null,
        medicine_count: params.medicineCount ?? 0,
        response_time_ms: params.responseTimeMs ?? null,
        ai_tokens_saved: params.aiTokensSaved ?? 0,
      })
      .then(({ error }) => {
        if (error) {
          console.warn("[CacheStats] 기록 실패:", error.message);
        }
      });
  }

  /**
   * 캐시 통계 집계 조회 (관리자 대시보드용)
   */
  async getCacheEventStats(days: number = 7): Promise<{
    totalHits: number;
    totalMisses: number;
    hitRate: string;
    totalTokensSaved: number;
    byType: Record<string, { hits: number; misses: number }>;
  }> {
    const since = new Date(
      Date.now() - days * 24 * 60 * 60 * 1000,
    ).toISOString();
    const { data, error } = await this.supabase
      .from("cache_statistics")
      .select("cache_type, action, ai_tokens_saved")
      .in("action", ["hit", "miss"])
      .gte("created_at", since);

    if (error || !data) {
      return {
        totalHits: 0,
        totalMisses: 0,
        hitRate: "0%",
        totalTokensSaved: 0,
        byType: {},
      };
    }

    const byType: Record<string, { hits: number; misses: number }> = {};
    let totalHits = 0;
    let totalMisses = 0;
    let totalTokensSaved = 0;

    for (const row of data) {
      if (!byType[row.cache_type])
        byType[row.cache_type] = { hits: 0, misses: 0 };
      if (row.action === "hit") {
        byType[row.cache_type].hits++;
        totalHits++;
        totalTokensSaved += row.ai_tokens_saved || 0;
      } else {
        byType[row.cache_type].misses++;
        totalMisses++;
      }
    }

    const total = totalHits + totalMisses;
    return {
      totalHits,
      totalMisses,
      hitRate: total > 0 ? `${((totalHits / total) * 100).toFixed(1)}%` : "0%",
      totalTokensSaved,
      byType,
    };
  }

  // ================================================================
  // 🆕 음식×약물 상호작용 글로벌 캐시 (food_medicine_interaction_cache)
  // ================================================================

  /**
   * 연령대 그룹 헬퍼 (의존성 중복 방지용 public 래퍼)
   */
  getAgeGroupLabel(age?: number): string {
    if (!age || age < 0) return "adult";
    if (age < 18) return "child";
    if (age >= 65) return "senior";
    return "adult";
  }

  /**
   * 음식×약물 상호작용 캐시 배치 조회
   * @returns Map<medicineName, CachedInteraction>
   */
  async getFoodMedicineInteractions(
    foodName: string,
    medicineNames: string[],
    ageGroup: string = "adult",
    gender: string = "all",
  ): Promise<
    Map<
      string,
      {
        risk_level: string;
        description: string;
        recommendation: string;
        hit_count: number;
      }
    >
  > {
    const result = new Map<string, any>();
    if (!medicineNames.length) return result;

    try {
      const normalizedFood = foodName.trim().toLowerCase();
      const { data, error } = await this.supabase
        .from("food_medicine_interaction_cache")
        .select(
          "medicine_name, risk_level, description, recommendation, hit_count, id",
        )
        .eq("food_name", normalizedFood)
        .in("medicine_name", medicineNames)
        .eq("age_group", ageGroup)
        .eq("gender", gender);

      if (error || !data) return result;

      for (const row of data) {
        result.set(row.medicine_name, {
          risk_level: row.risk_level,
          description: row.description,
          recommendation: row.recommendation,
          hit_count: row.hit_count,
        });

        // 히트 카운트 비동기 증가
        this.supabase
          .from("food_medicine_interaction_cache")
          .update({ hit_count: row.hit_count + 1 })
          .eq("id", row.id)
          .then(() =>
            console.log(
              `[FMIC] 히트: ${normalizedFood} × ${row.medicine_name}`,
            ),
          );
      }
    } catch (e) {
      console.warn("[FMIC] 캐시 배치 조회 실패:", (e as Error).message);
    }

    return result;
  }

  /**
   * 음식×약물 상호작용 캐시 저장 (upsert)
   */
  async saveFoodMedicineInteraction(data: {
    foodName: string;
    medicineName: string;
    ageGroup?: string;
    gender?: string;
    riskLevel: string;
    description: string;
    recommendation: string;
  }): Promise<void> {
    try {
      const { error } = await this.supabase
        .from("food_medicine_interaction_cache")
        .upsert(
          [
            {
              food_name: data.foodName.trim().toLowerCase(),
              medicine_name: data.medicineName,
              age_group: data.ageGroup || "adult",
              gender: data.gender || "all",
              risk_level: data.riskLevel,
              description: data.description,
              recommendation: data.recommendation,
            },
          ],
          { onConflict: "food_name,medicine_name,age_group,gender" },
        );

      if (error) {
        console.warn("[FMIC] 저장 실패:", error.message);
      } else {
        console.log(
          `[FMIC] 저장 완료: ${data.foodName} × ${data.medicineName}`,
        );
      }
    } catch (e) {
      console.warn("[FMIC] 저장 오류:", (e as Error).message);
    }
  }

  /**
   * 약 분석 이력 저장
   */
  async saveMedicineAnalysis(data: {
    userId?: string;
    medicineNames: string[];
    verifiedMedicines?: any[];
    existingMedicineNames?: string[];
    newMedicineNames?: string[];
    quickCheck?: { status: string; message: string };
    detailedAnalysis?: any;
    overallScore?: number;
    overallSafety?: string;
    inputImageUrl?: string;
  }) {
    try {
      const dbData: any = {
        medicine_names: data.medicineNames || [],
      };

      if (data.userId !== undefined) dbData.user_id = data.userId;
      if (data.verifiedMedicines !== undefined)
        dbData.verified_medicines = data.verifiedMedicines;
      if (data.existingMedicineNames !== undefined)
        dbData.existing_medicine_names = data.existingMedicineNames;
      if (data.newMedicineNames !== undefined)
        dbData.new_medicine_names = data.newMedicineNames;
      if (data.quickCheck != null) {
        dbData.quick_check = data.quickCheck;
        dbData.quick_check_status = data.quickCheck.status;
      }
      if (data.detailedAnalysis !== undefined)
        dbData.detailed_analysis = data.detailedAnalysis;
      if (data.overallScore !== undefined)
        dbData.overall_score = data.overallScore;
      if (data.overallSafety !== undefined)
        dbData.overall_safety = data.overallSafety;
      if (data.inputImageUrl !== undefined)
        dbData.input_image_url = data.inputImageUrl;

      dbData.analysis_timestamp = new Date().toISOString();

      const { data: result, error } = await this.supabase
        .from("medicine_analysis_history")
        .insert([dbData])
        .select();

      if (error) {
        // FK violation: user_id exists in public.users but not in auth.users
        // (device-based users without Supabase Auth account) — skip save gracefully
        if (error.code === "23503") {
          console.warn(
            `[MedicineAnalysis] user_id가 auth.users에 없어 이력 저장 건너뜀 (userId: ${data.userId})`,
          );
          return null;
        }
        console.error("[MedicineAnalysis] 저장 실패:", error);
        throw new HttpException(
          `약 분석 이력 저장 실패: ${error.message}`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      return result?.[0] || null;
    } catch (e) {
      console.error("[MedicineAnalysis] 오류:", (e as Error).message);
      throw e;
    }
  }

  /**
   * 약 분석 이력 조회
   */
  async getMedicineAnalysisHistory(
    userId: string,
    limit: number = 10,
    offset: number = 0,
  ) {
    try {
      const safeLimit = Number.isFinite(limit) && limit > 0 ? limit : 10;
      const safeOffset = Number.isFinite(offset) && offset > 0 ? offset : 0;

      const { data, error } = await this.supabase
        .from("medicine_analysis_history")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .range(safeOffset, safeOffset + safeLimit - 1);

      if (error) {
        console.error("[MedicineAnalysisHistory] 조회 실패:", error);
        return [];
      }

      // DB 컬럼(snake_case)을 프론트엔드 기대 형식(camelCase)으로 변환
      return (data || []).map((record: any) => ({
        id: record.id,
        medicines: record.medicine_names || [],
        verifiedMedicines: record.verified_medicines || [],
        existingMedicineNames: record.existing_medicine_names || [],
        newMedicineNames: record.new_medicine_names || [],
        quickCheck: record.quick_check || null,
        quickCheckStatus: record.quick_check_status || null,
        // analysis 요약: quickCheck 메시지를 표시 텍스트로 활용
        analysis: record.quick_check?.message || "",
        detailedAnalysis: record.detailed_analysis || null,
        overallScore: record.overall_score || null,
        overallSafety: record.overall_safety || null,
        inputImage: record.input_image_url || null,
        currentMedicines: [],
        createdAt: record.created_at,
      }));
    } catch (e) {
      console.error("[MedicineAnalysisHistory] 오류:", (e as Error).message);
      return [];
    }
  }
}
