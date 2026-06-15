import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpException,
  HttpStatus,
  UseGuards,
} from "@nestjs/common";
import { AdminService } from "./admin.service";
import { SupabaseService } from "../supabase/supabase.service";
import { AdminGuard } from "./admin.guard";

@UseGuards(AdminGuard)
@Controller("admin")
export class AdminController {
  constructor(
    private readonly adminService: AdminService,
    private readonly supabaseService: SupabaseService,
  ) {}

  // ==================== 사용자 관리 ====================
  @Get("users")
  async getUsers(
    @Query("page") page: string = "1",
    @Query("limit") limit: string = "20",
    @Query("search") search?: string,
  ) {
    return this.adminService.getUsers(parseInt(page), parseInt(limit), search);
  }

  @Put("users/:id")
  async updateUser(@Param("id") id: string, @Body() updateData: any) {
    return this.adminService.updateUser(id, updateData);
  }

  @Delete("users/:id")
  async deleteUser(@Param("id") id: string) {
    return this.adminService.deleteUser(id);
  }

  @Get("users/:id/status")
  async getUserStatus(@Param("id") id: string) {
    return this.adminService.getUserStatus(id);
  }

  @Get("users/:id/history")
  async getUserHistory(
    @Param("id") id: string,
    @Query("page") page: string = "1",
    @Query("limit") limit: string = "20",
  ) {
    const offset = (parseInt(page) - 1) * parseInt(limit);
    return this.adminService.getUserHistory(id, parseInt(limit), offset);
  }

  // ==================== 음식 룰베이스 관리 ====================
  @Get("food-rules")
  async getFoodRules(@Query("search") search?: string) {
    return this.adminService.getFoodRules(search);
  }

  @Post("food-rules")
  async createFoodRule(@Body() ruleData: any) {
    return this.adminService.createFoodRule(ruleData);
  }

  @Put("food-rules/:id")
  async updateFoodRule(@Param("id") id: string, @Body() ruleData: any) {
    return this.adminService.updateFoodRule(id, ruleData);
  }

  @Delete("food-rules/:id")
  async deleteFoodRule(@Param("id") id: string) {
    return this.adminService.deleteFoodRule(id);
  }

  // ==================== 캐시 관리 ====================
  @Get("food-cache")
  async getFoodCache(@Query("search") search?: string) {
    return this.adminService.getFoodCache(search);
  }

  @Delete("food-cache/:id")
  async deleteFoodCache(@Param("id") id: string) {
    return this.adminService.deleteFoodCache(id);
  }

  @Delete("food-cache")
  async clearAllFoodCache() {
    return this.adminService.clearAllFoodCache();
  }

  @Get("analysis-cache")
  async getAnalysisCache(@Query("search") search?: string) {
    return this.adminService.getAnalysisCache(search);
  }

  @Delete("analysis-cache/expired")
  async clearExpiredAnalysisCache() {
    return this.adminService.clearExpiredAnalysisCache();
  }

  @Post("analysis-cache/bulk-delete")
  async bulkDeleteAnalysisCache(@Body("ids") ids: string[]) {
    return this.adminService.bulkDeleteAnalysisCache(ids);
  }

  @Put("analysis-cache/:id")
  async updateAnalysisCache(@Param("id") id: string, @Body() updateData: any) {
    return this.adminService.updateAnalysisCache(id, updateData);
  }

  @Delete("analysis-cache/:id")
  async deleteAnalysisCache(@Param("id") id: string) {
    return this.adminService.deleteAnalysisCache(id);
  }

  // ==================== 캐시 통계 ====================
  @Get("cache-stats")
  async getCacheStats(@Query("days") days?: string) {
    return this.adminService.getCacheEventStats(parseInt(days || "7", 10));
  }

  @Get("medicine-cache")
  async getMedicineCache() {
    return this.adminService.getMedicineCache();
  }

  @Delete("medicine-cache/:id")
  async deleteMedicineCache(@Param("id") id: string) {
    return this.adminService.deleteMedicineCache(id);
  }

  @Get("medicine-analysis-cache")
  async getMedicineAnalysisCache() {
    return this.adminService.getMedicineAnalysisCache();
  }

  // ==================== 분석 기록 관리 ====================
  @Get("food-analysis")
  async getFoodAnalysis(
    @Query("page") page: string = "1",
    @Query("limit") limit: string = "20",
    @Query("search") search?: string,
  ) {
    return this.adminService.getFoodAnalysis(
      parseInt(page),
      parseInt(limit),
      search,
    );
  }

  @Delete("food-analysis/:id")
  async deleteFoodAnalysis(@Param("id") id: string) {
    return this.adminService.deleteFoodAnalysis(id);
  }

  // ==================== 대시보드 ====================
  @Get("dashboard")
  async getDashboardStats() {
    return this.adminService.getDashboardStats();
  }

  // ==================== 캐시 상세/수정/전체삭제 ====================
  @Get("analysis-cache/detail/:key")
  async getAnalysisCacheDetail(@Param("key") key: string) {
    return this.adminService.getAnalysisCacheDetail(key);
  }

  @Delete("analysis-cache-all")
  async clearAllAnalysisCache() {
    return this.adminService.clearAllAnalysisCache();
  }

  @Delete("medicine-cache-all")
  async clearAllMedicineCache() {
    return this.adminService.clearAllMedicineCache();
  }

  @Delete("medicine-analysis-cache-all")
  async clearAllMedicineAnalysisCache() {
    return this.adminService.clearAllMedicineAnalysisCache();
  }

  @Delete("food-analysis-all")
  async clearAllFoodAnalysis() {
    return this.adminService.clearAllFoodAnalysis();
  }

  // ==================== 운영 메트릭 (Phase 4) ====================

  /**
   * AI 토큰 사용량/추정 비용 집계.
   * @param from ISO 날짜/시각 (기본: 7일 전)
   * @param to   ISO 날짜/시각 (기본: now)
   * @param groupBy day | model | feature (기본: day)
   */
  @Get("metrics/ai-usage")
  async getAiUsageMetrics(
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("groupBy") groupBy?: "day" | "model" | "feature",
  ) {
    return this.adminService.getAiUsageMetrics(from, to, groupBy);
  }

  /**
   * 광고 노출(impression) 일자별 집계.
   * @param from ISO 날짜/시각 (기본: 7일 전)
   * @param to   ISO 날짜/시각 (기본: now)
   */
  @Get("metrics/ad-impressions")
  async getAdImpressionMetrics(
    @Query("from") from?: string,
    @Query("to") to?: string,
  ) {
    return this.adminService.getAdImpressionMetrics(from, to);
  }
}
