import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 90_000,
  use: {
    baseURL: "http://localhost:5462/",
    launchOptions: { args: ["--use-mock-keychain", "--password-store=basic"] },
  },
  webServer: {
    command: "npm run build && npm run preview",
    url: "http://localhost:5462/",
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
