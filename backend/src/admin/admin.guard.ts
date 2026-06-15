import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
  UnauthorizedException,
} from "@nestjs/common";
import { timingSafeEqual } from "crypto";
import type { Request } from "express";

/**
 * 어드민 단일 키 인증 가드.
 * - `process.env.ADMIN_AUTH_KEY` 미설정/빈값 → fail-closed (어드민 비활성, 401).
 * - 요청 헤더 `x-admin-key` 가 키와 일치해야 통과. 누락/불일치 → 401.
 * - 비교는 타이밍 공격 방지를 위해 constant-time(`crypto.timingSafeEqual`).
 */
@Injectable()
export class AdminGuard implements CanActivate {
  private readonly logger = new Logger(AdminGuard.name);
  private warnedMissingKey = false;

  canActivate(context: ExecutionContext): boolean {
    const configuredKey = process.env.ADMIN_AUTH_KEY;

    // fail-closed: 키가 설정되지 않았으면 어드민 전체를 차단한다.
    if (!configuredKey) {
      if (!this.warnedMissingKey) {
        this.logger.warn(
          "ADMIN_AUTH_KEY가 설정되지 않아 어드민 API가 비활성화되었습니다(fail-closed).",
        );
        this.warnedMissingKey = true;
      }
      throw new UnauthorizedException("관리자 인증이 비활성화되어 있습니다.");
    }

    const request = context.switchToHttp().getRequest<Request>();
    const headerValue = request.headers["x-admin-key"];
    const providedKey = Array.isArray(headerValue)
      ? headerValue[0]
      : headerValue;

    if (!providedKey) {
      throw new UnauthorizedException("관리자 키가 필요합니다.");
    }

    if (!this.safeCompare(providedKey, configuredKey)) {
      throw new UnauthorizedException("관리자 키가 올바르지 않습니다.");
    }

    return true;
  }

  /** 길이 우선 확인 후 constant-time 비교. */
  private safeCompare(a: string, b: string): boolean {
    const bufA = Buffer.from(a, "utf8");
    const bufB = Buffer.from(b, "utf8");
    if (bufA.length !== bufB.length) {
      return false;
    }
    return timingSafeEqual(bufA, bufB);
  }
}
