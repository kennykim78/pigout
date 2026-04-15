import {
  Injectable,
  HttpException,
  HttpStatus,
  NotFoundException,
} from "@nestjs/common";
import { SupabaseService } from "../supabase/supabase.service";
import { UsersService } from "../users/users.service";
import { StatsService } from "../stats/stats.service";

@Injectable()
export class AdminService {
  private supabase;

  constructor(
    private readonly supabaseService: SupabaseService,
    private readonly usersService: UsersService,
    private readonly statsService: StatsService,
  ) {
    this.supabase = this.supabaseService.getClient();
  }

  // ==================== 사용자 관리 ====================
  async getUsers(page: number = 1, limit: number = 20, search?: string) {
    let query = this.supabase.from("users").select("*", { count: "exact" });

    if (search) {
      query = query.or(
        `nickname.ilike.%${search}%,email.ilike.%${search}%,device_id.ilike.%${search}%`,
      );
    }

    const { data, count, error } = await query
      .order("created_at", { ascending: false })
      .range((page - 1) * limit, page * limit - 1);

    if (error)
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    return { users: data, total: count, page, limit };
  }

  async updateUser(userId: string, updateData: any) {
    const { data, error } = await this.supabase
      .from("users")
      .update({ ...updateData, updated_at: new Date().toISOString() })
      .eq("id", userId)
      .select()
      .single();

    if (error)
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    return data;
  }

  async deleteUser(userId: string) {
    const { error } = await this.supabase
      .from("users")
      .delete()
      .eq("id", userId);

    if (error)
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    return { success: true };
  }

  async getUserStatus(userId: string) {
    const user = await this.usersService.findById(userId);
    if (!user) throw new NotFoundException("User not found");

    return this.statsService.getMyStatus(userId, {
      age: user.age,
      gender: user.gender,
      diseases: user.diseases,
    });
  }

  async getUserHistory(userId: string, limit: number = 20, offset: number = 0) {
    return this.statsService.getActivityHistory(userId, limit, offset);
  }

  // ==================== 게시글 관리 ====================
  async getPosts(page: number = 1, limit: number = 20, search?: string) {
    let query = this.supabase
      .from("feed_posts")
      .select("*", { count: "exact" });

    if (search) {
      query = query.or(
        `food_name.ilike.%${search}%,nickname.ilike.%${search}%,comment.ilike.%${search}%`,
      );
    }

    const { data, count, error } = await query
      .order("created_at", { ascending: false })
      .range((page - 1) * limit, page * limit - 1);

    if (error)
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    return { posts: data, total: count, page, limit };
  }

  async updatePostVisibility(postId: string, isPublic: boolean) {
    const { data, error } = await this.supabase
      .from("feed_posts")
      .update({ is_public: isPublic, updated_at: new Date().toISOString() })
      .eq("id", postId)
      .select()
      .single();

    if (error)
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    return data;
  }

  async deletePost(postId: string) {
    // 관련 댓글, 좋아요도 삭제 (cascade)
    const { error } = await this.supabase
      .from("feed_posts")
      .delete()
      .eq("id", postId);

    if (error)
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    return { success: true };
  }

  // ==================== 댓글 관리 ====================
  async getComments(page: number = 1, limit: number = 30) {
    const { data, count, error } = await this.supabase
      .from("feed_comments")
      .select("*, feed_posts!inner(food_name)", { count: "exact" })
      .order("created_at", { ascending: false })
      .range((page - 1) * limit, page * limit - 1);

    if (error)
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    return { comments: data, total: count, page, limit };
  }

  async deleteComment(commentId: string) {
    const { error } = await this.supabase
      .from("feed_comments")
      .delete()
      .eq("id", commentId);

    if (error)
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    return { success: true };
  }

  // ==================== 신고 관리 ====================
  async getReports(status?: string) {
    let query = this.supabase
      .from("feed_reports")
      .select("*, feed_posts!inner(food_name, comment)");

    if (status && status !== "ALL") {
      query = query.eq("status", status);
    }

    const { data, error } = await query.order("created_at", {
      ascending: false,
    });

    if (error)
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    return { reports: data };
  }

  async updateReportStatus(reportId: string, status: string) {
    const { data, error } = await this.supabase
      .from("feed_reports")
      .update({ status })
      .eq("id", reportId)
      .select()
      .single();

    if (error)
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    return data;
  }

  // ==================== 대시보드 ====================
  async getDashboardStats() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayISO = today.toISOString();

    // 사용자 통계
    const { count: totalUsers } = await this.supabase
      .from("users")
      .select("*", { count: "exact", head: true });

    const { count: todayUsers } = await this.supabase
      .from("users")
      .select("*", { count: "exact", head: true })
      .gte("created_at", todayISO);

    // 게시글 통계
    const { count: totalPosts } = await this.supabase
      .from("posts")
      .select("*", { count: "exact", head: true });

    const { count: todayPosts } = await this.supabase
      .from("posts")
      .select("*", { count: "exact", head: true })
      .gte("created_at", todayISO);

    // 댓글 통계
    const { count: totalComments } = await this.supabase
      .from("comments")
      .select("*", { count: "exact", head: true });

    // 미처리 신고
    const { count: pendingReports } = await this.supabase
      .from("feed_reports")
      .select("*", { count: "exact", head: true })
      .eq("status", "pending");

    // 음식 룰베이스
    const { count: totalFoodRules } = await this.supabase
      .from("food_rules")
      .select("*", { count: "exact", head: true });

    // 캐시 통계
    let totalFoodCache = 0;
    let totalAnalysisCache = 0;
    let totalMedicineCache = 0;

    try {
      const { count: fc } = await this.supabase
        .from("food_cache")
        .select("*", { count: "exact", head: true });
      totalFoodCache = fc || 0;
    } catch (e) {}

    try {
      const { count: ac } = await this.supabase
        .from("analysis_cache")
        .select("*", { count: "exact", head: true });
      totalAnalysisCache = ac || 0;
    } catch (e) {}

    try {
      const { count: mc } = await this.supabase
        .from("medicine_cache")
        .select("*", { count: "exact", head: true });
      totalMedicineCache = mc || 0;
    } catch (e) {}

    // 최근 활동 (최근 10건)
    const recentActivity = [];

    // 최근 분석
    const { data: recentAnalysis } = await this.supabase
      .from("food_analysis")
      .select("food_name, created_at")
      .order("created_at", { ascending: false })
      .limit(5);

    if (recentAnalysis) {
      recentAnalysis.forEach((a) => {
        const time = new Date(a.created_at).toLocaleTimeString("ko-KR", {
          hour: "2-digit",
          minute: "2-digit",
        });
        recentActivity.push({
          type: "analysis",
          message: `'${a.food_name}' 분석 완료`,
          time,
        });
      });
    }

    // 최근 사용자 가입
    const { data: recentUsers } = await this.supabase
      .from("users")
      .select("nickname, created_at")
      .order("created_at", { ascending: false })
      .limit(3);

    if (recentUsers) {
      recentUsers.forEach((u) => {
        const time = new Date(u.created_at).toLocaleTimeString("ko-KR", {
          hour: "2-digit",
          minute: "2-digit",
        });
        recentActivity.push({
          type: "user",
          message: `${u.nickname || "새 사용자"} 가입`,
          time,
        });
      });
    }

    return {
      totalUsers: totalUsers || 0,
      todayUsers: todayUsers || 0,
      totalPosts: totalPosts || 0,
      todayPosts: todayPosts || 0,
      totalComments: totalComments || 0,
      pendingReports: pendingReports || 0,
      totalFoodRules: totalFoodRules || 0,
      totalFoodCache,
      totalAnalysisCache,
      totalMedicineCache,
      recentActivity: recentActivity.slice(0, 10),
    };
  }

  // ==================== 음식 룰베이스 관리 ====================
  async getFoodRules(search?: string) {
    let query = this.supabase.from("food_rules").select("*");

    if (search) {
      query = query.ilike("food_name", `%${search}%`);
    }

    const { data, error } = await query.order("food_name");

    if (error)
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    return { rules: data, count: data?.length || 0 };
  }

  async createFoodRule(ruleData: any) {
    const { data, error } = await this.supabase
      .from("food_rules")
      .insert([ruleData])
      .select()
      .single();

    if (error)
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    return data;
  }

  async updateFoodRule(ruleId: string, ruleData: any) {
    const { data, error } = await this.supabase
      .from("food_rules")
      .update({ ...ruleData, updated_at: new Date().toISOString() })
      .eq("id", ruleId)
      .select()
      .single();

    if (error)
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    return data;
  }

  async deleteFoodRule(ruleId: string) {
    const { error } = await this.supabase
      .from("food_rules")
      .delete()
      .eq("id", ruleId);

    if (error)
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    return { success: true };
  }

  // ==================== 캐시 관리 ====================
  async getFoodCache(search?: string) {
    try {
      let query = this.supabase.from("food_cache").select("*");

      if (search) {
        query = query.ilike("food_name", `%${search}%`);
      }

      const { data, error } = await query.order("updated_at", {
        ascending: false,
      });

      if (error) {
        // 테이블이 존재하지 않는 경우 빈 배열 반환
        console.warn("food_cache 조회 에러:", error.message);
        return { caches: [] };
      }
      return { caches: data || [] };
    } catch (err) {
      console.error("getFoodCache 에러:", err.message);
      return { caches: [] };
    }
  }

  async deleteFoodCache(cacheId: string) {
    const { error } = await this.supabase
      .from("food_cache")
      .delete()
      .eq("id", cacheId);

    if (error)
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    return { success: true };
  }

  async clearAllFoodCache() {
    const { error } = await this.supabase
      .from("food_cache")
      .delete()
      .neq("id", "00000000-0000-0000-0000-000000000000"); // 전체 삭제

    if (error)
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    return { success: true };
  }

  async getAnalysisCache(search?: string) {
    try {
      let query = this.supabase.from("analysis_cache").select("*");

      if (search) {
        query = query.ilike("food_name", `%${search}%`);
      }

      const { data, error } = await query
        .order("created_at", { ascending: false })
        .limit(100);

      if (error) {
        console.warn("analysis_cache 조회 에러:", error.message);
        return { caches: [] };
      }
      return { caches: data || [] };
    } catch (err) {
      console.error("getAnalysisCache 에러:", err.message);
      return { caches: [] };
    }
  }

  async deleteAnalysisCache(id: string) {
    const { error } = await this.supabase
      .from("analysis_cache")
      .delete()
      .eq("id", id);

    if (error)
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    return { success: true };
  }

  async clearExpiredAnalysisCache() {
    const { error } = await this.supabase
      .from("analysis_cache")
      .delete()
      .lt("expires_at", new Date().toISOString());

    if (error)
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    return { success: true };
  }

  async bulkDeleteAnalysisCache(ids: string[]) {
    if (!ids || ids.length === 0) {
      return { success: true, deleted: 0 };
    }

    const { error, count } = await this.supabase
      .from("analysis_cache")
      .delete()
      .in("id", ids);

    if (error)
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    return { success: true, deleted: count || ids.length };
  }

  async getMedicineCache() {
    try {
      const { data, error } = await this.supabase
        .from("medicine_cache")
        .select("*")
        .order("hit_count", { ascending: false })
        .limit(100);

      if (error) {
        console.warn("medicine_cache 조회 에러:", error.message);
        return { caches: [] };
      }
      return { caches: data || [] };
    } catch (err) {
      console.error("getMedicineCache 에러:", err.message);
      return { caches: [] };
    }
  }

  async deleteMedicineCache(cacheId: string) {
    const { error } = await this.supabase
      .from("medicine_cache")
      .delete()
      .eq("id", cacheId);

    if (error)
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    return { success: true };
  }

  async getMedicineAnalysisCache() {
    try {
      const { data, error } = await this.supabase
        .from("medicine_analysis_cache")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);

      if (error) {
        console.warn("medicine_analysis_cache 조회 에러:", error.message);
        return { caches: [] };
      }
      return { caches: data || [] };
    } catch (err) {
      console.error("getMedicineAnalysisCache 에러:", err.message);
      return { caches: [] };
    }
  }

  // ==================== 분석 기록 관리 ====================
  async getFoodAnalysis(page: number = 1, limit: number = 20, search?: string) {
    let query = this.supabase
      .from("food_analysis")
      .select("*, users!inner(nickname)", { count: "exact" });

    if (search) {
      query = query.or(`food_name.ilike.%${search}%`);
    }

    const { data, count, error } = await query
      .order("created_at", { ascending: false })
      .range((page - 1) * limit, page * limit - 1);

    if (error)
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    return { analyses: data, total: count, page, limit };
  }

  async deleteFoodAnalysis(analysisId: string) {
    const { error } = await this.supabase
      .from("food_analysis")
      .delete()
      .eq("id", analysisId);

    return { success: true };
  }

  // ==================== 추천 관리 ====================
  async getRecommendations(
    page: number = 1,
    limit: number = 20,
    search?: string,
  ) {
    let query = this.supabase
      .from("daily_recommendations")
      .select("*, users!inner(nickname, email)", { count: "exact" });

    if (search) {
      query = query.or(
        `food_content->>name.ilike.%${search}%,users.nickname.ilike.%${search}%`,
      );
    }

    const { data, count, error } = await query
      .order("created_at", { ascending: false })
      .range((page - 1) * limit, page * limit - 1);

    if (error)
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    return { recommendations: data, total: count, page, limit };
  }

  async deleteRecommendation(id: string) {
    const { error } = await this.supabase
      .from("daily_recommendations")
      .delete()
      .eq("id", id);

    if (error)
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    return { success: true };
  }

  async getRecommendationCache(search?: string) {
    let query = this.supabase.from("recommendation_global_cache").select("*");

    if (search) {
      query = query.or(
        `cache_key.ilike.%${search}%,food_content->>name.ilike.%${search}%`,
      );
    }

    const { data, error } = await query
      .order("hit_count", { ascending: false })
      .limit(100);

    if (error)
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);

    // 통계 계산
    const now = new Date().toISOString();
    const total = data?.length || 0;
    const totalHits =
      data?.reduce((sum, c) => sum + (c.hit_count || 0), 0) || 0;
    const expired = data?.filter((c) => c.expires_at < now).length || 0;

    return { caches: data, stats: { total, totalHits, expired } };
  }

  async deleteRecommendationCache(id: string) {
    const { error } = await this.supabase
      .from("recommendation_global_cache")
      .delete()
      .eq("id", id);

    if (error)
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    return { success: true };
  }

  async clearExpiredRecommendationCache() {
    const { error } = await this.supabase
      .from("recommendation_global_cache")
      .delete()
      .lt("expires_at", new Date().toISOString());

    if (error)
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    return { success: true };
  }

  async getBalanceGames() {
    const { data, error } = await this.supabase
      .from("balance_games")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50);

    if (error)
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    return { games: data };
  }

  async createBalanceGame(gameData: any) {
    const { data, error } = await this.supabase
      .from("balance_games")
      .insert({
        ...gameData,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        option_a_votes: 0,
        option_b_votes: 0,
      })
      .select()
      .single();

    if (error)
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    return data;
  }

  async updateBalanceGame(gameId: string, gameData: any) {
    const { data, error } = await this.supabase
      .from("balance_games")
      .update(gameData)
      .eq("id", gameId)
      .select()
      .single();

    if (error)
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    return data;
  }

  async deleteBalanceGame(gameId: string) {
    // 관련 투표도 삭제
    await this.supabase.from("balance_votes").delete().eq("game_id", gameId);

    const { error } = await this.supabase
      .from("balance_games")
      .delete()
      .eq("id", gameId);

    if (error)
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    return { success: true };
  }

  // ==================== 게시글/댓글 수정 ====================
  async updatePost(
    postId: string,
    updateData: { comment?: string; food_name?: string },
  ) {
    const { data, error } = await this.supabase
      .from("feed_posts")
      .update({ ...updateData, updated_at: new Date().toISOString() })
      .eq("id", postId)
      .select()
      .single();

    if (error)
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    return data;
  }

  async updateComment(commentId: string, content: string) {
    const { data, error } = await this.supabase
      .from("feed_comments")
      .update({ content, updated_at: new Date().toISOString() })
      .eq("id", commentId)
      .select()
      .single();

    if (error)
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    return data;
  }

  async getCommentsByPostId(postId: string) {
    const { data, error } = await this.supabase
      .from("feed_comments")
      .select("*, users!inner(nickname)")
      .eq("post_id", postId)
      .order("created_at", { ascending: true });

    if (error)
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    return { comments: data };
  }

  // ==================== 캐시 상세/수정/전체삭제 ====================
  async getAnalysisCacheDetail(cacheKey: string) {
    const { data, error } = await this.supabase
      .from("analysis_cache")
      .select("*")
      .eq("cache_key", cacheKey)
      .single();

    if (error)
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    return data;
  }

  async updateAnalysisCache(cacheKey: string, updateData: any) {
    const { data, error } = await this.supabase
      .from("analysis_cache")
      .update({ ...updateData, updated_at: new Date().toISOString() })
      .eq("cache_key", cacheKey)
      .select()
      .single();

    if (error)
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    return data;
  }

  async clearAllAnalysisCache() {
    const { error } = await this.supabase
      .from("analysis_cache")
      .delete()
      .neq("id", "00000000-0000-0000-0000-000000000000"); // 모든 레코드 삭제

    if (error)
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    return { success: true };
  }

  async clearAllMedicineCache() {
    const { error } = await this.supabase
      .from("medicine_cache")
      .delete()
      .neq("id", "00000000-0000-0000-0000-000000000000");

    if (error)
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    return { success: true };
  }

  async clearAllMedicineAnalysisCache() {
    const { error } = await this.supabase
      .from("medicine_analysis_cache")
      .delete()
      .neq("id", "00000000-0000-0000-0000-000000000000");

    if (error)
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    return { success: true };
  }

  async clearAllFoodAnalysis() {
    const { error } = await this.supabase
      .from("food_analysis")
      .delete()
      .neq("id", "00000000-0000-0000-0000-000000000000");

    if (error)
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    return { success: true };
  }

  async getCacheEventStats(days: number = 7) {
    return this.supabaseService.getCacheEventStats(days);
  }
}
