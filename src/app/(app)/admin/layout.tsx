import type { ReactNode } from "react";
import { SubNav } from "@/components/nav";
import { hasRole, requirePage } from "@/server/guard";

export default async function Layout({ children }: { children: ReactNode }) {
  const user = await requirePage("ADMIN");
  const top: [string, string][] = hasRole(user.role, "SUPER_ADMIN") ? [["/admin/plans", "Plans"], ["/admin/ai", "AI"], ["/admin/settings", "Settings"]] : [];
  return <><SubNav label="Administration" items={[["/admin", "Overview"], ["/admin/review", "Review"], ["/admin/users", "People"], ["/admin/curricula", "Curricula"], ["/admin/payments", "Payments"], ["/admin/countries", "Countries and boards"], ["/admin/support", "Support"], ["/admin/audit", "Audit log"], ...top]} />{children}</>;
}
