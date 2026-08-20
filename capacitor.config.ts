import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.checkyak.app.official",
  appName: "체크약(CheckYak)",
  webDir: "dist",
  server: {
    // 원격 URL 로드(`url`)를 제거했다. 이전에는 `https://pigout.vercel.app`을 띄워
    // 번들된 dist/ 가 통째로 무시됐고, 심사자에게는 CheckYak 앱이 pigout 도메인을
    // 여는 것으로 보였다(정지 사유와 같은 범주). 또한 심사 후 내용이 바뀔 수 있는
    // 웹뷰 래퍼로 분류될 여지가 있었다.
    // 이제 앱은 `https://localhost` 오리진으로 번들 자산을 직접 로드한다.
    // → 백엔드 CORS 허용 목록에 `https://localhost` 가 반드시 있어야 한다
    //   (backend/src/main.ts 참고).
    androidScheme: "https",
    hostname: "localhost",
    cleartext: true
  },
  android: {
    allowMixedContent: true,
    webContentsDebuggingEnabled: false,
  },
};

export default config;
