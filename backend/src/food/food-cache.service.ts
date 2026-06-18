import { Injectable } from "@nestjs/common";
import { SupabaseService } from "../supabase/supabase.service";
import { UsersService } from "../users/users.service";

/**
 * 음식 캐시/히스토리 관련 서비스
 * - getFoodAnalysis: 음식 분석 결과 단건 조회
 * - getMyFoodHistory: 유저 음식 분석 이력 조회
 * - populateFoodCache: food_cache 테이블에 음식 기본 정보 채우기 (Admin/Result01용)
 */
@Injectable()
export class FoodCacheService {
  private geminiClient: any = null;

  constructor(
    private readonly supabaseService: SupabaseService,
    private readonly usersService: UsersService,
  ) {}

  private async getGeminiClient() {
    if (!this.geminiClient) {
      const { GeminiClient } = await import("../ai/utils/gemini.client");
      const geminiApiKey = process.env.GEMINI_API_KEY;
      if (!geminiApiKey) {
        throw new Error("GEMINI_API_KEY가 설정되지 않았습니다.");
      }
      this.geminiClient = new GeminiClient(geminiApiKey);
    }
    return this.geminiClient;
  }

  async getFoodAnalysis(id: string) {
    const data = await this.supabaseService.getFoodAnalysis(id);

    if (
      data &&
      data.detailed_analysis &&
      typeof data.detailed_analysis === "string"
    ) {
      try {
        data.detailed_analysis = JSON.parse(data.detailed_analysis);
      } catch (e) {
        console.warn("detailedAnalysis 파싱 실패:", e.message);
      }
    }

    return {
      success: true,
      data: {
        id: data.id,
        foodName: data.food_name,
        imageUrl: data.image_url,
        score: data.score,
        analysis: data.analysis,
        detailedAnalysis: data.detailed_analysis,
        createdAt: data.created_at,
        analysisMode: data.analysis_mode || "full",
      },
    };
  }

  /**
   * 유저별 최근 음식 분석 이력 조회
   */
  async getMyFoodHistory(
    deviceId: string,
    limit: number = 10,
    offset: number = 0,
  ) {
    try {
      const userId = await this.usersService.getUserIdByDeviceId(deviceId);
      if (!userId) {
        return { success: true, data: [] };
      }

      const safeLimit = Number.isFinite(limit) && limit > 0 ? limit : 10;
      const safeOffset = Number.isFinite(offset) && offset > 0 ? offset : 0;

      const supabase = this.supabaseService.getClient();
      const { data, error } = await supabase
        .from("food_analysis")
        .select(
          "id, food_name, score, analysis, image_url, detailed_analysis, created_at, analysis_mode",
        )
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .range(safeOffset, safeOffset + safeLimit - 1);

      if (error) {
        console.error("[FoodHistory] 조회 실패:", error.message);
        return { success: true, data: [] };
      }

      return { success: true, data: data || [] };
    } catch (e) {
      console.error("[FoodHistory] 오류:", e.message);
      return { success: true, data: [] };
    }
  }

  /**
   * Result01 / Admin용 food_cache 데이터 채우기
   */
  async populateFoodCache(foodName: string) {
    try {
      const supabase = this.supabaseService.getClient();
      const { data: existing } = await supabase
        .from("food_cache")
        .select("id")
        .eq("food_name", foodName)
        .maybeSingle();

      if (existing) return;

      console.log(`[FoodCache] '${foodName}' 캐시 데이터 생성 중 (for Admin)...`);
      const geminiClient = await this.getGeminiClient();
      const generalInfo = await geminiClient.generateGeneralFoodInfo(foodName);

      const { error } = await supabase.from("food_cache").insert({
        food_name: foodName,
        nutrition_json: null,
        general_analysis_json: JSON.stringify({
          general_benefit: generalInfo.general_benefit,
          general_harm: generalInfo.general_harm,
          nutrition_summary: generalInfo.nutrition_summary,
        }),
        cooking_tips_json: JSON.stringify(generalInfo.cooking_tips),
        updated_at: new Date().toISOString(),
      });

      if (error) {
        if (error.code === "23505") {
          // unique violation -> harmless race condition
        } else {
          console.warn(`[FoodCache] Insert failed: ${error.message}`);
        }
      } else {
        console.log(`[FoodCache] '${foodName}' 캐시 생성 완료`);
      }
    } catch (e) {
      console.warn(`[FoodCache] Unexpected error: ${e.message}`);
    }
  }
}
