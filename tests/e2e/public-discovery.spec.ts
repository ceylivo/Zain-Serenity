import { test, expect } from "@playwright/test";

test("published-property directory renders a usable customer discovery surface", async ({ page, request }) => {
  const api = await request.get("/api/public/properties?limit=12");
  expect(api.status()).toBe(200);
  const payload = await api.json();
  expect(Array.isArray(payload.data)).toBeTruthy();
  expect(payload.pagination).toBeTruthy();

  await page.goto("/properties");
  await expect(page.getByRole("heading", { name: "Your next stay starts here." })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Destination" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Properties to explore" })).toBeVisible();
  await expect(page.locator("main")).toHaveCount(1);

  const searchResponse = await request.get("/api/public/properties?q=serenity&limit=12");
  expect(searchResponse.status()).toBe(200);
  const searchPayload = await searchResponse.json();
  expect(Array.isArray(searchPayload.data)).toBeTruthy();

  const search = page.getByRole("textbox", { name: "Destination" });
  await search.fill("serenity");
  await expect(search).toHaveValue("serenity");
  await expect(page.getByRole("heading", { name: "Properties to explore" })).toBeVisible();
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
  await expect(page.getByRole("heading", { name: "Properties to explore" })).toBeVisible();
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

test("published property details lead into the seeded live booking journey", async ({ page, request }) => {
  const tenantSlug = process.env.E2E_TENANT_SLUG;
  const propertySlug = process.env.E2E_PROPERTY_SLUG;
  expect(tenantSlug, "E2E tenant fixture must be created by global setup").toBeTruthy();
  expect(propertySlug, "E2E property fixture must be created by global setup").toBeTruthy();

  const response = await request.get("/api/public/properties?q=Playwright%20Fixture&limit=12");
  expect(response.status()).toBe(200);
  const payload = await response.json();
  const property = payload.data?.find((item: { slug: string; tenant?: { slug: string } }) =>
    item.slug === propertySlug && item.tenant?.slug === tenantSlug
  );
  expect(property, "Seeded published property must be discoverable").toBeTruthy();

  await page.goto(`/properties/${encodeURIComponent(tenantSlug!)}/${encodeURIComponent(propertySlug!)}`);
  await expect(page.getByRole("heading", { name: "Playwright Fixture Property" })).toBeVisible();
  const bookingLink = page.getByRole("link", { name: /Check dates and book/ }).first();
  await expect(bookingLink).toBeVisible();
  await bookingLink.click();
  const expectedBookingPath = `/book/${encodeURIComponent(tenantSlug!)}/${encodeURIComponent(propertySlug!)}`;
  await expect(page).toHaveURL((url) => url.pathname === expectedBookingPath);
  await expect(page.getByRole("heading", { name: "Make room for a better stay." })).toBeVisible();
  await expect(page.getByText("Refundable rate")).toBeVisible();
  await expect(page.getByText("Minimum nights: 1")).toBeVisible();
});


test("verified guest completes a booking and starts a bank-transfer payment", async ({ page }) => {
  const tenantSlug = process.env.E2E_TENANT_SLUG;
  const propertySlug = process.env.E2E_PROPERTY_SLUG;
  const email = process.env.E2E_USER_EMAIL;
  const password = process.env.E2E_USER_PASSWORD;
  expect(tenantSlug).toBeTruthy();
  expect(propertySlug).toBeTruthy();
  expect(email).toBeTruthy();
  expect(password).toBeTruthy();

  await page.goto("/login");
  await page.locator('input[type="email"]').fill(email!);
  await page.locator('input[type="password"]').fill(password!);
  const csrfResponse = await page.request.get("/api/auth/csrf");
  expect(csrfResponse.ok()).toBeTruthy();
  const csrf = await csrfResponse.json() as { csrfToken: string };
  const authResponse = await page.request.post("/api/auth/callback/credentials", {
    form: { csrfToken: csrf.csrfToken, email: email!, password: password!, callbackUrl: "/", json: "true" },
  });
  const authResult = await authResponse.json() as { error?: string; url?: string };
  expect(authResponse.ok(), JSON.stringify(authResult)).toBeTruthy();
  expect(authResult.error, JSON.stringify(authResult)).toBeFalsy();
  await expect.poll(async () => page.evaluate(async () => {
    const response = await fetch("/api/auth/session", { cache: "no-store" });
    const session = await response.json();
    return session?.user?.email ?? null;
  })).toBe(email);

  await page.goto(`/book/${encodeURIComponent(tenantSlug!)}/${encodeURIComponent(propertySlug!)}`);
  const checkInDate = new Date();
  checkInDate.setUTCDate(checkInDate.getUTCDate() + 60);
  const checkOutDate = new Date(checkInDate);
  checkOutDate.setUTCDate(checkOutDate.getUTCDate() + 2);
  const dateOnly = (value: Date) => value.toISOString().slice(0, 10);
  await page.getByLabel("Check-in").fill(dateOnly(checkInDate));
  await page.getByLabel("Check-out").fill(dateOnly(checkOutDate));
  await expect(page.getByText(/Available for all selected nights/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Your stay price estimate" })).toBeVisible();
  await expect(page.getByText("Night-by-night room rate")).toBeVisible();

  await page.getByRole("button", { name: "Reserve room" }).click();
  await expect(page.getByText("Booking reference")).toBeVisible();
  await expect(page.getByText("Price breakdown")).toBeVisible();
  await expect(page.getByText("Room subtotal")).toBeVisible();
  await expect(page.getByText("Taxes")).toBeVisible();
  await expect(page.getByText("Discount")).toBeVisible();
  await expect(page.getByText("Total due")).toBeVisible();
  await expect(page.getByRole("radio", { name: "Bank transfer" })).toBeVisible();
  await page.getByRole("radio", { name: "Bank transfer" }).check();
  await page.getByRole("button", { name: "Continue to payment" }).click();
  await expect(page.getByText(/Bank transfer · pending/)).toBeVisible();
  await expect(page.getByText("Playwright Test Bank")).toBeVisible();
  await expect(page.getByText("000123456789")).toBeVisible();
});

test("guest privacy controls require authentication and protected review jobs reject anonymous calls", async ({ page, request }) => {
  const exportResponse = await request.get("/api/account/export");
  expect(exportResponse.status()).toBe(401);
  const preferenceResponse = await request.get("/api/tenants/demo/properties/demo/guest-preferences");
  expect(preferenceResponse.status()).toBe(401);
  const reminderResponse = await request.get("/api/cron/review-reminders");
  expect(reminderResponse.status()).toBe(401);
  await page.goto("/my-preferences/demo/demo");
  await expect(page).toHaveURL((url) => url.pathname === "/login");
});

