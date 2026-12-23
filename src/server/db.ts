import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const create = () => new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL, max: Number(process.env.DATABASE_POOL_MAX ?? 10) }) });

const globalStore = globalThis as unknown as { db?: ReturnType<typeof create> };
export const db = globalStore.db ?? create();
if (process.env.NODE_ENV !== "production") globalStore.db = db;
