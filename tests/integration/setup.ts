import { execFileSync } from "node:child_process";
import { PrismaPg } from "@prisma/adapter-pg";
import { seedReference } from "../../prisma/reference";
import { PrismaClient } from "../../src/generated/prisma/client";

/** Runs against a dedicated database, never the development one. */
export default async function setup() {
  const url = process.env.TEST_DATABASE_URL ?? "postgresql://postgres@localhost:5433/exampath_test";
  if (!/test/.test(new URL(url).pathname)) throw new Error("TEST_DATABASE_URL must name a database containing “test”");
  execFileSync("npx", ["prisma", "migrate", "deploy"], { env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" });
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  await seedReference(db);
  await db.$disconnect();
}
