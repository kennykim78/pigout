/**
 * 앱(Android) 번들 전용 빌드.
 *
 * 관리자 콘솔(`/admin/*`)은 운영자용 웹 화면이므로 소비자 APK 에 들어가면 안 된다.
 * - Play Console "앱 액세스 권한"에서 로그인이 걸린 영역을 신고해야 하는 상황을 만들고,
 *   그러면 심사자에게 전체 사용자의 건강정보를 열람하는 계정을 넘겨야 한다.
 * - 사용자 건강정보 관리 화면이 배포 APK 안에 존재하는 것 자체가 불필요한 노출이다.
 *
 * BUILD_TARGET=app 이면 vite.config.js 가 __ADMIN_ENABLED__ 를 false 로 치환하고,
 * App.jsx 의 admin dynamic import 가 죽은 코드가 되어 Rollup 이 청크째 제거한다.
 *
 * 웹(Vercel) 배포는 기존 `npm run build` 그대로 — 관리자 콘솔이 포함된다.
 */
import { spawnSync } from "node:child_process";

const result = spawnSync("npx", ["vite", "build"], {
  stdio: "inherit",
  env: { ...process.env, BUILD_TARGET: "app" },
  shell: process.platform === "win32",
});

process.exit(result.status ?? 1);
