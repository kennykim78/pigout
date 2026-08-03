import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.checkyak.app.official",
  appName: "체크약(CheckYak)",
  webDir: "dist",
  server: {
    androidScheme: "https",
    hostname: "localhost",
    url: "https://pigout.vercel.app",
    cleartext: true
  },
  android: {
    allowMixedContent: true,
    webContentsDebuggingEnabled: false,
  },
};

export default config;
