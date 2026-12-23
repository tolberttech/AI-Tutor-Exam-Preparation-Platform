# Deployment

## 1. Choose hosting

You need a Node 22+ host and PostgreSQL 15+ with `vector` available (Neon, Supabase, Amazon RDS and most managed services have it).

| Host | Notes |
| --- | --- |
| **A long-running Node server** (Render, Railway, Fly.io, a VPS) | Simplest fit. Uploads to 15 MB and OCR work without extra settings |
| **Vercel** | Requests are limited to about 4.5 MB, so set `MAX_UPLOAD_MB=4`. The 15-minute job in `vercel.json` needs a paid plan. Files must use `STORAGE_DRIVER=s3`. Use a pooled database address |

## 2. Set environment variables

`.env.example` explains every variable. Required on a live site:

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | PostgreSQL address, with TLS |
| `BETTER_AUTH_SECRET` | `openssl rand -base64 32`. Changing it signs everyone out |
| `APP_URL` | `https://your-domain`, no slash at the end |
| `DEMO_MODE` | `false` |
| `AI_PROVIDER` and that provider's API key | Server deployments use an API key |
| `SMTP_URL`, `EMAIL_FROM` | Without these, password reset emails are not sent |
| `REQUIRE_EMAIL_VERIFICATION` | `true` once email works |
| `STORAGE_DRIVER=s3` and `S3_*` | Any S3-compatible service. Keep the bucket private |
| `CRON_SECRET` | `openssl rand -hex 32` |

Never set `DISABLE_AUTH_RATE_LIMIT` on a live site. It exists for browser tests.

## 3. Release

```bash
npm ci
npm run db:deploy     # safe to repeat
npm run db:seed       # safe to repeat; keeps your edits
npm run build
npm start
```

Register on the site, then run `npm run admin:create -- you@example.com` with the live `DATABASE_URL`. Check `https://your-domain/api/health`.

## 4. Schedule the jobs

Call this every 10 to 15 minutes (Vercel does it from `vercel.json`):

```bash
curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://your-domain/api/cron
```

It ends and starts subscriptions, sends renewal reminders, recovers missed payments and retries document processing. Paid access also ends on time without it.

## 5. Turn on payments

A method appears to a student only when its keys are set **and** it is ticked for their country under Admin → Countries and boards. Before ticking, confirm with the provider that your merchant account covers that country, currency and mobile money network. They differ, and the defaults are cautious.

| Provider | Keys | Webhook address |
| --- | --- | --- |
| Stripe | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | `/api/webhooks/stripe`: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `invoice.paid`, `customer.subscription.updated`, `customer.subscription.deleted` |
| Paystack | `PAYSTACK_SECRET_KEY` | `/api/webhooks/paystack` |
| Flutterwave | `FLUTTERWAVE_SECRET_KEY`, `FLUTTERWAVE_WEBHOOK_HASH` | `/api/webhooks/flutterwave` |
| MTN Mobile Money | `MTN_MOMO_*` | None. The status is checked directly |
| Transfer | `MANUAL_PAYMENT_INSTRUCTIONS` | None. You confirm each one under Admin → Payments |

Only Stripe renews by itself. Other plans end unless the student renews, and they are reminded three days before. Make one real payment with each method, in each country, before launch.

## 6. Google sign-in

Create an OAuth client, add `https://your-domain/api/auth/callback/google` as a redirect address, and set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.

## 7. Backups

Turn on your database host's point-in-time recovery. Also keep an independent copy somewhere else, every day:

```bash
DATABASE_URL=... scripts/backup.sh /path/to/backups
```

Turn on versioning for the file bucket as well. Practise a restore into an **empty** database before launch and every few months:

```bash
createdb exampath_restore
pg_restore --no-owner --exit-on-error -d postgresql://.../exampath_restore exampath-<time>.dump
```

Backups hold students' personal data, so encrypt them, restrict access and delete old ones.

## 8. Before opening to students

- [ ] Admin → AI: provider chosen, monthly budget set, spending alerts set with the provider too
- [ ] Try the tutor and marking in every subject, and have a teacher check the results
- [ ] Topic outlines entered from the official syllabus and marked as checked
- [ ] Lessons and questions approved; permission on file for every past question
- [ ] Prices set for each country
- [ ] Privacy notice and terms reviewed by a lawyer for each country, especially for students under 18
- [ ] A backup restored successfully
