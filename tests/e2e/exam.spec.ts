import { expect, test, type Page } from "@playwright/test";
import { acceptDialogs, register, sql, startTrial } from "./helpers";

async function startMock(page: Page, subject: string) {
  await page.goto("/exams");
  await page.getByRole("listitem").filter({ hasText: `${subject} mock examination` }).getByRole("button", { name: "Start examination" }).click();
  await page.waitForURL("**/attempts/*");
}

test("a timed mock survives a reload and a lost connection, then is marked", async ({ page, context }) => {
  acceptDialogs(page);
  await register(page);
  await startTrial(page);
  await startMock(page, "Biology");
  await expect(page.getByRole("timer")).toHaveText(/^(30:00|29:\d\d)$/);
  const items = await sql<{ order: number; type: string; answer: { correct?: string[]; accepted?: string[] }; options: { id: string; text: string }[]; marks: number }>(
    `SELECT i."order", q.type, q.answer, q.options, q.marks FROM "AttemptItem" i JOIN "Question" q ON q.id = i."questionId" WHERE i."attemptId" = $1 ORDER BY i."order"`, [page.url().split("/").pop()]);
  const answer = async (i: number) => {
    const q = items[i]!;
    if (q.answer.correct) for (const id of q.answer.correct) await page.locator("fieldset label").filter({ hasText: q.options.find((o) => o.id === id)?.text.replace(/[*$\\]/g, "") ?? (id === "true" ? "True" : "False") }).first().getByRole(q.type === "MULTI_SELECT" ? "checkbox" : "radio").check();
    else await page.getByLabel("Your answer").fill(q.answer.accepted?.[0] ?? "In the shade the leaves get less light, so photosynthesis is slower and less glucose is made for growth.");
  };

  await answer(0);
  await page.getByRole("button", { name: "Flag for later" }).click();
  await expect(page.getByText(/1 of \d+ answered, saved/)).toBeVisible();
  await page.getByRole("button", { name: "Next", exact: true }).click();

  // Answer while offline, and be told so.
  await context.setOffline(true);
  await answer(1);
  await expect(page.getByText(/Offline. Answers are kept/)).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText(/2 of \d+ answered, saved/)).toBeVisible();

  await page.reload();
  await expect(page.getByText(/2 of \d+ answered, saved/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Question 1, answered, flagged" })).toBeVisible();
  await expect(page.getByRole("timer")).toHaveText(/^29:|^28:/);

  // The tutor is closed during a timed exam.
  const tutor = await page.request.post("/api/tutor", { data: { message: "What is the answer?" }, headers: { Origin: new URL(page.url()).origin } });
  expect(await tutor.text()).toContain("exam");

  for (let i = 2; i < items.length; i++) { await page.getByRole("button", { name: new RegExp(`^Question ${i + 1},`) }).click(); await answer(i); }
  await page.getByRole("button", { name: "Submit" }).click();

  const objective = items.filter((q) => !["STRUCTURED", "ESSAY"].includes(q.type)).reduce((s, q) => s + q.marks, 0);
  await expect(page.getByRole("banner").or(page.locator("header")).filter({ hasText: `${objective}/${objective}` })).toBeVisible();
  await expect(page.getByText("still to be marked")).toBeVisible();

  await page.getByRole("button", { name: "Mark with AI" }).click();
  await expect(page.getByText("AI estimate, not official").first()).toBeVisible();
  await expect(page.getByText("still to be marked")).toBeHidden();
  await expect(page.getByText("Includes AI-estimated marks. An examiner may mark differently.")).toBeVisible();
});

test("a paper is submitted by itself when time runs out", async ({ page }) => {
  acceptDialogs(page);
  await register(page);
  await startTrial(page);
  await startMock(page, "Mathematics");
  const id = page.url().split("/").pop();
  await sql(`UPDATE "Attempt" SET "deadlineAt" = now() + interval '4 seconds' WHERE id = $1`, [id]);
  await page.reload();
  await expect(page.getByText("This is a practice score, not an official result.")).toBeVisible({ timeout: 20_000 });
  expect((await sql<{ status: string }>(`SELECT status FROM "Attempt" WHERE id = $1`, [id]))[0]!.status).not.toBe("IN_PROGRESS");
});

test("an IELTS essay gets a band labelled as an estimate", async ({ page }) => {
  await register(page);
  await startTrial(page);
  await page.goto("/essays");
  await page.getByLabel("Type of writing").selectOption("IELTS_TASK_2");
  await page.getByLabel("Question", { exact: true }).fill("Some people think schools should teach farming. Do you agree?");
  await page.getByLabel("Your essay").fill("Many people believe that farming should be taught in every school. I agree because it gives learners a useful skill. ".repeat(5));
  await page.getByRole("button", { name: "Mark my essay" }).click();
  await page.waitForURL("**/essays/*");
  await expect(page.getByText("AI estimate, not an official band")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Criteria" })).toBeVisible();
});

test("a student uploads notes, asks about them and makes flashcards and a plan", async ({ page }) => {
  await register(page);
  await startTrial(page);
  await page.goto("/documents");
  await page.getByLabel("File").setInputFiles({ name: "River notes.txt", mimeType: "text/plain", buffer: Buffer.from("The Saint Paul River flows through Liberia to the Atlantic Ocean.\n\nIt powers the Mount Coffee hydroelectric plant.") });
  await page.getByRole("button", { name: "Upload" }).click();
  await page.getByRole("link", { name: "Ask about it" }).click({ timeout: 30_000 });
  await page.getByLabel("Your question", { exact: true }).fill("What does the Saint Paul River power?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("River notes").last()).toBeVisible();

  await page.goto("/study-tools");
  await page.getByLabel("Make").selectOption("FLASHCARDS");
  await page.getByRole("button", { name: "Create" }).click();
  await page.waitForURL("**/study-tools/*");
  await page.getByRole("button", { name: /tap to check/ }).click();
  await expect(page.getByRole("button", { name: "I knew it" })).toBeVisible();

  await page.goto("/planner");
  await page.getByLabel("Examination date").fill(new Date(Date.now() + 40 * 86_400_000).toISOString().slice(0, 10));
  await page.getByRole("button", { name: "Build my plan" }).click();
  await expect(page.getByText(/Your plan is ready/)).toBeVisible();
});
