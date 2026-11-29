import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const route = await readFile(
  new URL("../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/payments/[paymentId]/receipt/route.ts", import.meta.url),
  "utf8",
);
const model = await readFile(
  new URL("../../src/models/PaymentReceipt.ts", import.meta.url),
  "utf8",
);

test("receipt upload validates file size and image signatures instead of trusting extensions", () => {
  assert.match(route, /const MAX_FILE_SIZE = 5 \* 1024 \* 1024/);
  assert.match(route, /function detectImage\(bytes: Uint8Array\)/);
  assert.match(route, /bytes\[0\] === 0xff/);
  assert.match(route, /String\.fromCharCode\(\.\.\.bytes\.slice\(8, 12\)\) === "WEBP"/);
  assert.match(route, /file\.type !== detected\.mime/);
});

test("receipt evidence is private and served only through short-lived authorized URLs", () => {
  assert.match(route, /type: "authenticated"/);
  assert.match(route, /access_mode: "authenticated"/);
  assert.match(route, /const isOwner = payment\.userId\.toString\(\) === session\.user\.id/);
  assert.match(route, /const isStaff = staff\.ok/);
  assert.match(route, /if \(!isOwner && !isStaff\)/);
  assert.match(route, /expires_at: Math\.floor\(Date\.now\(\) \/ 1000\) \+ 300/);
});

test("failed proof submission compensates by deleting private storage and receipt metadata", () => {
  assert.match(route, /await cloudinary\.uploader\.destroy\(uploaded\.public_id/);
  assert.match(route, /if \(savedReceiptId\) await PaymentReceipt\.deleteOne\(\{ _id: savedReceiptId \}\)/);
  assert.match(route, /submitPaymentProof\(\{/);
});

test("receipt metadata is tenant/property scoped and unique per payment", () => {
  assert.match(model, /tenantId: \{ type: Schema\.Types\.ObjectId, ref: "Tenant", required: true/);
  assert.match(model, /propertyId: \{ type: Schema\.Types\.ObjectId, ref: "Property", required: true/);
  assert.match(model, /PaymentReceiptSchema\.index\(\{ paymentId: 1 \}, \{ unique: true \}\)/);
  assert.match(model, /fileSize: \{ type: Number, required: true, min: 1, max: 5 \* 1024 \* 1024 \}/);
});
