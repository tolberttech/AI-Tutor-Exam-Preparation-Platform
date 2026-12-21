import Link from "next/link";
import { ResetPassword } from "@/components/auth-forms";

export const metadata = { title: "Choose a new password" };
export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return (
    <div className="space-y-5">
      <h1 className="text-2xl">Choose a new password</h1>
      {token ? <ResetPassword token={token} /> : <p>This link is incomplete or has expired. <Link href="/forgot-password" className="text-primary underline">Ask for a new one</Link>.</p>}
    </div>
  );
}
