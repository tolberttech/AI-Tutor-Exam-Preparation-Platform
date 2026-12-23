import { expect, type Browser, type Page } from "@playwright/test";
import { Pool } from "pg";
import { E2E_DATABASE_URL } from "./database";

const pool = new Pool({ connectionString: E2E_DATABASE_URL, max: 2 });
/** For arranging state a test should not wait for, such as reading time, and for checking what was really stored. */
export const sql = async <T extends object>(text: string, values: unknown[] = []) => (await pool.query<T>(text, values)).rows;

let n = 0;
export const PASSWORD = "correct-horse-battery";
export async function register(page: Page, name = "Test Learner") {
  const email = `learner-${process.pid}-${Date.now()}-${n++}@example.test`;
  await page.goto("/sign-up");
  await page.getByLabel("Full name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("**/onboarding");
  await page.getByLabel("Country").selectOption("LR");
  const exam = page.getByLabel("Examination");
  await exam.selectOption({ label: await exam.locator("option", { hasText: "WAEC Liberia" }).innerText() });
  await page.getByLabel("Level").selectOption({ index: 1 });
  await expect(page.getByRole("checkbox", { name: /Mathematics/ })).toBeChecked();
  await page.getByRole("button", { name: "Start learning" }).click();
  await page.waitForURL("**/dashboard");
  return email;
}
export async function signIn(page: Page, email: string, password = "demo-password-1") {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/dashboard");
}
export async function as(browser: Browser, email: string) {
  const page = await (await browser.newContext()).newPage();
  await signIn(page, email);
  return page;
}
export async function startTrial(page: Page) {
  await page.goto("/billing");
  await page.getByRole("button", { name: /Try Premium free/ }).click();
  await expect(page.getByText("Trial", { exact: true })).toBeVisible();
}
/** Clicks through the browser's own confirm box. */
export const acceptDialogs = (page: Page) => page.on("dialog", (d) => d.accept());
