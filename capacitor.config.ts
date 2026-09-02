import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "kr.co.wemeet.medieat",
  appName: "메디잇(MediEat)",
  webDir: "dist",
  server: {
    // 원격 URL 로드(`url`)를 제거했다. 이전에는 `https://pigout.vercel.app`을 띄워
    // 번들된 dist/ 가 통째로 무시됐고, 심사자에게는 MediEat 앱이 pigout 도메인을
    // 여는 것으로 보였다(정지 사유와 같은 범주). 또한 심사 후 내용이 바뀔 수 있는
    // 웹뷰 래퍼로 분류될 여지가 있었다.
    // 이제 앱은 `https://localhost` 오리진으로 번들 자산을 직접 로드한다.
    // → 백엔드 CORS 허용 목록에 `https://localhost` 가 반드시 있어야 한다
    //   (backend/src/main.ts 참고).
    //
    // cleartext(평문 HTTP) 는 제거했다. 앱은 https://localhost 오리진으로 번들
    // 자산을 로드하고 API 도 전부 HTTPS 이므로 쓰이지 않는데, 켜두면 병합된
    // 매니페스트에 usesCleartextTraffic="true" 가 남아 Play 사전 출시 보고서에서
    // "안전하지 않은 네트워크 통신" 경고로 잡힌다.
    androidScheme: "https",
    hostname: "localhost",
  },
  android: {
    // allowMixedContent 도 같은 이유로 제거. HTTPS 페이지가 HTTP 하위 리소스를
    // 불러올 일이 없다.
    webContentsDebuggingEnabled: false,
  },
};

export default config;
