import { Module } from "@nestjs/common";
import { MetricsController } from "./metrics.controller";
import { SupabaseModule } from "../supabase/supabase.module";

/**
 * PUBLIC 메트릭 모듈 (AdminGuard 미적용).
 * 광고 노출 등 클라이언트 보고용 공개 엔드포인트를 제공한다.
 */
@Module({
  imports: [SupabaseModule],
  controllers: [MetricsController],
})
export class MetricsModule {}
