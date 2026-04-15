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
} from "@nestjs/common";
import { AdminService } from "./admin.service";
import { SupabaseService } from "../supabase/supabase.service";

// 간단한 관리자 인증 (프로덕션에서는 더 강력한 인증 필요)
const ADMIN_AUTH_KEY = process.env.ADMIN_AUTH_KEY || "pigout-admin-2025";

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

  // ==================== 게시글 관리 ====================
  @Get("posts")
  async getPosts(
    @Query("page") page: string = "1",
    @Query("limit") limit: string = "20",
    @Query("search") search?: string,
  ) {
    return this.adminService.getPosts(parseInt(page), parseInt(limit), search);
  }

  @Put("posts/:id/visibility")
  async updatePostVisibility(
    @Param("id") id: string,
    @Body("isPublic") isPublic: boolean,
  ) {
    return this.adminService.updatePostVisibility(id, isPublic);
  }

  @Delete("posts/:id")
  async deletePost(@Param("id") id: string) {
    return this.adminService.deletePost(id);
  }

  // ==================== 댓글 관리 ====================
  @Get("comments")
  async getComments(
    @Query("page") page: string = "1",
    @Query("limit") limit: string = "30",
  ) {
    return this.adminService.getComments(parseInt(page), parseInt(limit));
  }

  @Delete("comments/:id")
  async deleteComment(@Param("id") id: string) {
    return this.adminService.deleteComment(id);
  }

  // ==================== 신고 관리 ====================
  @Get("reports")
  async getReports(@Query("status") status?: string) {
    return this.adminService.getReports(status);
  }

  @Put("reports/:id/status")
  async updateReportStatus(
    @Param("id") id: string,
    @Body("status") status: string,
  ) {
    return this.adminService.updateReportStatus(id, status);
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

  // ==================== 추천 관리 ====================
  @Get("recommendations")
  async getRecommendations(
    @Query("page") page: string = "1",
    @Query("limit") limit: string = "20",
    @Query("search") search?: string,
  ) {
    return this.adminService.getRecommendations(
      parseInt(page),
      parseInt(limit),
      search,
    );
  }

  @Delete("recommendations/:id")
  async deleteRecommendation(@Param("id") id: string) {
    return this.adminService.deleteRecommendation(id);
  }

  @Get("recommendation-cache")
  async getRecommendationCache(@Query("search") search?: string) {
    return this.adminService.getRecommendationCache(search);
  }

  @Delete("recommendation-cache/expired")
  async clearExpiredRecommendationCache() {
    return this.adminService.clearExpiredRecommendationCache();
  }

  @Delete("recommendation-cache/:id")
  async deleteRecommendationCache(@Param("id") id: string) {
    return this.adminService.deleteRecommendationCache(id);
  }

  @Get("balance-games")
  async getBalanceGames() {
    return this.adminService.getBalanceGames();
  }

  @Post("balance-games")
  async createBalanceGame(@Body() gameData: any) {
    return this.adminService.createBalanceGame(gameData);
  }

  @Put("balance-games/:id")
  async updateBalanceGame(@Param("id") id: string, @Body() gameData: any) {
    return this.adminService.updateBalanceGame(id, gameData);
  }

  @Delete("balance-games/:id")
  async deleteBalanceGame(@Param("id") id: string) {
    return this.adminService.deleteBalanceGame(id);
  }

  // ==================== 게시글/댓글 수정 ====================
  @Put("posts/:id")
  async updatePost(@Param("id") id: string, @Body() updateData: any) {
    return this.adminService.updatePost(id, updateData);
  }

  @Put("comments/:id")
  async updateComment(
    @Param("id") id: string,
    @Body("content") content: string,
  ) {
    return this.adminService.updateComment(id, content);
  }

  @Get("posts/:id/comments")
  async getCommentsByPostId(@Param("id") postId: string) {
    return this.adminService.getCommentsByPostId(postId);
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
}
