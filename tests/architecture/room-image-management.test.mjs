import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("room image uploads are tenant-scoped, permission-checked and validate actual image bytes", async () => {
  const route = await read("../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/room-images/route.ts");
  assert.ok(route.includes('permission: "inventory:manage"'));
  assert.ok(route.includes("MAX_UPLOAD_BYTES = 5 * 1024 * 1024"));
  assert.ok(route.includes("imageMime(bytes)"));
  assert.ok(route.includes('allowed_formats: ["jpg", "jpeg", "png", "webp"]'));
  assert.ok(route.includes("const tenantId = access.tenantId"));
  assert.ok(route.includes("const propertyId = access.propertyId"));
  assert.ok(route.includes("tenantId.toString()"));
  assert.ok(route.includes("propertyId.toString()"));
  assert.ok(route.includes('action: "inventory.room_image.uploaded"'));
  assert.ok(!route.includes('session.user.role !== "admin"'));
});

test("room gallery updates are restricted to the owning tenant/property and Cloudinary HTTPS URLs", async () => {
  const route = await read("../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/room-types/[roomTypeId]/route.ts");
  assert.ok(route.includes('permission: "inventory:manage"'));
  assert.ok(route.includes("tenantId: access.tenantId, propertyId: access.propertyId"));
  assert.ok(route.includes("body.images.length > 20"));
  assert.ok(route.includes('url.protocol !== "https:"'));
  assert.ok(route.includes('url.hostname !== "res.cloudinary.com"'));
  assert.ok(route.includes('action: "inventory.room_images.updated"'));
});

test("workspace room management exposes photo upload, removal and save controls", async () => {
  const manager = await read("../../src/components/RoomPhotoManager.tsx");
  const gallery = await read("../../src/components/RoomImageGallery.tsx");
  const page = await read("../../src/app/workspace/rooms/page.tsx");
  assert.ok(manager.includes('accept="image/jpeg,image/png,image/webp"'));
  assert.ok(manager.includes("5 * 1024 * 1024"));
  assert.ok(manager.includes("Save gallery"));
  assert.ok(manager.includes("Remove photo"));
  assert.ok(gallery.includes("Previous room photo"));
  assert.ok(gallery.includes("Next room photo"));
  assert.ok(page.includes("RoomPhotoManager"));
});
