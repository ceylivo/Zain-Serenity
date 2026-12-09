import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const page = await readFile(new URL("../../src/app/admin/(private)/gallery/page.tsx", import.meta.url), "utf8");

test("gallery management validates API responses and shows failures in the page", () => {
  assert.match(page, /if \(!res\.ok\) throw new Error\(data\.error/);
  assert.match(page, /if \(!Array\.isArray\(data\)\)/);
  assert.match(page, /The image could not be deleted/);
  assert.match(page, /The image category could not be updated/);
  assert.match(page, /role="alert"/);
});

test("gallery upload previews release temporary object URLs when replaced or unmounted", () => {
  assert.match(page, /URL\.createObjectURL\(selected\)/);
  assert.match(page, /URL\.revokeObjectURL\(filePreview\)/);
});

test("gallery API bounds reads, validates uploads, cleans orphaned media and audits administrator mutations", async () => {
  const { readFile } = await import("node:fs/promises");
  const upload = await readFile(new URL("../../src/app/api/admin/gallery/route.ts", import.meta.url), "utf8");
  const mutation = await readFile(new URL("../../src/app/api/admin/gallery/[id]/route.ts", import.meta.url), "utf8");
  const model = await readFile(new URL("../../src/models/GalleryImage.ts", import.meta.url), "utf8");
  assert.match(upload, /\.limit\(500\)/);
  assert.match(upload, /X-Gallery-Truncated/);
  assert.match(page, /galleryTruncated/);
  assert.match(upload, /rateLimit\("platform-gallery-upload:/);
  assert.match(upload, /ALLOWED_CATEGORIES\.includes/);
  assert.match(upload, /publicId: uploaded\.publicId/);
  assert.match(upload, /cloudinary\.uploader\.destroy\(publicId/);
  assert.match(mutation, /mongoose\.isValidObjectId\(id\)/);
  assert.match(mutation, /Only category and caption can be updated/);
  assert.match(mutation, /runValidators: true/);
  assert.match(mutation, /cloudinary\.uploader\.destroy\(image\.publicId/);
  assert.match(mutation, /writeAuditLog/);
  assert.match(model, /publicId\?: string/);
});
