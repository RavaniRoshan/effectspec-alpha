import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 30_000,
  fullyParallel: false,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:4321",
    headless: true,
    viewport: { width: 1280, height: 900 },
  },
  webServer: {
    command:
      "npm run preview --workspace @effectspec/dashboard -- --port 4321 --strictPort",
    url: "http://127.0.0.1:4321",
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
