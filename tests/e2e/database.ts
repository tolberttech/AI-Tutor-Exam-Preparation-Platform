import "dotenv/config";

/** Same server as development, always a separate database. */
export const E2E_DATABASE_URL = process.env.E2E_DATABASE_URL ?? (() => {
  const url = new URL(process.env.DATABASE_URL ?? "postgresql://postgres@localhost:5432/exampath");
  url.pathname = "/exampath_e2e";
  return url.toString();
})();
