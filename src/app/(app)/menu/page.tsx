import { SignOut } from "@/components/auth-forms";
import { MainNav } from "@/components/nav";
import { hasRole, requirePage } from "@/server/guard";

export const metadata = { title: "Menu" };
export default async function Page() {
  const user = await requirePage();
  return <div className="max-w-md space-y-6"><h1 className="text-2xl">Menu</h1><MainNav teacher={hasRole(user.role, "TEACHER")} admin={hasRole(user.role, "ADMIN")} /><SignOut /></div>;
}
