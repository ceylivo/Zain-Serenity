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
  await expect(page.getByLabel("Sort")).toBeVisible();
});


test("public discovery restores shareable filters from the URL and keeps changes in sync", async ({ page }) => {
  await page.goto("/properties?sort=price_high&currency=PKR&minimumRating=4.5&accommodationType=resort&minPrice=100");
  await expect(page.getByLabel("Accommodation type")).toHaveValue("resort");
  await expect(page.getByLabel("Minimum verified rating")).toHaveValue("4.5");
  await expect(page.getByLabel("Sort")).toHaveValue("price_high");
  await expect(page.getByLabel("Minimum nightly price")).toHaveValue("100");

  await page.getByLabel("Maximum nightly price").fill("50000");
  await expect.poll(() => new URL(page.url()).searchParams.get("maxPrice")).toBe("50000");
  await page.reload();
  await expect(page.getByLabel("Accommodation type")).toHaveValue("resort");
  await expect(page.getByLabel("Maximum nightly price")).toHaveValue("50000");
});


test("tax-inclusive total-stay sorting is only available after valid stay dates are selected", async ({ page }) => {
  await page.goto("/properties");
  const sort = page.getByLabel("Sort current results");
  await expect(sort.locator('option[value="total_low"]')).toBeDisabled();
  await page.getByLabel("Check in").fill("2026-12-10");
  await page.getByLabel("Check out").fill("2026-12-12");
  await expect(sort.locator('option[value="total_low"]')).toBeEnabled();
  await sort.selectOption("total_low");
  await expect.poll(() => new URL(page.url()).searchParams.get("sort")).toBe("total_low");
});
