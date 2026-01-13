import { Injectable, NotFoundException } from "@nestjs/common";
import { SupabaseService } from "../supabase/supabase.service";

export interface User {
  id: string;
  device_id: string;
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
  /**
   * 소셜 정보로 사용자 찾기 또는 생성 (계정 승격 포함)
   */
  async findOrCreateSocialUser(
    socialProfile: {
      socialId: string;
      email: string;
      nickname?: string;
      profileImage?: string;
    },
    deviceId: string,
    provider: string
  ): Promise<User> {
    const client = this.supabaseService.getClient();

    // 1. 소셜 ID 또는 이메일로 기존 사용자 조회
    console.log(
      `[Users] 소셜 사용자 조회 시작: ${socialProfile.socialId}, ${socialProfile.email}`
    );

    // social_id로 검색
    const { data: userBySocialId, error: socialIdError } = await client
      .from("users")
      .select("*")
      .eq("social_id", socialProfile.socialId)
      .maybeSingle();

    if (socialIdError) {
      console.error("[Users] social_id 조회 에러:", socialIdError);
    }
    if (userBySocialId) {
      console.log(
        `[Users] 기존 소셜 사용자(social_id) 반환: ${userBySocialId.id}`
      );
      return userBySocialId;
    }

    // email로 검색
    const { data: userByEmail, error: emailError } = await client
      .from("users")
      .select("*")
      .eq("email", socialProfile.email)
      .maybeSingle();

    if (emailError) {
      console.error("[Users] email 조회 에러:", emailError);
    }
    if (userByEmail) {
      console.log(`[Users] 기존 소셜 사용자(email) 반환: ${userByEmail.id}`);
      return userByEmail;
    }

    // 2. 소셜 사용자가 없으면, 현재 기기 ID로 비회원 사용자 조회
    const { data: existingDeviceUser } = await client
      .from("users")
      .select("*")
      .eq("device_id", deviceId)
      .single();

    if (existingDeviceUser) {
      // 3. 계정 승격 (비회원 -> 소셜 회원)
      console.log(`[Users] 비회원 계정 승격: ${existingDeviceUser.id}`);
      const { data: upgradedUser, error: upgradeError } = await client
        .from("users")
        .update({
          social_id: socialProfile.socialId,
          email: socialProfile.email,
          provider: provider,
          nickname: existingDeviceUser.nickname || socialProfile.nickname, // 기존 닉네임 우선
          is_verified: true, // 소셜 로그인은 인증된 것으로 간주
          updated_at: new Date().toISOString(),
        })
        .eq("id", existingDeviceUser.id)
        .select()
        .single();

      if (upgradeError) {
        console.error("[Users] 계정 승격 실패:", upgradeError);
        throw upgradeError;
      }
      return upgradedUser;
    }

    // 4. 신규 생성 (기기도 없고 소셜도 없는 완전 신규)
    console.log(`[Users] 신규 소셜 사용자 생성`);
    const { data: newUser, error: createError } = await client
      .from("users")
      .insert({
        device_id: deviceId, // 소셜 가입 시에도 기기 ID는 저장
        social_id: socialProfile.socialId,
        email: socialProfile.email,
        provider: provider,
        nickname: socialProfile.nickname || `User_${deviceId.substring(0, 6)}`,
        is_verified: true,
        diseases: [],
      })
      .select()
      .single();

    if (createError) {
      console.error("[Users] 신규 생성 실패:", createError);
      throw createError;
    }

    return newUser;
  }
}
