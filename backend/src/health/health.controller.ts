import { Controller, Get } from "@nestjs/common";

/**
 * Liveness/readiness endpoint for Cloud Run startup probes.
 * Resolves to GET /api/health via the global "api" prefix (main.ts).
 * Must stay dependency-free (no DB/Gemini/Supabase) so it responds fast
 * during cold starts and never fails the probe on a downstream outage.
 */
@Controller("health")
export class HealthController {
  @Get()
  check() {
    return { status: "ok" };
  }
}
