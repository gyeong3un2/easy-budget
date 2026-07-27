import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { copyFileSync } from "node:fs";
import { resolve } from "node:path";

// GitHub Pages 프로젝트 사이트는 /<repo>/ 하위에서 서빙됨.
// 배포 시 BASE_PATH=/simple-budget/ 처럼 지정(로컬 dev/preview는 "/").
const base = process.env.BASE_PATH || "/";

// 정적 호스팅에서 딥링크 새로고침 404 방지: index.html을 404.html로 복사.
// (GitHub Pages가 없는 경로 요청에 404.html을 주면, 그게 곧 앱이라 BrowserRouter가 경로를 처리)
const spa404 = {
  name: "spa-404-fallback",
  closeBundle() {
    const dir = resolve(__dirname, "dist");
    copyFileSync(resolve(dir, "index.html"), resolve(dir, "404.html"));
  },
};

export default defineConfig({
  base,
  server: { port: 5171, strictPort: true },
  plugins: [
    react(),
    spa404,
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["apple-touch-icon-180x180.png", "favicon.ico"],
      manifest: {
        name: "Simple Budget",
        short_name: "가계부",
        description: "간단 가계부",
        lang: "ko",
        theme_color: "#378add",
        background_color: "#ffffff",
        display: "standalone",
        orientation: "portrait",
        start_url: base,
        scope: base,
        icons: [
          { src: "pwa-64x64.png", sizes: "64x64", type: "image/png" },
          { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
          { src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
          { src: "maskable-icon-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
    }),
  ],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./tests/setup.ts"],
  },
});
