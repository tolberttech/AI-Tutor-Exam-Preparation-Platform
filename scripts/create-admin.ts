/** npm run admin:create -- you@example.com
 *  Promotes an existing account to super admin. Register in the app first, so no password is ever typed here. */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const email = process.argv[2]?.toLowerCase();
if (!email) {
  console.error("Usage: npm run admin:create -- you@example.com");
  process.exit(1);
}
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
const user = await db.user.findUnique({ where: { email } });
if (!user) {
  console.error(`No account for ${email}. Register in the app first, then run this again.`);
  process.exitCode = 1;
} else {
  await db.user.update({ where: { id: user.id }, data: { role: "SUPER_ADMIN", onboardedAt: user.onboardedAt ?? new Date() } });
  await db.auditLog.create({ data: { actorId: user.id, action: "role.super_admin_cli", targetType: "User", targetId: user.id } });
  console.log(`${email} is now a super admin.`);
}
await db.$disconnect();
