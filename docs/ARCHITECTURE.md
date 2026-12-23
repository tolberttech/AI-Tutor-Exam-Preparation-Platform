# Architecture

## Requirements in brief

| Who | Needs |
| --- | --- |
| Student | Lessons for their own board and level, a tutor that remembers them, practice, timed mocks, marked writing, a plan, progress, low data use |
| Teacher | Courses, lessons, questions, tests, classes, assignments, marking, reports, AI drafting |
| School | Seats on one plan, managed by its owner |
| Administrator | Review before publication, curricula, people, payments, support, audit log |
| Super administrator | Also plans, prices, AI provider, budgets and general settings |

Rules that shaped the design:

1. AI marks are always labelled estimates until a teacher replaces them.
2. AI-written questions are always labelled and need approval. Past questions need a source and permission.
3. The tutor uses approved material first, cites it, and says when it has none.
4. Money is trusted only after the payment provider's API confirms it.
5. One learner can never cost more in AI than their plan allows.

## Shape

One Next.js application (App Router, React Server Components) over PostgreSQL.

```
Browser ── pages (server-rendered) ─┐
        ── server actions ──────────┤  src/server   services: rules + database
        ── /api routes ─────────────┘       │
                                            ├── src/lib      pure logic, no I/O, unit-tested
                                            ├── PostgreSQL   data, full-text search, pgvector, rate limits
                                            ├── AI provider  Anthropic | OpenAI | Gemini
                                            ├── File storage local disk | S3-compatible
                                            └── Payments     Stripe | Paystack | Flutterwave | MTN MoMo | transfer
```

| Folder | Holds |
| --- | --- |
| `src/app` | Pages and route handlers. `(app)` is everything behind sign-in |
| `src/actions` | Every change a user can make. All pass through `action()` in `src/server/action.ts`: sign-in, role, rate limit, validation, errors |
| `src/server` | Services. `server-only`, so nothing here can reach the browser |
| `src/lib` | Mastery, planning, marking rules, subscription dates, badges, chunking |
| `src/components` | Interface. `ui/` holds the shared parts |
| `prisma` | Schema, migrations, reference data, demo data |

## Database

Full definition: `prisma/schema.prisma`.

| Area | Tables |
| --- | --- |
| Accounts | User, Session, Account, Verification, RateLimit |
| Curriculum | Country, ExamBoard, AcademicLevel, Subject, **Curriculum** (one subject + board + level), Topic (two levels), StudentCurriculum |
| Content | Course, Lesson, Document, ContentChunk (search text + vector) |
| Questions | Question, Exam, ExamQuestion |
| Learning | Attempt, AttemptItem, EssaySubmission, TopicMastery, LessonProgress, ActivityDay, StudyPlan, StudyTask |
| Rewards | PointEvent, UserBadge, Certificate |
| AI | ChatSession, ChatMessage, StudyAid, AiUsage, UsageCounter |
| Schools | Institution, InstitutionMember, Classroom, Enrollment, Assignment |
| Money | Plan, PlanPrice, Subscription, Payment, WebhookEvent |
| Running it | Notification, SupportTicket, TicketMessage, AuditLog, SystemSetting |

A new country, board, level or subject is a row, not a code change. The database enforces that a past question has a source and rights note.

## API

Most changes are server actions. These are the HTTP routes:

| Route | Use |
| --- | --- |
| `POST /api/tutor` | Streams a tutor reply |
| `PUT /api/items/[id]` | Autosaves an exam answer |
| `POST /api/lessons/[id]/progress` | Counts reading time |
| `GET /api/documents/[id]/file` | A file, to its owner or for approved library material |
| `GET /api/teach/classes/[id]/report` | Class results as CSV |
| `GET /api/me/export` | Everything stored about the signed-in person |
| `POST /api/webhooks/[provider]` | Payment notices |
| `GET /api/cron` | Scheduled jobs, with `Authorization: Bearer <CRON_SECRET>` |
| `GET /api/health` | Checks the app and database |
| `/api/auth/*` | Better Auth |

## AI and content pipeline

**Content in.** Upload → type checked from the file's bytes → text extracted (PDF, Word, text, or OCR for scans and photos) → split into passages → indexed → reviewed by an administrator → usable by the tutor. A student's own upload is searchable only by that student.

**Search.** Full-text and vector results are merged by reciprocal rank fusion. With no embedding provider, full-text search works alone. Only published material within the learner's plan is searched.

**Tutor.** Limit check → search → prompt with level, board, topic outline, weak and strong topics and numbered sources → stream → save message, sources and cost. It is closed while the student has a timed exam running.

**Marking.** Objective answers are marked by code, never by AI. For theory, the model awards marks point by point against the scheme, and code caps every mark and does the adding. IELTS bands are averaged and rounded by code.

**Two model tiers.** `fast` for tutoring and study tools, `quality` for marking and writing questions. Both are set per provider in Admin → AI.

**Cost control.** Four layers: daily or monthly counts per plan, a monthly cost ceiling per user, a monthly budget for the whole site, and per-minute rate limits. Counters are updated atomically, and a failed call is refunded.

**Voice.** `src/lib/voice.ts` uses the browser's own speech today. A paid speech service replaces three functions and touches nothing else.

## Security

- Role and suspension are read from the database on every request.
- Answer keys are never sent to the browser before an answer is submitted. Deadlines are enforced on the server.
- Uploads: identified by content, size-limited, stored under random keys, served only after a permission check.
- Payments: signature checked, then amount, currency and status confirmed through the provider's API, inside a row lock, applied once.
- Rate limits live in PostgreSQL, so they hold across servers.
- Content Security Policy, no raw HTML in lessons or AI replies, audit log for administrator actions, personal data export and deletion.

## Navigation

- **Phone:** bottom bar with Home, Courses, AI tutor, Practice, More.
- **Computer:** side menu grouped into study, plan and review, account, staff.
- **Teaching:** Overview, Classes, Courses, Questions, Tests and exams, Library.
- **Administration:** Overview, Review, People, Curricula, Payments, Countries and boards, Support, Audit log, Plans, AI, Settings.

The look comes from an exercise book: ballpoint blue, red pen for marks, yellow highlighter, a ruled margin. Dark mode is a chalkboard.

## Roadmap

| Phase | Contents | State |
| --- | --- | --- |
| 1 Foundation | Accounts, roles, curriculum, content, search | Built |
| 2 Learning | Tutor, lessons, practice, mocks, marking, progress, planner, study tools, rewards | Built |
| 3 Operations | Teachers, classes, schools, administration, plans, payments, support | Built |
| 4 Launch | Live provider keys, real approved content, legal review, pilot with one school | Needs you |
| 5 Next | Paid voice, native apps or SMS reminders, local-language explanations, essay photos by camera, more boards | Not started |
