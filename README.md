# ExamPath

An AI tutor and exam preparation platform for African students: WASSCE (Liberia, Nigeria, Ghana, Sierra Leone, The Gambia), NECO, UTME, IELTS, TOEFL, and any other examination an administrator adds.

Students learn from approved lessons, ask a tutor that cites those lessons, practise, sit timed mocks, get written work marked, and follow a study plan. Teachers write content, run classes and mark. Administrators approve content and manage curricula, plans, payments, AI models and cost.

- [Architecture, database, API and roadmap](docs/ARCHITECTURE.md)
- [Deployment, environment variables, payments and backups](docs/DEPLOYMENT.md)

To put a preview online, follow [Quick preview on Render](docs/DEPLOYMENT.md#quick-preview-on-render).

## Run it locally

Needs Node 22 or later and PostgreSQL 15 or later with the [pgvector](https://github.com/pgvector/pgvector) extension.

```bash
npm install
cp .env.example .env        # set DATABASE_URL and BETTER_AUTH_SECRET
npm run db:deploy           # create the tables
npm run db:seed             # countries, boards, levels, subjects, plans
npm run dev
```

Open http://localhost:3000, register, then make yourself the first administrator:

```bash
npm run admin:create -- you@example.com
```

### Demo environment

With `DEMO_MODE="true"` and `AI_PROVIDER="mock"`, `npm run db:seed:demo` adds sample courses and the accounts `student@demo.test`, `teacher@demo.test` and `admin@demo.test` (password `demo-password-1`). Every demo item is labelled and a banner stays on every page. Never do this on your live site.

### AI

Set `ANTHROPIC_API_KEY`, `OPENAI_API_KEY` or `GEMINI_API_KEY` on the server, then choose the provider under Admin → AI. Without a key everything except the AI features works.

## Checks

```bash
npm run typecheck && npm run lint
npm test                    # unit and integration; needs a database whose name contains "test"
npm run build && npm run test:e2e
```

Integration tests use `TEST_DATABASE_URL`. Browser tests build and rebuild their own `exampath_e2e` database on the server in `DATABASE_URL`.

## Content you must supply

The platform ships with no official syllabus and no past papers, because it has no right to them. Until you add approved material, students see only what you publish. A past question cannot be saved without its source and a note of your permission to use it: the database itself refuses.
