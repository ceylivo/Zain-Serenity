import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const route = await readFile(new URL("../../src/app/api/admin/upload/route.ts", import.meta.url), "utf8");

test("admin image upload enforces authentication and a bounded payload size", () => {
  assert.match(route, /canManagePlatform\(session\.user\)/);
  assert.match(route, /MAX_UPLOAD_BYTES = 5 \* 1024 \* 1024/);
  assert.match(route, /file\.size > MAX_UPLOAD_BYTES/);
  assert.match(route, /readLimitedFormData\(/);
  assert.doesNotMatch(route, /req\.formData\(\)/);
});

test("admin image upload validates actual JPEG, PNG and WebP signatures", () => {
  assert.match(route, /detectImageType\(bytes\)/);
  assert.match(route, /bytes\[0\] === 0xff/);
  assert.match(route, /bytes\[0\] === 0x89/);
  assert.match(route, /=== "RIFF"/);
  assert.match(route, /=== "WEBP"/);
  assert.match(route, /file\.type !== detectedType/);
});

test("admin image upload restricts Cloudinary resource type and formats", () => {
  assert.match(route, /resource_type: "image"/);
  assert.match(route, /allowed_formats: \["jpg", "jpeg", "png", "webp"\]/);
});
