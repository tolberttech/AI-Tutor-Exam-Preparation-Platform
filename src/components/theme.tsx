"use client";
import { Moon, Sun } from "lucide-react";
import { ThemeProvider as Provider, useTheme } from "next-themes";
import type { ReactNode } from "react";
import { Button } from "./ui/button";

export const ThemeProvider = ({ children }: { children: ReactNode }) => <Provider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>{children}</Provider>;
export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <Button variant="ghost" size="icon" aria-label="Switch between light and dark" onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
      <Sun className="dark:hidden" /><Moon className="hidden dark:block" />
    </Button>
  );
}
