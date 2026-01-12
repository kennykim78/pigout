import { Injectable, BadRequestException } from "@nestjs/common";
import { UsersService } from "../users/users.service";

@Injectable()
export class AuthService {
  constructor(private readonly usersService: UsersService) {}

  /**
   * 소셜 로그인 처리
   * @param provider 'kakao' | 'naver' | 'google'
   * @param token Access Token from Frontend SDK
   * @param deviceId Current Device ID (for account linking)
   */
  async loginSocial(provider: string, token: string, deviceId: string) {
    // 1. 소셜 토큰 검증 및 프로필 획득
    const socialProfile = await this.validateSocialToken(provider, token);

    // 2. 사용자 조회 또는 생성 (계정 승격 포함)
    const user = await this.usersService.findOrCreateSocialUser(
      socialProfile,
      deviceId,
      provider
    );

    return {
      success: true,
      user,
      // token: 'jwt-token-placeholder', // 추후 JWT 도입 시 사용
    };
  }

  /**
   * 소셜 토큰 검증 (Mocking)
   * 실제 운영 시에는 각 소셜 플랫폼의 API를 호출하여 토큰 유효성을 검사하고 사용자 정보를 가져와야 함.
   */
  private async validateSocialToken(provider: string, token: string) {
    if (!token) {
      throw new BadRequestException("Token restriction: Token is missing");
    }

    console.log(`[Auth] Validating ${provider} token: ${token}`);

    // Mock Profile Data
    // 토큰의 일부를 사용하여 고유하지 않지만 테스트 가능한 ID 생성
    const mockIdSuffix = token.length > 5 ? token.substring(0, 5) : "12345";

    return {
      socialId: `${provider}_${mockIdSuffix}`,
      email: `${provider}_${mockIdSuffix}@example.com`,
      nickname: `${provider} User ${mockIdSuffix}`,
      profileImage: null,
    };
  }
}
