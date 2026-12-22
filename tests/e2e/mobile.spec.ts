import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

test.use({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });

test("public pages and forms fit a small phone", async ({ page }) => {
  for (const path of ["/", "/sign-in", "/sign-up", "/privacy", "/offline"]) {
    await page.goto(path);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), path).toBeLessThanOrEqual(0);
  }
});
for (const [who, paths] of Object.entries({
  "student@demo.test": ["/dashboard", "/subjects", "/courses", "/tutor", "/practice", "/exams", "/planner", "/progress", "/achievements", "/billing", "/settings", "/support", "/menu"],
  "teacher@demo.test": ["/teach", "/teach/classes", "/teach/courses", "/teach/questions", "/teach/questions/new", "/teach/exams/new", "/teach/library"],
  "admin@demo.test": ["/admin", "/admin/users", "/admin/review", "/admin/curricula", "/admin/plans", "/admin/payments", "/admin/ai", "/admin/countries", "/admin/audit"],
}))
  test(`${who.split("@")[0]} pages fit a small phone`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await signIn(page, who);
    for (const path of paths) {
      await page.goto(path);
      await expect(page.locator("h1").first()).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), path).toBeLessThanOrEqual(0);
    }
    expect(errors).toEqual([]);
  });
test("the bottom bar reaches every main area", async ({ page }) => {
  await signIn(page, "student@demo.test");
  await page.getByRole("navigation", { name: "Quick links" }).getByRole("link", { name: "More" }).click();
  await page.getByRole("link", { name: "Past questions" }).click();
  await expect(page.getByRole("heading", { name: "Past questions" })).toBeVisible();
});
