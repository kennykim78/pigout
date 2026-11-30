import {
  ArgumentsHost,
  HttpServer,
  HttpStatus,
  IntrinsicException,
  Logger,
} from "@nestjs/common";
import { AbstractHttpAdapter, BaseExceptionFilter } from "@nestjs/core";

/**
 * Nest 기본 필터는 컨트롤러 밖으로 나간 오류를 객체째 로깅한다
 * (axios 의 요청 본문·?key=, Supabase 의 details, body-parser 의 원문 body).
 * message/stack 만 기록하고 응답 형식은 기본 필터와 같게 유지한다.
 * HttpException 은 기본 구현(super.catch)이 로깅 없이 처리한다.
 */
export class SafeExceptionFilter extends BaseExceptionFilter {
  private readonly safeLogger = new Logger("ExceptionsHandler");

  handleUnknownError(
    exception: any,
    host: ArgumentsHost,
    applicationRef: AbstractHttpAdapter | HttpServer,
  ): void {
    const body = this.isHttpError(exception)
      ? { statusCode: exception.statusCode, message: exception.message }
      : {
          statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
          message: "Internal server error",
        };
    const adapter = applicationRef as AbstractHttpAdapter;
    const response = host.getArgByIndex(1);
    if (!adapter.isHeadersSent(response)) {
      adapter.reply(response, body, body.statusCode);
    } else {
      adapter.end(response);
    }

    if (exception instanceof IntrinsicException) return;
    const message =
      typeof exception?.message === "string"
        ? exception.message
        : `Non-Error exception (${typeof exception})`;
    if (typeof exception?.stack === "string") {
      this.safeLogger.error(message, exception.stack);
    } else {
      this.safeLogger.error(message);
    }
  }
}
