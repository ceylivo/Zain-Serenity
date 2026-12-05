import { test, expect } from "@playwright/test";

test("traveller help centre is readable and provides clear next steps", async ({ page }) => {
  await page.goto("/help");
  await expect(page.getByRole("heading", { name: "Your next trip, made simpler." })).toBeVisible();
  await expect(page.getByRole("link", { name: "Explore stays" }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Four simple steps" })).toBeVisible();
});

test("traveller navigation exposes saved stays and bookings on desktop and mobile", async ({ page }) => {
  await page.goto("/help");
  if (page.viewportSize() && page.viewportSize()!.width < 1024) {
    await page.getByRole("button", { name: "Open menu" }).click();
    const nav = page.getByRole("navigation", { name: "Mobile navigation" });
    await expect(nav.getByRole("link", { name: "My bookings" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Saved stays" })).toBeVisible();
  } else {
    const nav = page.getByRole("navigation", { name: "Main navigation" });
    await expect(nav.getByRole("link", { name: "My bookings" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Saved stays" })).toBeVisible();
  }
});
