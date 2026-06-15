import { Module } from "@nestjs/common";
import { AdminController } from "./admin.controller";
import { AdminService } from "./admin.service";
import { AdminGuard } from "./admin.guard";
import { SupabaseModule } from "../supabase/supabase.module";
import { UsersModule } from "../users/users.module";
import { StatsModule } from "../stats/stats.module";

@Module({
  imports: [SupabaseModule, UsersModule, StatsModule],
  controllers: [AdminController],
  providers: [AdminService, AdminGuard],
  exports: [AdminService],
})
export class AdminModule {}
