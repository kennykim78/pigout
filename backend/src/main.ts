import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import { SafeExceptionFilter } from "./utils/safe-exception.filter";

// 처리 안 된 예외·거부는 message/stack 만 기록하고, Node 기본 동작처럼 종료한다.
for (const event of ["uncaughtException", "unhandledRejection"] as const) {
  process.on(event, (reason: any) => {
    console.error(
      `[FATAL] ${event}:`,
      typeof reason?.stack === "string"
        ? reason.stack
        : `non-Error (${typeof reason})`,
    );
    process.exit(1);
  });
}

async function bootstrap() {
  try {
    console.log("[BOOT] Starting Nest application bootstrap...");
    const app = await NestFactory.create(AppModule, {
      logger: ["error", "warn", "log"],
      bodyParser: true,
    });
    console.log("[BOOT] NestFactory.create completed");

    // 🔥 Request body 크기 제한 (이미지 업로드 대응)
    // AI 분석용 압축 이미지: ~50KB (최대 200KB까지 여유)
    app.use(require("express").json({ limit: "500kb" }));
    app.use(require("express").urlencoded({ limit: "500kb", extended: true }));
    console.log("[BOOT] Body parser limits set to 500kb");

    // CORS 설정 - 여러 환경 지원
    const stripTrailingSlash = (value: string) => value.replace(/\/+$/, "");

    const allowedOrigins = [
      // Capacitor 안드로이드 앱. capacitor.config.ts 가 androidScheme "https" +
      // hostname "localhost" 이므로 WebView 의 Origin 은 정확히 "https://localhost".
      // 원격 URL 로드를 제거한 뒤로 실제 앱 트래픽이 전부 이 오리진으로 온다 —
      // 빠지면 앱의 모든 API 호출이 CORS 로 차단된다.
      "https://localhost",
      "http://localhost",
      "capacitor://localhost",
      // 로컬 개발
      "http://localhost:5173",
      "http://localhost:3000",
      "http://192.168.0.4:5173",
      process.env.FRONTEND_URL,
    ]
      .filter((o): o is string => Boolean(o))
      .map(stripTrailingSlash);

    // 프리뷰 배포용 vercel.app 서브도메인만 허용. 예전의 origin.includes(".vercel.app")
    // 는 "https://evil.com/.vercel.app" 같은 문자열에도 걸렸다.
    const VERCEL_PREVIEW = /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.vercel\.app$/i;

    app.enableCors({
      origin: (origin, callback) => {
        // Allow requests with no origin (like mobile apps or curl)
        if (!origin) return callback(null, true);
        const normalized = stripTrailingSlash(origin);
        // 이전에는 startsWith 로 비교해 "https://localhost.evil.com" 이 통과했다 → 정확 일치.
        if (allowedOrigins.includes(normalized)) {
          return callback(null, true);
        }
        if (VERCEL_PREVIEW.test(normalized)) {
          return callback(null, true);
        }
        callback(null, false);
      },
      credentials: true,
    });
    console.log("[BOOT] CORS enabled");

    // 처리 안 된 오류는 message/stack 만 기록 (객체째 로깅 금지)
    app.useGlobalFilters(new SafeExceptionFilter(app.getHttpAdapter()));

    app.setGlobalPrefix("api");
    console.log("[BOOT] Global prefix set to /api");

    const port = parseInt(process.env.PORT || "3001", 10);
    console.log(`[BOOT] Attempting to listen on port ${port} ...`);
    await app.listen(port, "0.0.0.0");
    console.log("[BOOT] app.listen resolved");

    console.log(`✅ Server successfully started`);
    console.log(`🚀 Application is running on: http://localhost:${port}`);
    console.log(`📡 API endpoints: http://localhost:${port}/api`);
  } catch (error) {
    console.error("❌ Failed to start server:", (error as any)?.stack);
    throw error;
  }
}

bootstrap().catch((err) => {
  console.error("💥 Bootstrap fatal error:", (err as any)?.stack);
  process.exit(1);
});
