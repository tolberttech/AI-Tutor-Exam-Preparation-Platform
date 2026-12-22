import { defineConfig, devices } from "@playwright/test";
import { E2E_DATABASE_URL } from "./tests/e2e/database";

const PORT = 3100;
/** Runs against the production build, with its own database that is rebuilt each time. Run `npm run build` first. */
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  workers: 4,
  timeout: 40_000,
  expect: { timeout: 8_000 },
  reporter: "list",
  use: { baseURL: `http://localhost:${PORT}`, ...devices["Desktop Chrome"], trace: "retain-on-failure" },
  webServer: {
    command: `tsx tests/e2e/prepare.ts && next start -p ${PORT}`,
    url: `http://localhost:${PORT}/api/health`,
    timeout: 120_000,
    env: {
      DATABASE_URL: E2E_DATABASE_URL, APP_URL: `http://localhost:${PORT}`, BETTER_AUTH_SECRET: "e2e-secret-e2e-secret-e2e-secret-e2e", DEMO_MODE: "true", AI_PROVIDER: "mock", EMBEDDING_PROVIDER: "none",
      STORAGE_DRIVER: "local", STORAGE_LOCAL_DIR: "./.storage/e2e", DISABLE_AUTH_RATE_LIMIT: "true", MANUAL_PAYMENT_INSTRUCTIONS: "Test only: no real account.", SMTP_URL: "", STRIPE_SECRET_KEY: "", PAYSTACK_SECRET_KEY: "", FLUTTERWAVE_SECRET_KEY: "", MTN_MOMO_SUBSCRIPTION_KEY: "",
    },
  },
});
