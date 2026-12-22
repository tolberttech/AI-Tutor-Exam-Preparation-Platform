import type { ReactNode } from "react";
import { SubNav } from "@/components/nav";
import { requirePage } from "@/server/guard";

export default async function Layout({ children }: { children: ReactNode }) {
  await requirePage("TEACHER");
  return <><SubNav label="Teaching" items={[["/teach", "Overview"], ["/teach/classes", "Classes"], ["/teach/courses", "Courses"], ["/teach/questions", "Questions"], ["/teach/exams", "Tests and exams"], ["/teach/library", "Library"]]} />{children}</>;
}
