import { test, expect } from "@playwright/test";

function luminance(color: string) {
  const [r, g, b] = color.match(/\d+/g)!.slice(0, 3).map(Number);
  const channel = (value: number) => {
    const normalized = value / 255;
    return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrastRatio(foreground: string, background: string) {
  const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

test("authentication pages keep dark surfaces and primary button text readable", async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem("zain-serenity-theme", "dark");
  });

  const routes = [
    "/login",
    "/register",
    "/forgot-password",
    "/reset-password?token=visual-check-token&email=visual@example.com",
  ];

  for (const route of routes) {
    await page.goto(route);
    const pageSurface = page.locator("main > div").first();
    const card = page.locator("main > div > div").first();
    const submit = page.locator("main button[type=submit]").first();

    await expect(pageSurface).toBeVisible();
    await expect(card).toBeVisible();
    await expect(submit).toBeVisible();

    const surfaces = await page.evaluate(() => {
      const pageSurface = document.querySelector("main > div")!;
      const card = document.querySelector("main > div > div")!;
      const pageStyle = getComputedStyle(pageSurface);
      const cardStyle = getComputedStyle(card);
      return {
        pageBackground: pageStyle.backgroundColor,
        cardBackground: cardStyle.backgroundColor,
      };
    });

    expect(surfaces.pageBackground).toBe("rgb(11, 16, 32)");
    expect(surfaces.cardBackground).toBe("rgb(18, 26, 45)");

    const buttonColors = await submit.evaluate((element) => {
      const style = getComputedStyle(element);
      return { foreground: style.color, background: style.backgroundColor };
    });
    expect(contrastRatio(buttonColors.foreground, buttonColors.background), `Insufficient primary action contrast on ${route}`).toBeGreaterThanOrEqual(4.5);
  }
});
