import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { seedReference } from "./reference";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
await seedReference(db);
console.log("Reference data ready: countries, boards, levels, subjects, plans.");
await db.$disconnect();
