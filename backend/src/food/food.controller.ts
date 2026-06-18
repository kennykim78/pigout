import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Headers,
  Query,
  UseInterceptors,
  UploadedFile,
  Res,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { Response } from "express";
import { FoodService } from "./food.service";
import { FoodCacheService } from "./food-cache.service";
import { FoodQuickAnalysisService } from "./food-quick-analysis.service";
import { SupabaseService } from "../supabase/supabase.service";

@Controller("food")
export class FoodController {
  constructor(
    private readonly foodService: FoodService,
    private readonly foodCacheService: FoodCacheService,
    private readonly foodQuickAnalysisService: FoodQuickAnalysisService,
    private readonly supabaseService: SupabaseService,
  ) {}

  // 전체 분석 (공공데이터 포함) - 자세히 보기용
  @Post("analyze")
  @UseInterceptors(FileInterceptor("image"))
  async analyzeFood(
    @Body("foodName") foodName: string,
    @Body("diseases") diseases: string,
    @Headers("x-device-id") deviceId: string,
    @UploadedFile() image?: Express.Multer.File,
  ) {
    // diseases가 JSON 문자열로 전달되므로 파싱
    const diseasesArray = diseases ? JSON.parse(diseases) : [];
    return this.foodService.analyzeFood(foodName, image, diseasesArray);
  }

  // 전체 텍스트 분석 (공공데이터 포함) - 자세히 보기용
  @Post("text-analyze")
  async analyzeFoodByText(
    @Body("foodName") foodName: string,
    @Body("diseases") diseases?: string[],
    @Body("age") age?: number,
    @Body("gender") gender?: string,
    @Headers("x-device-id") deviceId?: string,
  ) {
    const userProfile = age && gender ? { age, gender } : undefined;
    return this.foodService.analyzeFoodByText(
      foodName,
      diseases || [],
      deviceId,
      userProfile,
    );
  }

  // 빠른 AI 분석 (공공데이터 없음) - Result01용
  @Post("simple-text-analyze")
  async simpleTextAnalyze(
    @Body("foodName") foodName: string,
    @Body("diseases") diseases?: string[],
    @Body("age") age?: number,
    @Body("gender") gender?: string,
    @Headers("x-device-id") deviceId?: string,
  ) {
    const userProfile = age && gender ? { age, gender } : undefined;
    return this.foodQuickAnalysisService.simpleAnalyzeFoodByText(
      foodName,
      diseases || [],
      deviceId,
      userProfile,
    );
  }

  // 빠른 이미지+AI 분석 (공공데이터 없음) - Result01용
  @Post("simple-analyze")
  @UseInterceptors(FileInterceptor("image"))
  async simpleAnalyzeFood(
    @Body("foodName") foodName: string,
    @Body("diseases") diseases: string,
    @Headers("x-device-id") deviceId: string,
    @UploadedFile() image?: Express.Multer.File,
  ) {
    const diseasesArray = diseases ? JSON.parse(diseases) : [];
    return this.foodQuickAnalysisService.simpleAnalyzeFood(
      foodName,
      image,
      diseasesArray,
      deviceId,
    );
  }

  @Post("quick-analyze")
  async quickAnalyze(@Body("imageBase64") imageBase64: string) {
    return this.foodQuickAnalysisService.quickAnalyzeImage(imageBase64);
  }

  // 캐시 통계 조회 (비용 절감 효과 확인용)
  @Get("cache/stats")
  async getCacheStats() {
    const stats = await this.supabaseService.getCacheStatistics();
    return {
      success: true,
      data: stats,
      message: "캐시 통계 조회 완료",
    };
  }

  // 🆕 스트리밍 분석 (SSE) - 단계별 실시간 응답
  @Post("text-analyze-stream")
  async analyzeFoodByTextStream(
    @Body("foodName") foodName: string,
    @Body("diseases") diseases: string[],
    @Headers("x-device-id") deviceId: string,
    @Res() res: Response,
    @Body("age") age?: number,
    @Body("gender") gender?: string,
    @Body("analysisId") analysisId?: string,
  ) {
    // SSE 헤더 설정
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.flushHeaders();

    const sendEvent = (event: string, data: any) => {
      res.write(`event: ${event}\n`);
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    };

    try {
      const userProfile = age && gender ? { age, gender } : undefined;
      // 스트리밍 분석 시작
      await this.foodService.analyzeFoodByTextStream(
        foodName,
        diseases || [],
        deviceId,
        sendEvent,
        userProfile,
        analysisId,
      );

      // 완료 이벤트 전송
      sendEvent("complete", { success: true });
      res.end();
    } catch (error) {
      sendEvent("error", {
        message: error.message || "분석 중 오류가 발생했습니다.",
      });
      res.end();
    }
  }

  // 🆕 최근 음식 분석 이력 조회 (유저별)
  @Get("my-history")
  async getMyFoodHistory(
    @Headers("x-device-id") deviceId: string,
    @Query("limit") limit?: string,
    @Query("offset") offset?: string,
  ) {
    const parsedLimit = parseInt(limit ?? "10", 10);
    const parsedOffset = parseInt(offset ?? "0", 10);
    return this.foodCacheService.getMyFoodHistory(
      deviceId,
      Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : 10,
      Number.isFinite(parsedOffset) && parsedOffset > 0 ? parsedOffset : 0,
    );
  }

  // 🆕 음식 대표 이미지 URL 조회 (food_rules → 캐시 → Wikipedia → YouTube)
  @Get("representative-image")
  async getRepresentativeImage(
    @Query("foodName") foodName: string,
  ): Promise<{ imageUrl: string | null }> {
    const imageUrl = await this.foodService.getRepresentativeImage(foodName);
    return { imageUrl };
  }

  @Get(":id")
  async getFoodAnalysis(@Param("id") id: string) {
    return this.foodCacheService.getFoodAnalysis(id);
  }
}
