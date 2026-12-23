import { execSync } from "node:child_process";
import { Client } from "pg";
import { E2E_DATABASE_URL } from "./database";

const url = new URL(E2E_DATABASE_URL);
const name = url.pathname.slice(1);
if (!name.endsWith("_e2e")) throw new Error(`Refusing to rebuild "${name}": the browser-test database name must end in _e2e.`);
url.pathname = "/postgres";
const admin = new Client({ connectionString: url.toString() });
await admin.connect();
await admin.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
await admin.query(`CREATE DATABASE "${name}"`);
await admin.end();
const env = { ...process.env, DATABASE_URL: E2E_DATABASE_URL };
execSync("npx prisma migrate deploy", { env, stdio: "inherit" });
execSync("npx tsx --conditions=react-server prisma/seed-demo.ts", { env, stdio: "inherit" });
