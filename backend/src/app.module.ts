import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { FoodModule } from "./food/food.module";
import { SupabaseModule } from "./supabase/supabase.module";
import { AiModule } from "./ai/ai.module";
import { MedicineModule } from "./medicine/medicine.module";
import { OpenDataModule } from "./opendata/opendata.module";
import { UsersModule } from "./users/users.module";
import { ImageModule } from "./image/image.module";
import { AdminModule } from "./admin/admin.module";
import { HealthModule } from "./health/health.module";
import { MetricsModule } from "./metrics/metrics.module";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ".env",
    }),
    SupabaseModule,
    OpenDataModule,
    UsersModule,
    FoodModule,
    AiModule,
    MedicineModule,
    ImageModule,
    AdminModule, // 관리자 API
    HealthModule, // Cloud Run 헬스 체크 (GET /api/health)
    MetricsModule, // PUBLIC 메트릭 수집 (광고 노출 등, 가드 없음)
  ],
})
export class AppModule {}
