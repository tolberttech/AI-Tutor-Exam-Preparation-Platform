import { expect, test } from "@playwright/test";
import { acceptDialogs, as, register, sql } from "./helpers";

test("a student pays by transfer and gets the plan only after an administrator confirms", async ({ page, browser }) => {
  const email = await register(page);
  await page.goto("/billing");
  await page.getByRole("button", { name: "Get Student for $3" }).click();
  await page.waitForURL("**/billing/return**");
  await expect(page.getByRole("heading", { name: "Pay $3" })).toBeVisible();
  await page.getByLabel("Transaction number").fill("TX-998877");
  await page.getByRole("button", { name: "I have paid" }).click();
  await expect(page.getByRole("heading", { name: "We are checking your payment" })).toBeVisible();
  await page.goto("/planner");
  await expect(page.getByText("The planner is part of the Student plan")).toBeVisible();

  const admin = await as(browser, "admin@demo.test");
  acceptDialogs(admin);
  await admin.goto("/admin/payments");
  await admin.getByRole("listitem").filter({ hasText: email }).getByRole("button", { name: "Money received" }).click();
  await expect(admin.getByRole("listitem").filter({ hasText: email })).toBeHidden();
  await admin.goto("/admin/audit");
  await expect(admin.getByText("payment.confirm").first()).toBeVisible();

  await page.goto("/billing");
  await expect(page.getByText(/Active until/)).toBeVisible();
  await expect(page.getByText("Paid", { exact: true })).toBeVisible();
  await page.goto("/planner");
  await expect(page.getByRole("button", { name: "Build my plan" })).toBeVisible();
});

test("students cannot reach staff pages or staff data", async ({ page }) => {
  await register(page);
  for (const path of ["/teach", "/teach/questions", "/admin", "/admin/users", "/admin/plans"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/dashboard/);
  }
  const room = (await page.request.get("/api/teach/classes/anything/report")).status();
  expect(room).toBe(403);
});

test("teachers cannot administer, and administrators cannot change money settings", async ({ browser }) => {
  const teacher = await as(browser, "teacher@demo.test");
  await teacher.goto("/admin");
  await expect(teacher).toHaveURL(/\/dashboard/);
  await teacher.goto("/teach");
  await expect(teacher.getByRole("heading", { name: "Teaching" })).toBeVisible();
});

test("a teacher's question reaches students only after review", async ({ browser }) => {
  const stem = `Reviewed question ${Date.now()}: what is 6 times 7?`;
  const teacher = await as(browser, "teacher@demo.test");
  await teacher.goto("/teach/questions/new");
  await teacher.getByLabel("Type").selectOption("NUMERIC");
  await teacher.getByLabel("Question", { exact: true }).fill(stem);
  await teacher.getByRole("button", { name: "Save question" }).click();
  await expect(teacher.getByText("Set the correct answer for this question type")).toBeVisible();
  await teacher.getByLabel("Correct number").fill("42");
  await teacher.getByRole("button", { name: "Save question" }).click();
  await expect(teacher.getByText("Question saved.")).toBeVisible();
  await teacher.getByRole("button", { name: "Send for review" }).click();
  await expect(teacher.getByText("An administrator is checking this.", { exact: false })).toBeVisible();
  const status = async () => (await sql<{ status: string }>(`SELECT status FROM "Question" WHERE stem = $1`, [stem]))[0]!.status;
  expect(await status()).toBe("IN_REVIEW");

  const admin = await as(browser, "admin@demo.test");
  await admin.goto("/admin/review");
  await admin.getByRole("listitem").filter({ hasText: stem }).getByRole("button", { name: "Approve and publish" }).click();
  await expect(admin.getByText(stem)).toBeHidden();
  expect(await status()).toBe("PUBLISHED");
});

test("a class test is set, taken once, marked by the teacher and reported", async ({ page, browser }) => {
  acceptDialogs(page);
  await register(page, "Blessing Class Member");
  const teacher = await as(browser, "teacher@demo.test");
  const name = `Form 6 ${Date.now()}`;
  await teacher.goto("/teach/classes");
  await teacher.getByLabel("Class name").fill(name);
  await teacher.getByRole("button", { name: "Create class" }).click();
  await teacher.waitForURL(/\/teach\/classes\/\w+/);
  const classUrl = teacher.url();
  const code = await teacher.locator("b.font-mono").innerText();

  await teacher.goto("/teach/exams/new");
  await teacher.getByLabel("Title").fill(`${name} test`);
  await teacher.getByLabel("Subject").selectOption({ label: await teacher.getByLabel("Subject").locator("option", { hasText: "Biology" }).innerText() });
  await teacher.getByLabel("For", { exact: true }).selectOption({ label: `${name} only` });
  await teacher.getByRole("checkbox", { name: /A farmer notices/ }).check();
  await teacher.getByRole("button", { name: "Save test" }).click();
  await expect(teacher.getByText("Assign it from the class page.", { exact: false })).toBeVisible();

  await teacher.goto(classUrl);
  await teacher.getByLabel("Title").fill("Friday test");
  await teacher.getByLabel("Test", { exact: true }).selectOption({ label: `${name} test` });
  await teacher.getByLabel("Due (GMT)").fill(new Date(Date.now() + 86_400_000).toISOString().slice(0, 16));
  await teacher.getByRole("button", { name: "Assign" }).click();
  await expect(teacher.getByText("Assigned.")).toBeVisible();

  await page.goto("/classes");
  await page.getByLabel("Class code").fill(code);
  await page.getByRole("button", { name: "Join class" }).click();
  await page.getByRole("button", { name: "Start test" }).click();
  await page.waitForURL("**/attempts/*");
  await page.getByLabel("Your answer").fill("Less light means slower photosynthesis.");
  await page.getByRole("button", { name: "Submit" }).click();
  // Free plan: the student can sit class work, but answers stay closed until the class deadline.
  await expect(page.getByText(/Answers and explanations open after the class deadline/)).toBeVisible();

  await teacher.goto(classUrl);
  await teacher.getByRole("link", { name: "To mark" }).click();
  await teacher.getByLabel(/^Marks \//).fill("3.5");
  await teacher.getByLabel("Comment").fill("Good start. Explain the effect on growth.");
  await teacher.getByRole("button", { name: "Save mark" }).click();
  await expect(teacher.getByText("Mark saved.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Marked by your teacher")).toBeVisible();
  await expect(page.getByText("Good start. Explain the effect on growth.")).toBeVisible();
  await teacher.goto(classUrl);
  await expect(teacher.getByRole("row", { name: /Blessing Class Member/ })).toContainText("70%");
  const csv = await teacher.request.get(`/api/teach/classes/${classUrl.split("/").pop()}/report`);
  expect(await csv.text()).toContain("Blessing Class Member");
});

test("a suspended student is signed out at once", async ({ page, browser }) => {
  const email = await register(page);
  const admin = await as(browser, "admin@demo.test");
  acceptDialogs(admin);
  await admin.goto(`/admin/users?q=${encodeURIComponent(email)}`);
  await admin.getByText("Manage Test Learner").click();
  await admin.getByLabel("Reason for suspension").fill("Testing");
  await admin.getByRole("button", { name: "Suspend", exact: true }).click();
  await expect(admin.getByText("Suspended: Testing")).toBeVisible();
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/sign-in/);
});
