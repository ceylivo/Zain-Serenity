import { test, expect } from "@playwright/test";

test("published-property directory renders a usable customer discovery surface", async ({ page, request }) => {
  const api = await request.get("/api/public/properties?limit=12");
  expect(api.status()).toBe(200);
  const payload = await api.json();
  expect(Array.isArray(payload.data)).toBeTruthy();
  expect(payload.pagination).toBeTruthy();

  await page.goto("/properties");
  await expect(page.getByRole("heading", { name: "Find a place that feels like yours." })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Search properties" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Available properties" })).toBeVisible();
  await expect(page.locator("main")).toHaveCount(1);

  const search = page.getByRole("textbox", { name: "Search properties" });
  await search.fill("serenity");
  await expect(page.getByRole("heading", { name: "Available properties" })).toBeVisible();
  await expect(page.locator('[role="alert"]')).toHaveCount(0);
});

test("public customer pages expose keyboard skip navigation", async ({ page }) => {
  await page.goto("/properties");
  await page.keyboard.press("Tab");
  await expect(page.locator("a.skip-link")).toBeFocused();
  await expect(page.locator("a.skip-link")).toHaveAttribute("href", "#main-content");
  await expect(page.locator("#main-content")).toHaveCount(1);
});

test("property discovery has no horizontal overflow on a mobile viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/properties");
  await expect(page.getByRole("heading", { name: "Available properties" })).toBeVisible();
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }));
  expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport);
});
