import { test, expect } from "@playwright/test";

test("public discovery filters by accommodation type and currency-scoped nightly price", async ({ request }) => {
  const response = await request.get("/api/public/properties?accommodationType=guesthouse&sort=price_low&currency=PKR&minPrice=0&maxPrice=10000000&limit=24");
  expect(response.status()).toBe(200);
  const payload = await response.json();
  expect(Array.isArray(payload.data)).toBeTruthy();
  for (const property of payload.data) {
    expect(property.accommodationType).toBe("guesthouse");
    expect(property.currency).toBe("PKR");
    expect(property.startingRate.amount).toBeGreaterThanOrEqual(0);
    expect(property.startingRate.amount).toBeLessThanOrEqual(10000000);
  }
  const prices = payload.data.map((property: { startingRate: { amount: number } }) => property.startingRate.amount);
  expect(prices).toEqual([...prices].sort((a: number, b: number) => a - b));
  expect(payload.pagination.total).toBeGreaterThanOrEqual(payload.data.length);
});

test("property directory exposes accessible global discovery filter controls", async ({ page }) => {
  await page.goto("/properties");
  await expect(page.getByLabel("Accommodation type")).toBeVisible();
  await expect(page.getByLabel("Minimum nightly price")).toBeVisible();
  await expect(page.getByLabel("Maximum nightly price")).toBeVisible();
  await expect(page.getByLabel("Price currency")).toBeVisible();
  await expect(page.getByLabel("Sort current results")).toBeVisible();
});
