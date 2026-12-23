import { workerUrl } from "./config";

process.env.DATABASE_URL = workerUrl(Number(process.env.VITEST_POOL_ID ?? 1));
