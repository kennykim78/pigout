import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Headers,
  HttpException,
  HttpStatus,
  Query,
} from "@nestjs/common";
import { UsersService } from "./users.service";

@Controller("users")
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  /**
   * 기기 등록 또는 조회
   * POST /api/users/register-device
   */
  @Post("register-device")
  async registerDevice(
    @Body("deviceId") bodyDeviceId: string,
    @Headers("x-device-id") headerDeviceId: string
  ) {
    const deviceId = bodyDeviceId || headerDeviceId;

    if (!deviceId) {
      throw new HttpException("기기 ID가 필요합니다.", HttpStatus.BAD_REQUEST);
    }

    const user = await this.usersService.findOrCreateByDeviceId(deviceId);

    return {
      success: true,
      data: {
        userId: user.id,
        deviceId: user.device_id,
        nickname: user.nickname,
        isVerified: user.is_verified,
        diseases: user.diseases || [],
        createdAt: user.created_at,
      },
      message: "기기가 등록되었습니다.",
    };
  }

  /**
   * 현재 기기의 사용자 정보 조회
   * GET /api/users/me
   */
  @Get("me")
  async getCurrentUser(@Headers("x-device-id") deviceId: string) {
    if (!deviceId) {
      throw new HttpException("기기 ID가 필요합니다.", HttpStatus.BAD_REQUEST);
    }

    const userId = await this.usersService.getUserIdByDeviceId(deviceId);

    if (!userId) {
      throw new HttpException(
        "등록되지 않은 기기입니다. 먼저 기기를 등록해주세요.",
        HttpStatus.NOT_FOUND
      );
    }

    const user = await this.usersService.findById(userId);

    return {
      success: true,
      data: {
        userId: user.id,
        deviceId: user.device_id,
        nickname: user.nickname,
        email: user.email,
        phone: user.phone,
        age: user.age,
        gender: user.gender,
        isVerified: user.is_verified,
        diseases: user.diseases || [],
        createdAt: user.created_at,
        lastActiveAt: user.last_active_at,
      },
    };
  }

  /**
   * 사용자 프로필 업데이트
   * PATCH /api/users/me
   */
  @Patch("me")
  async updateProfile(
    @Headers("x-device-id") deviceId: string,
    @Body()
    body: {
      nickname?: string;
      diseases?: string[];
      age?: number;
      gender?: string;
    }
  ) {
    if (!deviceId) {
      throw new HttpException("기기 ID가 필요합니다.", HttpStatus.BAD_REQUEST);
    }

    const userId = await this.usersService.getUserIdByDeviceId(deviceId);

    if (!userId) {
      throw new HttpException(
        "등록되지 않은 기기입니다.",
        HttpStatus.NOT_FOUND
      );
    }

    const updatedUser = await this.usersService.updateProfile(userId, body);

    return {
      success: true,
      data: {
        userId: updatedUser.id,
        nickname: updatedUser.nickname,
        diseases: updatedUser.diseases,
      },
      message: "프로필이 업데이트되었습니다.",
    };
  }

  /**
   * 분석 히스토리 조회
   * GET /api/users/history
   */
  @Get("history")
  async getHistory(
    @Headers("x-device-id") deviceId: string,
    @Query("limit") limit?: string,
    @Query("offset") offset?: string
  ) {
    if (!deviceId) {
      throw new HttpException("기기 ID가 필요합니다.", HttpStatus.BAD_REQUEST);
    }

    const userId = await this.usersService.getUserIdByDeviceId(deviceId);

    if (!userId) {
      throw new HttpException(
        "등록되지 않은 기기입니다.",
        HttpStatus.NOT_FOUND
      );
    }

    const history = await this.usersService.getAnalysisHistory(
      userId,
      limit ? parseInt(limit, 10) : 20,
      offset ? parseInt(offset, 10) : 0
    );

    return {
      success: true,
      data: history,
    };
  }

  /**
   * 약물 기록 조회
   * GET /api/users/medicines
   */
  @Get("medicines")
  async getMedicines(
    @Headers("x-device-id") deviceId: string,
    @Query("activeOnly") activeOnly?: string
  ) {
    if (!deviceId) {
      throw new HttpException("기기 ID가 필요합니다.", HttpStatus.BAD_REQUEST);
    }

    const userId = await this.usersService.getUserIdByDeviceId(deviceId);

    if (!userId) {
      throw new HttpException(
        "등록되지 않은 기기입니다.",
        HttpStatus.NOT_FOUND
      );
    }

    const medicines = await this.usersService.getMedicineRecords(
      userId,
      activeOnly !== "false"
    );

    return {
      success: true,
      data: medicines,
    };
  }

  /**
   * 내 데이터 전체 삭제
   * DELETE /api/users/me
   *
   * Google Play 사용자 데이터 정책이 요구하는 인앱 삭제 경로. 회원가입이 없는 앱이라
   * "계정 삭제" = 기기 ID 에 연결된 서버 데이터 전부 삭제다.
   * 등록되지 않은 기기여도 성공으로 응답한다(멱등 — 지울 것이 없는 것도 삭제 완료다).
   */
  @Delete("me")
  async deleteMyData(@Headers("x-device-id") deviceId: string) {
    if (!deviceId) {
      throw new HttpException("기기 ID가 필요합니다.", HttpStatus.BAD_REQUEST);
    }

    try {
      const result = await this.usersService.deleteAllUserData(deviceId);

      // 일부 테이블 삭제가 실패했다면 성공이라고 답하지 않는다 —
      // 사용자에게 "지웠다"고 하고 데이터가 남는 것이 최악이다.
      if (result.failures.length > 0) {
        throw new HttpException(
          {
            success: false,
            message:
              "일부 데이터를 삭제하지 못했습니다. 잠시 후 다시 시도하거나 문의해 주세요.",
            failures: result.failures.map((f) => f.table),
          },
          HttpStatus.INTERNAL_SERVER_ERROR
        );
      }

      return {
        success: true,
        data: { clearedTables: result.tablesCleared },
        message: "모든 데이터가 삭제되었습니다.",
      };
    } catch (error) {
      if (error instanceof HttpException) throw error;
      throw new HttpException(
        "데이터 삭제 중 오류가 발생했습니다.",
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  /**
   * AI 생성 결과 신고
   * POST /api/users/report-content
   *
   * Google Play 생성형 AI 정책이 요구하는 인앱 신고 수단.
   * 테이블 생성: backend/migrations/20260819_create_content_reports.sql
   */
  @Post("report-content")
  async reportContent(
    @Headers("x-device-id") deviceId: string,
    @Body()
    body: {
      targetType?: string;
      targetId?: string;
      reason?: string;
      detail?: string;
      contentSnapshot?: string;
    }
  ) {
    if (!deviceId) {
      throw new HttpException("기기 ID가 필요합니다.", HttpStatus.BAD_REQUEST);
    }

    const VALID_TARGETS = ["food", "medicine"];
    const VALID_REASONS = ["inaccurate", "harmful", "offensive", "other"];

    const targetType = body?.targetType ?? "";
    const reason = body?.reason ?? "";

    if (!VALID_TARGETS.includes(targetType)) {
      throw new HttpException(
        "신고 대상이 올바르지 않습니다.",
        HttpStatus.BAD_REQUEST
      );
    }
    if (!VALID_REASONS.includes(reason)) {
      throw new HttpException(
        "신고 사유가 올바르지 않습니다.",
        HttpStatus.BAD_REQUEST
      );
    }

    try {
      const report = await this.usersService.createContentReport({
        deviceId,
        targetType,
        targetId: body?.targetId,
        reason,
        detail: body?.detail,
        contentSnapshot: body?.contentSnapshot,
      });

      return {
        success: true,
        data: report,
        message: "신고가 접수되었습니다. 확인 후 조치하겠습니다.",
      };
    } catch {
      throw new HttpException(
        "신고 접수 중 오류가 발생했습니다.",
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }
}
