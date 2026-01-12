import { Controller, Post, Body } from "@nestjs/common";
import { AuthService } from "./auth.service";

@Controller("auth")
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post("login/social")
  async loginSocial(
    @Body() body: { provider: string; token: string; deviceId: string }
  ) {
    return this.authService.loginSocial(
      body.provider,
      body.token,
      body.deviceId
    );
  }
}
