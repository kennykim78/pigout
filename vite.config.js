import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  css: {
    devSourcemap: true,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          // 라이브러리 벤더 청크
          "vendor-ui": [
            "@mui/material",
            "@mui/icons-material",
            "@emotion/react",
            "@emotion/styled",
          ],
          "vendor-charts": ["recharts", "chart.js", "react-chartjs-2"],
          "vendor-utils": [
            "axios",
            "zustand",
            "react-router-dom",
            "react-query",
          ],
          "vendor-canvas": ["html2canvas"],

          // 페이지 벤더 청크 (큰 라이브러리)
          "page-food": ["src/pages/Food.jsx", "src/pages/FoodConfirm.jsx"],
          "page-medicine": [
            "src/pages/Medicine.jsx",
            "src/pages/MedicineQuickResult.jsx",
            "src/pages/MedicineAnalysis.jsx",
            "src/pages/MedicineAdd.jsx",
          ],

          // 유틸/공통 청크
          utils: ["src/utils"],
          hooks: ["src/hooks"],
        },
      },
    },
    // 500KB 이상 청크 경고 비활성화 (수동 청크 분리로 해결)
    chunkSizeWarningLimit: 1000,
  },
});
