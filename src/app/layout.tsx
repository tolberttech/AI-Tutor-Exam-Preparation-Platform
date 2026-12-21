import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { ServiceWorker } from "@/components/service-worker";
import { ThemeProvider } from "@/components/theme";
import { APP_NAME } from "@/lib/utils";
import { appUrl, isDemo } from "@/server/env";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(appUrl()),
  title: { default: `${APP_NAME}: exam preparation for African students`, template: `%s · ${APP_NAME}` },
  description: "Study with an AI tutor, practise questions, sit timed mocks and see where you stand before WASSCE, NECO, IELTS and other examinations.",
  manifest: "/manifest.webmanifest",
};
export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#f4f6fb" }, { media: "(prefers-color-scheme: dark)", color: "#13201c" }] };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-dvh antialiased">
        <ThemeProvider>
          {isDemo() && <p className="no-print bg-highlight px-4 py-1.5 text-center text-sm font-semibold text-highlight-foreground">Demo environment. Sample content only; not an official syllabus or past paper.</p>}
          {children}
        </ThemeProvider>
        <ServiceWorker />
      </body>
    </html>
  );
}
