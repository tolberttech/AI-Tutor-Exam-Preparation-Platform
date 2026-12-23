import { Logo } from "@/components/logo";
import { Card } from "@/components/ui/display";
import { formatDate } from "@/lib/utils";
import { db } from "@/server/db";

export const metadata = { title: "Check a certificate", robots: { index: false } };
export default async function Page({ params }: { params: Promise<{ serial: string }> }) {
  const cert = await db.certificate.findUnique({ where: { serial: (await params).serial.toUpperCase() } });
  return (
    <main className="mx-auto max-w-lg space-y-6 px-4 py-6"><Logo />
      <Card>{cert ? <><h1 className="text-2xl">This certificate is genuine</h1><dl className="mt-4 space-y-2"><div><dt className="text-sm text-muted-foreground">Awarded to</dt><dd className="font-semibold">{cert.holder}</dd></div><div><dt className="text-sm text-muted-foreground">Course</dt><dd className="font-semibold">{cert.title}</dd></div><div><dt className="text-sm text-muted-foreground">Date</dt><dd>{formatDate(cert.issuedAt)}</dd></div></dl><p className="mt-4 text-sm text-muted-foreground">It shows completion of an online course. It is not an academic qualification.</p></> : <><h1 className="text-2xl">No certificate has this number</h1><p className="mt-2 text-muted-foreground">Check the number and try again.</p></>}</Card>
    </main>
  );
}
