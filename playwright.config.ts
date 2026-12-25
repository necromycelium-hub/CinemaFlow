import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  use: {
    baseURL: "http://127.0.0.1:3128",
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
    viewport: { width:390, height:844 }, hasTouch: true,
  },
  webServer: {
    command: "npm run start -- -H 127.0.0.1 -p 3128",
    url: "http://127.0.0.1:3128",
    timeout: 60000,
  },
  workers: 1,
});
