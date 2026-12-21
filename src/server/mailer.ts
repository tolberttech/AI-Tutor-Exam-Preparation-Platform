import "server-only";
import nodemailer from "nodemailer";
import { APP_NAME } from "@/lib/utils";

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export async function sendMail(to: string, subject: string, body: string, link?: { label: string; url: string }) {
  const text = link ? `${body}\n\n${link.label}: ${link.url}` : body;
  if (!process.env.SMTP_URL) {
    if (process.env.NODE_ENV === "production") console.error("SMTP_URL is not set; email not sent:", subject);
    else console.info(`\n── email (SMTP_URL not set) ──\nTo: ${to}\nSubject: ${subject}\n\n${text}\n──────────────\n`);
    return;
  }
  await nodemailer.createTransport(process.env.SMTP_URL).sendMail({
    from: process.env.EMAIL_FROM,
    to,
    subject,
    text,
    html: `<div style="font-family:system-ui,sans-serif;max-width:520px;margin:auto;padding:24px;line-height:1.6">
<p style="font-weight:700">${escape(APP_NAME)}</p><p>${escape(body).replace(/\n/g, "<br>")}</p>
${link ? `<p><a href="${escape(link.url)}" style="background:#1f3fae;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none">${escape(link.label)}</a></p>` : ""}</div>`,
  });
}
