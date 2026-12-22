import { notFound } from "next/navigation";
import { PrintButton } from "@/components/print-button";
import { APP_NAME, formatDate } from "@/lib/utils";
import { db } from "@/server/db";
import { appUrl } from "@/server/env";
import { requirePage } from "@/server/guard";

export const metadata = { title: "Certificate" };
export default async function Page({ params }: { params: Promise<{ serial: string }> }) {
  const user = await requirePage();
  const c = await db.certificate.findFirst({ where: { serial: (await params).serial, userId: user.id } });
  if (!c) notFound();
  return (
    <div className="mx-auto max-w-3xl">
      <article className="ruled border-2 border-primary bg-card px-6 py-12 text-center sm:px-14 sm:py-16"><p className="font-display text-lg font-bold text-primary">{APP_NAME}</p><h1 className="mt-6 text-3xl">Certificate of completion</h1><p className="mt-8 text-muted-foreground">This is to certify that</p><p className="mt-2 font-display text-4xl font-extrabold">{c.holder}</p><p className="mt-6 text-muted-foreground">completed every lesson in</p><p className="mt-2 font-display text-2xl font-bold">{c.title}</p><p className="mt-8">{formatDate(c.issuedAt)}</p><p className="mt-8 break-all text-sm text-muted-foreground">Certificate {c.serial}. Check it at {appUrl()}/verify/{c.serial}<br />This records completion of an online course. It is not an academic qualification.</p></article>
      <div className="no-print mt-5"><PrintButton /></div>
    </div>
  );
}
