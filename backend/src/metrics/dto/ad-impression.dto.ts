import { IsIn, IsInt, IsNotEmpty, IsOptional, IsString } from "class-validator";

/**
 * 허용되는 광고 타입 (작은 enum).
 * 새 타입이 필요하면 여기에 추가한다.
 */
export const AD_TYPES = ["banner", "rewarded_interstitial", "interstitial"] as const;
export type AdType = (typeof AD_TYPES)[number];

/**
 * POST /metrics/ad-impression 요청 바디.
 * whitelist:true 검증을 통해 알 수 없는 필드는 제거된다.
 */
export class AdImpressionDto {
  @IsString()
  @IsNotEmpty()
  deviceId: string;

  @IsString()
  @IsIn(AD_TYPES)
  adType: AdType;

  /** 클라이언트 epoch ms (선택). client_ts로 변환된다. */
  @IsOptional()
  @IsInt()
  ts?: number;
}
