import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.ts",
  workers: 1,
  timeout: 45000,
  use: {
    baseURL: "http://127.0.0.1:5178/kahani-sesason-7/",
    browserName: process.env.WEBKIT ? "webkit" : "chromium",
    ...(process.env.WEBKIT ? { isMobile: true, hasTouch: true } : {}),
    channel:
      !process.env.WEBKIT && process.platform === "win32"
        ? process.env.EDGE
          ? "msedge"
          : "chrome"
        : undefined,
  },
  webServer: {
    command: "node tests/server.mjs",
    url: "http://127.0.0.1:5178/kahani-sesason-7/",
    timeout: 60000,
  },
});
