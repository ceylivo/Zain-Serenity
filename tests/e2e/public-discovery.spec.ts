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

  const searchResponse = await request.get("/api/public/properties?q=serenity&limit=12");
  expect(searchResponse.status()).toBe(200);
  const searchPayload = await searchResponse.json();
  expect(Array.isArray(searchPayload.data)).toBeTruthy();

  const search = page.getByRole("textbox", { name: "Search properties" });
  await search.fill("serenity");
  await expect(search).toHaveValue("serenity");
  await expect(page.getByRole("heading", { name: "Available properties" })).toBeVisible();
  await expect(page.getByText("Properties could not be loaded.")).toHaveCount(0);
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

test("public SEO endpoints exclude private routes and expose the public sitemap", async ({ request }) => {
  const robots = await request.get("/robots.txt");
  expect(robots.status()).toBe(200);
  const robotsText = await robots.text();
  expect(robotsText).toContain("Disallow: /workspace");
  expect(robotsText).toContain("Disallow: /admin");
  expect(robotsText).toContain("Disallow: /api/");

  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.status()).toBe(200);
  const sitemapText = await sitemap.text();
  expect(sitemapText).toContain("/properties");
  expect(sitemapText).not.toContain("/workspace");
});

test("reduced-motion preference disables smooth scrolling", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/properties");
  const scrollBehavior = await page.locator("html").evaluate((element) => getComputedStyle(element).scrollBehavior);
  expect(scrollBehavior).toBe("auto");
});

test("customer booking history redirects unauthenticated visitors to login", async ({ page }) => {
  await page.goto("/my-bookings");
  await expect(page).toHaveURL((url) => url.pathname === "/login" && url.searchParams.get("callbackUrl") === "/my-bookings");
});

test("tenant booking API rejects unauthenticated reservation attempts", async ({ request }) => {
  const response = await request.post("/api/tenants/demo/properties/demo/bookings", {
    data: {},
  });
  expect(response.status()).toBe(401);
  const body = await response.json();
  expect(body.error.code).toBe("UNAUTHENTICATED");
});

test("published property details lead into the live booking journey", async ({ page, request }) => {
  const response = await request.get("/api/public/properties?limit=1");
  expect(response.status()).toBe(200);
  const payload = await response.json();
  const property = payload.data?.[0];
  if (!property?.tenant?.slug || !property?.slug) {
    test.skip(true, "No published property fixture is configured in this environment");
    return;
  }

  await page.goto(`/properties/${encodeURIComponent(property.tenant.slug)}/${encodeURIComponent(property.slug)}`);
  await expect(page.getByRole("heading", { name: property.name })).toBeVisible();
  const bookingLink = page.getByRole("link", { name: /Check dates and book/ }).first();
  if (await bookingLink.count() === 0) {
    test.skip(true, "Published property has no active room/rate plan fixture");
    return;
  }
  await bookingLink.click();
  const expectedBookingPath = `/book/${encodeURIComponent(property.tenant.slug)}/${encodeURIComponent(property.slug)}`;
  await expect(page).toHaveURL((url) => url.pathname === expectedBookingPath);
  await expect(page.getByRole("heading", { name: "Make room for a better stay." })).toBeVisible();
});
