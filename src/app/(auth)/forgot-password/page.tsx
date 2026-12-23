import { ForgotPassword } from "@/components/auth-forms";

export const metadata = { title: "Reset your password" };
export default function Page() {
  return <div className="space-y-5"><h1 className="text-2xl">Reset your password</h1><ForgotPassword /></div>;
}
