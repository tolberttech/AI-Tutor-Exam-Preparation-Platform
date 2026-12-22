import { expect, test } from "@playwright/test";
import { acceptDialogs, PASSWORD, register, signIn, sql } from "./helpers";

test("a new student registers, studies a lesson and signs back in", async ({ page }) => {
  acceptDialogs(page);
  const email = await register(page);
  await page.goto("/courses");
  await page.getByRole("link", { name: /Mathematics/ }).first().click();
  await page.getByRole("link", { name: /Percentages in the market/ }).click();
  await expect(page.getByRole("heading", { name: "Percentages in the market" })).toBeVisible();
  await expect(page.locator("math").first()).toBeVisible();

  // Clicking through without reading does not count.
  await page.getByRole("button", { name: "Mark as complete" }).click();
  await expect(page.getByText(/Spend a little more time/)).toBeVisible();
  await sql(`UPDATE "LessonProgress" SET "seconds" = 600 WHERE "userId" = (SELECT id FROM "User" WHERE email = $1)`, [email]);
  await page.getByRole("button", { name: "Mark as complete" }).click();
  await expect(page.getByText("✓ Completed")).toBeVisible();

  await page.goto("/settings");
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL("/");
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/sign-in/);
  await signIn(page, email, PASSWORD);
  await page.goto("/progress");
  await expect(page.getByText("Lessons finished").locator("..")).toContainText("1");
});

test("the tutor streams a sourced answer and remembers the conversation", async ({ page }) => {
  await register(page);
  await page.goto("/tutor");
  await page.getByRole("link", { name: "Biology" }).click();
  await expect(page.getByText("Teaching from approved Biology material first.")).toBeVisible();
  await page.getByLabel("Your question", { exact: true }).fill("How do plants make food by photosynthesis?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("From approved material")).toBeVisible();
  await expect(page.getByRole("link", { name: "How plants make food" })).toBeVisible();
  await expect(page).toHaveURL(/\/tutor\/\w+/);
  await page.reload();
  await expect(page.getByText("How do plants make food by photosynthesis?").first()).toBeVisible();
  await expect(page.getByText("From approved material")).toBeVisible();
});

test("the free plan's tutor limit stops the next message and keeps the text", async ({ page }) => {
  const email = await register(page);
  await sql(`INSERT INTO "UsageCounter" ("userId","metric","period","count") SELECT id, 'tutor', to_char(now() at time zone 'utc','YYYY-MM-DD'), 10 FROM "User" WHERE email = $1`, [email]);
  await page.goto("/tutor");
  await page.getByLabel("Your question", { exact: true }).fill("One more question please");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "10 AI tutor messages" })).toBeVisible();
  await expect(page.getByRole("link", { name: "See plans" })).toBeVisible();
  await expect(page.getByLabel("Your question", { exact: true })).toHaveValue("One more question please");
});

test("practice marks each answer, explains it and updates progress", async ({ page }) => {
  acceptDialogs(page);
  await register(page);
  await page.goto("/practice");
  await page.getByLabel("Subject").selectOption({ label: await page.getByLabel("Subject").locator("option", { hasText: "Mathematics" }).innerText() });
  await page.getByLabel("Topic").selectOption({ label: "Percentages and ratio" });
  await page.getByLabel("Number of questions").selectOption("5");
  await page.getByRole("button", { name: "Start practice" }).click();
  await page.waitForURL("**/attempts/*");
  await expect(page.getByRole("button", { name: "Check answer" })).toBeVisible();
  // The key must never be in the page before an answer is checked.
  expect(await page.content()).not.toContain("Divide by the original");
  const total = await page.getByRole("navigation", { name: "Questions" }).getByRole("button").count();
  expect(total).toBeGreaterThan(2);
  for (let i = 0; i < total; i++) {
    const options = page.getByRole("radio");
    if (await options.count()) await options.first().check();
    else await page.getByLabel("Your answer").fill("30");
    await page.getByRole("button", { name: "Check answer" }).click();
    await expect(page.getByRole("status").filter({ hasText: /Correct|Not correct/ })).toBeVisible();
    if (i < total - 1) await page.getByRole("button", { name: "Next", exact: true }).click();
  }
  await page.getByRole("button", { name: "Finish practice" }).click();
  await expect(page.getByText("This is a practice score, not an official result.")).toBeVisible();
  await page.goto("/progress");
  await expect(page.getByText("Questions answered").first().locator("..")).toContainText(String(total));
});

test("free students see upgrade prompts, not broken tools", async ({ page }) => {
  await register(page);
  for (const [path, text] of [["/planner", "The planner is part of the Student plan"], ["/essays", "Essay marking is part of Premium"], ["/documents", "Uploads are part of Premium"], ["/study-tools", "Study tools are part of the Student plan"]] as const) {
    await page.goto(path);
    await expect(page.getByText(text)).toBeVisible();
  }
});
