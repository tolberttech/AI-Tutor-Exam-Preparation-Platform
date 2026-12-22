import path from "node:path";
import { defineConfig } from "vitest/config";

const alias = { "@": path.resolve("src"), "server-only": path.resolve("tests/empty.ts") };

export default defineConfig({
  test: {
    projects: [
      { resolve: { alias }, test: { name: "unit", include: ["tests/unit/**/*.test.{ts,tsx}"] } },
      {
        resolve: { alias },
        test: {
          name: "integration", include: ["tests/integration/**/*.test.ts"], globalSetup: "tests/integration/setup.ts", setupFiles: "tests/integration/worker.ts", maxWorkers: 3, testTimeout: 30_000,
          env: { AI_PROVIDER: "mock", EMBEDDING_PROVIDER: "none", STORAGE_DRIVER: "local", STORAGE_LOCAL_DIR: "./.storage/test", APP_URL: "http://localhost:3000", BETTER_AUTH_SECRET: "test-secret-test-secret-test-secret", DEMO_MODE: "true" },
        },
      },
    ],
  },
});
