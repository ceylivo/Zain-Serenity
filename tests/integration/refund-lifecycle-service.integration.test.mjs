import test from "node:test";
import assert from "node:assert/strict";
import Module from "node:module";
import path from "node:path";
import { createRequire } from "node:module";

const skipWithoutDatabase = !process.env.MONGODB_URI && process.env.CI !== "true";

test("refund service reserves, completes and releases refund amounts atomically", {
  skip: skipWithoutDatabase ? "MONGODB_URI is not configured; refund service integration runs in CI" : false,
}, async () => {
  assert.ok(process.env.MONGODB_URI, "MONGODB_URI is required when CI=true");
  const projectRequire = createRequire(path.join(process.cwd(), "package.json"));
  const ts = projectRequire("typescript");
  const originalResolveFilename = Module._resolveFilename;
  const originalLoad = Module._load;
  const originalTsExtension = Module._extensions[".ts"];
  Module._resolveFilename = function(request, parent, isMain, options) {
    if (request.startsWith("@/")) request = path.join(process.cwd(), "src", request.slice(2));
    return originalResolveFilename.call(this, request, parent, isMain, options);
  };
  Module._load = function(request, parent, isMain) {
    if (request === "server-only") return {};
    return originalLoad.call(this, request, parent, isMain);
  };
  Module._extensions[".ts"] = function(module, filename) {
    const source = projectRequire("node:fs").readFileSync(filename, "utf8");
    const output = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
        esModuleInterop: true, moduleResolution: ts.ModuleResolutionKind.Node10,
      },
      fileName: filename,
    }).outputText;
    module._compile(output, filename);
  };

  let mongoose, dbConnect, requestPaymentRefund, transitionPaymentRefund;
  let Booking, Payment, Refund, AuditLog;
  let tenantId, propertyId;
  try {
    mongoose = projectRequire("mongoose");
    ({ default: dbConnect } = projectRequire("./src/lib/dbConnect.ts"));
    ({ requestPaymentRefund, transitionPaymentRefund } = projectRequire("./src/lib/refundLifecycle.ts"));
    ({ default: Booking } = projectRequire("./src/models/Booking.ts"));
    ({ default: Payment } = projectRequire("./src/models/Payment.ts"));
    ({ default: Refund } = projectRequire("./src/models/Refund.ts"));
    ({ default: AuditLog } = projectRequire("./src/models/AuditLog.ts"));
    await dbConnect();
    await Promise.all([Booking.init(), Payment.init(), Refund.init(), AuditLog.init()]);

    tenantId = new mongoose.Types.ObjectId();
    propertyId = new mongoose.Types.ObjectId();
    const customerId = new mongoose.Types.ObjectId();
    const reviewerId = new mongoose.Types.ObjectId();
    const booking = await Booking.create({
      tenantId, propertyId, userId: customerId.toString(), roomId: "refund-integration",
      checkIn: new Date(Date.now() + 40 * 86400000),
      checkOut: new Date(Date.now() + 42 * 86400000),
      guests: 1, children: 0, totalPrice: 100, currency: "USD",
      status: "confirmed", paymentStatus: "paid",
    });
    const payment = await Payment.create({
      tenantId, propertyId, bookingId: booking._id, userId: customerId,
      method: "stripe", status: "succeeded", isActive: true,
      amount: 100, refundReservedAmount: 0, currency: "USD",
      idempotencyKey: `refund-service-${booking._id.toString()}`,
    });
    const request = (amount, idempotencyKey) => requestPaymentRefund({
      tenantId, propertyId, paymentId: payment._id.toString(),
      actorUserId: customerId.toString(), amount, reason: "Integration refund test", idempotencyKey,
    });
    const transition = (refund, action, extra = {}) => transitionPaymentRefund({
      tenantId, propertyId, paymentId: payment._id.toString(),
      refundId: refund._id.toString(), actorUserId: reviewerId.toString(), action, ...extra,
    });

    const partial = await request(30, "refund-partial-integration");
    assert.equal(partial.status, "requested");
    let persistedPayment = await Payment.findById(payment._id).lean();
    assert.equal(persistedPayment.refundReservedAmount, 30);

    await transition(partial, "approve");
    await transition(partial, "complete", { externalReference: "BANK-REFUND-0001" });
    const [completedRefund, afterCompletion, updatedBooking] = await Promise.all([
      Refund.findById(partial._id).lean(),
      Payment.findById(payment._id).lean(),
      Booking.findById(booking._id).lean(),
    ]);
    assert.equal(completedRefund.status, "completed");
    assert.equal(completedRefund.externalReference, "BANK-REFUND-0001");
    assert.equal(afterCompletion.refundReservedAmount, 30);
    assert.equal(updatedBooking.paymentStatus, "partially_refunded");

    const rejected = await request(20, "refund-rejected-integration");
    await transition(rejected, "reject", { note: "Rejected in integration test" });
    const [rejectedRefund, afterRejection] = await Promise.all([
      Refund.findById(rejected._id).lean(),
      Payment.findById(payment._id).lean(),
    ]);
    assert.equal(rejectedRefund.status, "rejected");
    assert.equal(afterRejection.refundReservedAmount, 30);
    assert.equal(await AuditLog.countDocuments({ tenantId, propertyId, resourceType: "refund" }), 4);
  } finally {
    if (mongoose?.connection?.readyState && tenantId) {
      await Promise.all([
        AuditLog.deleteMany({ tenantId }),
        Refund.deleteMany({ tenantId }),
        Payment.deleteMany({ tenantId }),
        Booking.deleteMany({ tenantId }),
      ]);
      await mongoose.disconnect();
    }
    Module._resolveFilename = originalResolveFilename;
    Module._load = originalLoad;
    if (originalTsExtension) Module._extensions[".ts"] = originalTsExtension;
    else delete Module._extensions[".ts"];
  }
});
