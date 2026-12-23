import { execFileSync } from "node:child_process";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import { seedReference } from "../../prisma/reference";
import { PrismaClient } from "../../src/generated/prisma/client";
import { baseUrl, WORKERS, workerUrl } from "./config";

const nameOf = (url: string) => new URL(url).pathname.slice(1);

/** Migrates and seeds one template database, then gives every worker a fresh copy. Never touches the development database. */
export default async function setup() {
  if (!/^\w*test\w*$/.test(nameOf(baseUrl))) throw new Error("TEST_DATABASE_URL must name a database containing “test”");
  execFileSync("npx", ["prisma", "migrate", "deploy"], { env: { ...process.env, DATABASE_URL: baseUrl }, stdio: "pipe" });
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: baseUrl }) });
  await seedReference(db);
  await db.$disconnect();
  const admin = new pg.Client({ connectionString: Object.assign(new URL(baseUrl), { pathname: "/postgres" }).toString() });
  await admin.connect();
  for (let n = 1; n <= WORKERS; n++) {
    await admin.query(`DROP DATABASE IF EXISTS "${nameOf(workerUrl(n))}" WITH (FORCE)`);
    await admin.query(`CREATE DATABASE "${nameOf(workerUrl(n))}" TEMPLATE "${nameOf(baseUrl)}"`);
  }
  await admin.end();
}
