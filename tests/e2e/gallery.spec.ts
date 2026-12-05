import { expect, test } from "@playwright/test";

test("landing page shows sample evidence and run table", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Know what your tools");
  await expect(page.getByText("Pre-event alpha · synthetic sample")).toBeVisible();
  await expect(page.getByRole("table", { name: /Sample synthetic runs/i })).toBeVisible();
  await expect(page.getByRole("link", { name: /View the benchmark/i })).toHaveCount(0);
});

test("navigates from a run to claim evidence", async ({ page }) => {
  await page.goto("/");
  const firstRun = page.locator("tbody th a").first();
  await expect(firstRun).toBeVisible();
  await firstRun.click();
  await expect(page.getByRole("table", { name: /Claim verdicts/i })).toBeVisible();
  await expect(page.getByText("Verified in scope").first()).toBeVisible();
  await expect(page.getByRole("table", { name: /Scenario outcomes/i })).toBeVisible();
});

test("compare page shows the detected regression", async ({ page }) => {
  await page.goto("/#/compare");
  await expect(page.getByRole("heading", { name: "Version comparison" })).toBeVisible();
  await expect(page.getByText(/deliberate retry regression was detected/i)).toBeVisible();
});

test("benchmark page shows paired policy metrics", async ({ page }) => {
  await page.goto("/#/bench");
  await expect(page.getByRole("heading", { name: "Benchmark" })).toBeVisible();
  await expect(page.getByRole("table", { name: /Paired policy metrics/i })).toBeVisible();
  await expect(page.getByText("D_contract")).toBeVisible();
});

test("docs page shows a credential-free quickstart", async ({ page }) => {
  await page.goto("/#/docs");
  await expect(page.getByRole("heading", { name: "Run it locally" })).toBeVisible();
  await expect(page.getByText(/npm ci/)).toBeVisible();
});

test("theme toggle updates the document theme", async ({ page }) => {
  await page.goto("/");
  const html = page.locator("html");
  const before = await html.getAttribute("data-theme");
  await page.getByRole("button", { name: "Toggle color theme" }).click();
  await expect(html).not.toHaveAttribute("data-theme", before ?? "auto");
});

test("mobile layout does not overflow the page horizontally", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});
