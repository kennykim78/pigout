import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vite.dev/config/
// 관리자 콘솔 포함 여부. `npm run build:app`(BUILD_TARGET=app) 일 때만 제외한다.
// 아래 define 으로 App.jsx 의 __ADMIN_ENABLED__ 가 리터럴로 치환되고,
// false 가 되면 admin dynamic import 가 죽은 코드가 되어 청크째 사라진다.
const ADMIN_ENABLED = process.env.BUILD_TARGET !== "app";

export default defineConfig(({ command }) => ({
  plugins: [react()],
  define: {
    __ADMIN_ENABLED__: JSON.stringify(ADMIN_ENABLED),
  },
  css: {
    devSourcemap: true,
  },
  // 릴리스 번들에서 디버그 로그를 제거한다.
  // 남겨두면 사용자 기기·프로필·요청 URL 같은 값이 그대로 콘솔에 찍히고,
  // 안드로이드에서는 개발자 도구/버그리포트로 새어나간다.
  // console.error / console.warn 은 장애 진단에 필요하므로 그대로 둔다.
  // (config 평가 시점의 process.env.NODE_ENV 는 신뢰할 수 없어 command 로 판별)
  esbuild: {
    pure:
      command === "build"
        ? ["console.log", "console.debug", "console.info"]
        : [],
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          // 라이브러리 벤더 청크
          "vendor-charts": ["recharts"],
          "vendor-utils": [
            "axios",
            "zustand",
            "react-router-dom",
          ],
          "vendor-canvas": ["html2canvas"],

          // 페이지 청크 (큰 페이지 분리)
          "page-food": [
            "src/pages/FoodConfirm.jsx",
            "src/pages/FoodQuickResult.jsx",
          ],
          "page-medicine": [
            "src/pages/Medicine.jsx",
            "src/pages/MedicineQuickResult.jsx",
            "src/pages/MedicineAnalysis.jsx",
            "src/pages/MedicineAdd.jsx",
          ],
        },
      },
    },
    // 500KB 이상 청크 경고 비활성화 (수동 청크 분리로 해결)
    chunkSizeWarningLimit: 1000,
  },
}));
