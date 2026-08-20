import { Injectable } from "@nestjs/common";
import { SupabaseService } from "../supabase/supabase.service";

export interface User {
  id: string;
  device_id: string;
  // 아래 두 필드는 과거 소셜 로그인 시절의 DB 컬럼이다. 현재 앱은 회원가입/로그인이
  // 없고 기기 ID 로만 동작하므로 어디서도 쓰이지 않는다. 컬럼이 아직 테이블에 남아 있어
  // 타입만 유지한다(값은 항상 null).
  social_id?: string;
  provider?: string;
  nickname?: string;
  email?: string;
  phone?: string;
  diseases?: string[];
  age?: number;
  gender?: string;
  is_verified: boolean;
  created_at: string;
  updated_at: string;
  last_active_at: string;
}

@Injectable()
export class UsersService {
  constructor(private readonly supabaseService: SupabaseService) {}

  /**
   * 기기 ID로 사용자 조회 또는 생성
   * - 기기 ID가 이미 등록되어 있으면 해당 사용자 반환
   * - 없으면 새 사용자 생성
   */
  async findOrCreateByDeviceId(deviceId: string): Promise<User> {
    const client = this.supabaseService.getClient();

    // 기존 사용자 조회
    const { data: existingUser, error: findError } = await client
      .from("users")
      .select("*")
      .eq("device_id", deviceId)
      .single();

    if (existingUser) {
      // 마지막 활동 시간 업데이트
      await client
        .from("users")
        .update({ last_active_at: new Date().toISOString() })
        .eq("id", existingUser.id);

      console.log(`[Users] 기존 사용자 반환: ${existingUser.id}`);
      return existingUser;
    }

    // 새 사용자 생성
    const { data: newUser, error: createError } = await client
      .from("users")
      .insert({
        device_id: deviceId,
        nickname: `사용자_${deviceId.substring(0, 8)}`,
        is_verified: false,
        diseases: [],
      })
      .select()
      .single();

    if (createError) {
      console.error("[Users] 사용자 생성 실패:", createError);
      throw createError;
    }

    console.log(`[Users] 새 사용자 생성: ${newUser.id}`);
    return newUser;
  }

  /**
   * 기기 ID로 사용자 ID 조회
   */
  async getUserIdByDeviceId(deviceId: string): Promise<string | null> {
    const client = this.supabaseService.getClient();

    const { data, error } = await client
      .from("users")
      .select("id")
      .eq("device_id", deviceId)
      .single();

    if (error || !data) {
      return null;
    }

    return data.id;
  }

  /**
   * 사용자 ID로 조회
   */
  async findById(userId: string): Promise<User | null> {
    const client = this.supabaseService.getClient();

    const { data, error } = await client
      .from("users")
      .select("*")
      .eq("id", userId)
      .single();

    if (error) {
      return null;
    }

    return data;
  }

  /**
   * 사용자 프로필 업데이트
   */
  async updateProfile(
    userId: string,
    updates: {
      nickname?: string;
      diseases?: string[];
      age?: number;
      gender?: string;
    }
  ): Promise<User> {
    const client = this.supabaseService.getClient();

    const updateData: any = {
      updated_at: new Date().toISOString(),
    };

    if (updates.nickname !== undefined) {
      updateData.nickname = updates.nickname;
    }
    if (updates.diseases !== undefined) {
      updateData.diseases = updates.diseases;
    }
    if (updates.age !== undefined) {
      updateData.age = updates.age;
    }
    if (updates.gender !== undefined) {
      updateData.gender = updates.gender;
    }

    console.log(
      `[Users] updateProfile: userId=${userId}, updates=`,
      updateData
    );

    const { data, error } = await client
      .from("users")
      .update(updateData)
      .eq("id", userId)
      .select()
      .single();

    if (error) {
      throw error;
    }

    return data;
  }

  /**
   * 이메일 연결 (이후 구현)
   */
  async linkEmail(userId: string, email: string): Promise<User> {
    const client = this.supabaseService.getClient();

    const { data, error } = await client
      .from("users")
      .update({
        email,
        updated_at: new Date().toISOString(),
      })
      .eq("id", userId)
      .select()
      .single();

    if (error) {
      throw error;
    }

    return data;
  }

  /**
   * 휴대폰 번호 연결 (이후 구현)
   */
  async linkPhone(userId: string, phone: string): Promise<User> {
    const client = this.supabaseService.getClient();

    const { data, error } = await client
      .from("users")
      .update({
        phone,
        updated_at: new Date().toISOString(),
      })
      .eq("id", userId)
      .select()
      .single();

    if (error) {
      throw error;
    }

    return data;
  }

  /**
   * 인증 완료 처리 (이메일 또는 휴대폰 인증 후)
   */
  async markAsVerified(userId: string): Promise<User> {
    const client = this.supabaseService.getClient();

    const { data, error } = await client
      .from("users")
      .update({
        is_verified: true,
        updated_at: new Date().toISOString(),
      })
      .eq("id", userId)
      .select()
      .single();

    if (error) {
      throw error;
    }

    return data;
  }

  /**
   * 사용자 분석 히스토리 조회 (detailed_analysis 포함)
   */
  async getAnalysisHistory(
    userId: string,
    limit: number = 20,
    offset: number = 0
  ) {
    const client = this.supabaseService.getClient();

    const { data, error } = await client
      .from("food_analysis")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) {
      throw error;
    }

    // detailed_analysis가 JSON 문자열인 경우 파싱
    return (data || []).map((item: any) => {
      let detailedAnalysis = item.detailed_analysis;

      // 문자열인 경우 JSON 파싱 시도
      if (typeof detailedAnalysis === "string") {
        try {
          detailedAnalysis = JSON.parse(detailedAnalysis);
        } catch (e) {
          // 파싱 실패 시 원본 유지
        }
      }

      return {
        ...item,
        detailed_analysis: detailedAnalysis,
      };
    });
  }

  /**
   * 사용자 약물 기록 조회
   */
  async getMedicineRecords(userId: string, activeOnly: boolean = true) {
    const client = this.supabaseService.getClient();

    let query = client
      .from("medicine_records")
      .select("*")
      .eq("user_id", userId);

    if (activeOnly) {
      query = query.eq("is_active", true);
    }

    const { data, error } = await query.order("created_at", {
      ascending: false,
    });

    if (error) {
      throw error;
    }

    return data || [];
  }
  // ==================== 사용자 데이터 삭제 (Play 사용자 데이터 정책) ====================

  /**
   * 기기 ID에 묶인 사용자 데이터를 전부 삭제한다.
   *
   * Google Play 사용자 데이터 정책은 계정/데이터 삭제 경로를 요구한다. 이 앱은
   * 회원가입 없이 기기 ID 로만 동작하므로, 삭제 = 기기 ID 에 연결된 모든 행 제거다.
   *
   * users 행을 지울 때 DB 쪽 ON DELETE CASCADE 설정을 신뢰하지 않고 자식 테이블을
   * 명시적으로 먼저 지운다 — 제약이 걸려 있지 않은 테이블이 섞여 있으면 고아 데이터가
   * 남아 "삭제했다"는 약속이 깨지기 때문이다.
   *
   * 개별 테이블 삭제 실패는 모아서 반환하되 나머지 삭제는 계속 진행한다.
   * users 행 삭제가 실패하면 그때는 예외를 던진다(삭제되지 않았는데 성공이라 답하면 안 됨).
   */
  async deleteAllUserData(deviceId: string): Promise<{
    deleted: boolean;
    userId: string | null;
    tablesCleared: string[];
    failures: { table: string; message: string }[];
  }> {
    const client = this.supabaseService.getClient();
    const userId = await this.getUserIdByDeviceId(deviceId);

    if (!userId) {
      // 서버에 아무것도 없는 기기 — 삭제할 것이 없으니 성공으로 본다(멱등).
      return { deleted: true, userId: null, tablesCleared: [], failures: [] };
    }

    // user_id 컬럼을 가진 테이블 (backend/src 전수 확인 기준)
    const USER_OWNED_TABLES = [
      "activity_logs",
      "combined_records",
      "daily_scores",
      "monthly_scores",
      "food_analysis",
      "food_records",
      "medicine_analysis_cache",
      "medicine_analysis_history",
      "medicine_records",
      "content_reports",
    ];

    const tablesCleared: string[] = [];
    const failures: { table: string; message: string }[] = [];

    for (const table of USER_OWNED_TABLES) {
      const { error } = await client.from(table).delete().eq("user_id", userId);
      if (error) {
        failures.push({ table, message: error.message });
        console.error(`[Users] 데이터 삭제 실패 (${table}):`, error.message);
      } else {
        tablesCleared.push(table);
      }
    }

    const { error: userError } = await client
      .from("users")
      .delete()
      .eq("id", userId);

    if (userError) {
      console.error("[Users] 사용자 행 삭제 실패:", userError.message);
      throw userError;
    }

    tablesCleared.push("users");
    return { deleted: true, userId, tablesCleared, failures };
  }

  // ==================== AI 생성 콘텐츠 신고 (Play 생성형 AI 정책) ====================

  /**
   * 부적절한 AI 분석 결과 신고를 접수한다.
   * 테이블은 `backend/migrations/20260819_create_content_reports.sql` 로 생성한다.
   */
  async createContentReport(input: {
    deviceId: string;
    targetType: string;
    targetId?: string;
    reason: string;
    detail?: string;
    contentSnapshot?: string;
  }) {
    const client = this.supabaseService.getClient();
    const userId = await this.getUserIdByDeviceId(input.deviceId);

    const { data, error } = await client
      .from("content_reports")
      .insert({
        user_id: userId,
        device_id: input.deviceId,
        target_type: input.targetType,
        target_id: input.targetId ?? null,
        reason: input.reason,
        detail: input.detail?.slice(0, 2000) ?? null,
        // 재현·확인용 스냅샷. 지나치게 큰 본문이 들어오는 것을 막는다.
        content_snapshot: input.contentSnapshot?.slice(0, 4000) ?? null,
      })
      .select("id, created_at")
      .single();

    if (error) {
      console.error("[Users] 콘텐츠 신고 저장 실패:", error.message);
      throw error;
    }

    return data;
  }
}
