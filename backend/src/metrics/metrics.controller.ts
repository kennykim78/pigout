import {
  Body,
  Controller,
  HttpCode,
  Post,
  UsePipes,
  ValidationPipe,
} from "@nestjs/common";
import { SupabaseService } from "../supabase/supabase.service";
import { AdImpressionDto } from "./dto/ad-impression.dto";

/**
 * PUBLIC 메트릭 수집 컨트롤러.
 *
 * 주의:
 *   - 이 컨트롤러는 AdminGuard를 적용하지 않는다(공개 엔드포인트).
 *   - 앱(클라이언트)이 광고 노출을 1건씩 보고하는 용도.
 *   - 전역 ValidationPipe가 없으므로 컨트롤러 레벨에서 ValidationPipe를 적용한다.
 *   - whitelist:true로 알 수 없는 필드를 제거하고, 검증 실패 시 400을 반환한다.
 *
 * TODO(future): 남용 방지를 위한 하드 rate-limit 추가(현재는 미적용).
 */
@Controller("metrics")
@UsePipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: false,
    transform: true,
  }),
)
export class MetricsController {
  constructor(private readonly supabaseService: SupabaseService) {}

  @Post("ad-impression")
  @HttpCode(200)
  async reportAdImpression(@Body() dto: AdImpressionDto): Promise<{ ok: true }> {
    const clientTs =
      typeof dto.ts === "number" && Number.isFinite(dto.ts)
        ? new Date(dto.ts).toISOString()
        : null;

    try {
      const supabase = this.supabaseService.getClient();
      const { error } = await supabase.from("ad_impression_log").insert([
        {
          device_id: dto.deviceId,
          ad_type: dto.adType,
          client_ts: clientTs,
        },
      ]);
      if (error) {
        console.warn("[Metrics] ad-impression insert 실패:", error.message);
      }
    } catch (err) {
      // 메트릭 적재 실패는 클라이언트 흐름을 막지 않는다.
      console.warn(
        "[Metrics] ad-impression 예외:",
        (err as Error)?.message,
      );
    }

    return { ok: true };
  }
}
