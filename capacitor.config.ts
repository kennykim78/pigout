import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.kennykim78.pigoutapp",
  appName: "pigout-app",
  webDir: "dist",
  server: {
    androidScheme: "https",
    hostname: "localhost",
    url: "https://pigout.vercel.app",
    cleartext: true
  },
  android: {
    allowMixedContent: true,
    webContentsDebuggingEnabled: true,
  },
};

export default config;
