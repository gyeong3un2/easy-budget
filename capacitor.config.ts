import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.simplebudget.app",
  appName: "간편가계부",
  webDir: "dist",
  plugins: {
    // 스플래시(런치 이미지)를 잠깐 붙잡아 보여준다. 없으면 순식간에 사라져 안 보임.
    SplashScreen: {
      launchShowDuration: 1600,
      launchAutoHide: true,
      launchFadeOutDuration: 300,
      showSpinner: false,
    },
  },
};

export default config;
