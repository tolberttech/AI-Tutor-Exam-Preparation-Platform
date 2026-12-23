import Link from "next/link";
import { APP_NAME } from "@/lib/utils";

export const SiteFooter = () => (
  <footer className="border-t py-8 text-sm text-muted-foreground">
    <p className="max-w-3xl">{APP_NAME} is independent. It is not affiliated with or endorsed by WAEC, NECO, IELTS, TOEFL or any examination board. Readiness and AI marks are study estimates, not predictions of official results.</p>
    <p className="mt-3 flex gap-5"><Link className="underline" href="/privacy">Privacy</Link><Link className="underline" href="/terms">Terms</Link></p>
  </footer>
);
