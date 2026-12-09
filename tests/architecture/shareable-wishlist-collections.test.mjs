import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("wishlist share collections use expiring hashed tokens and expose only active public property data", async () => {
  const model = await read("../../src/models/GuestWishlistShare.ts");
  const createRoute = await read("../../src/app/api/wishlist/share/route.ts");
  const publicRoute = await read("../../src/app/api/public/wishlist-shares/[token]/route.ts");
  const wishlistPage = await read("../../src/app/my-wishlist/page.tsx");
  const sharedPage = await read("../../src/app/shared-wishlist/[token]/page.tsx");
  assert.ok(model.includes("shareTokenHash"));
  assert.ok(model.includes("expireAfterSeconds: 0"));
  assert.ok(model.includes("select: false"));
  assert.ok(createRoute.includes("randomBytes(24)"));
  assert.ok(createRoute.includes("createHash(\"sha256\")"));
  assert.ok(createRoute.includes("30 * 86_400_000"));
  assert.ok(createRoute.includes(".limit(50)"));
  assert.ok(publicRoute.includes("createHash(\"sha256\")"));
  assert.ok(publicRoute.includes('status: "active"'));
  assert.ok(publicRoute.includes("property.tenantId.toString()"));
  assert.ok(!publicRoute.includes("userId:"));
  assert.ok(wishlistPage.includes('t("wishlist.shareSaved")'));
  assert.ok(wishlistPage.includes("navigator.clipboard.writeText"));
  assert.ok(sharedPage.includes("/api/public/wishlist-shares/"));
});
