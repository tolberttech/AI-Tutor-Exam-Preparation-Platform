/** Keep equal to maxWorkers in vitest.config.ts */
export const WORKERS = 3;
export const baseUrl = process.env.TEST_DATABASE_URL ?? "postgresql://postgres@localhost:5433/exampath_test";
export const workerUrl = (n: number) => {
  const u = new URL(baseUrl);
  u.pathname += `_w${n}`;
  return u.toString();
};
