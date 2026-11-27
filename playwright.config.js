// Playwright end-to-end tests: they open the real site in a browser
// and use it like a visitor would. Run with: npm run test:e2e
import { defineConfig, devices } from "@playwright/test";

const PORT = 4173;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "on-first-retry",
    // Optional: point to an installed Chrome instead of Playwright's browser
    ...(process.env.CHROME_PATH && { launchOptions: { executablePath: process.env.CHROME_PATH } }),
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], locale: "es-MX" } },
    { name: "mobile", use: { ...devices["Pixel 7"], locale: "es-MX" } },
  ],
  webServer: {
    command: `npx serve . -l ${PORT}`,
    port: PORT,
    reuseExistingServer: !process.env.CI,
  },
});
