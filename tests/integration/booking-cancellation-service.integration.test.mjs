import test from "node:test";
import assert from "node:assert/strict";
import Module from "node:module";
import path from "node:path";
import { createRequire } from "node:module";

const skipWithoutDatabase = !process.env.MONGODB_URI && process.env.CI !== "true";

test("cancelTenantBooking commits inventory release and rolls back missing-night drift", {
  skip: skipWithoutDatabase ? "MONGODB_URI is not configured; cancellation service integration runs in CI" : false,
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

  let mongoose, dbConnect, cancelTenantBooking;
  let Booking, InventoryDay, Payment, AuditLog;
  let tenantId, propertyId;
  try {
    mongoose = projectRequire("mongoose");
    ({ default: dbConnect } = projectRequire("./src/lib/dbConnect.ts"));
    ({ cancelTenantBooking } = projectRequire("./src/lib/bookingLifecycle.ts"));
    ({ default: Booking } = projectRequire("./src/models/Booking.ts"));
    ({ default: InventoryDay } = projectRequire("./src/models/InventoryDay.ts"));
    ({ default: Payment } = projectRequire("./src/models/Payment.ts"));
    ({ default: AuditLog } = projectRequire("./src/models/AuditLog.ts"));
    await dbConnect();
    await Promise.all([Booking.init(), InventoryDay.init(), Payment.init(), AuditLog.init()]);

    tenantId = new mongoose.Types.ObjectId();
    propertyId = new mongoose.Types.ObjectId();
    const actorUserId = new mongoose.Types.ObjectId();
    const roomTypeId = new mongoose.Types.ObjectId();
    const checkIn = new Date(Date.now() + 30 * 86400000);
    checkIn.setUTCHours(0, 0, 0, 0);
    const checkOut = new Date(checkIn.getTime() + 2 * 86400000);
    const dates = [checkIn.toISOString().slice(0, 10), new Date(checkIn.getTime() + 86400000).toISOString().slice(0, 10)];
    const createBooking = (selectedRoomTypeId = roomTypeId) => Booking.create({
      tenantId, propertyId, userId: new mongoose.Types.ObjectId().toString(),
      roomId: selectedRoomTypeId.toString(), roomTypeId: selectedRoomTypeId, checkIn, checkOut,
      guests: 1, children: 0, totalPrice: 200, currency: "USD",
      status: "confirmed", paymentStatus: "unpaid",
    });
    const cancellationInput = booking => ({
      tenantId, propertyId, bookingId: booking._id.toString(), actorUserId: actorUserId.toString(),
    });

    const inconsistentBooking = await createBooking();
    await InventoryDay.create({
      tenantId, propertyId, roomTypeId, date: dates[0],
      totalRooms: 2, availableRooms: 1, reservedRooms: 1, blockedRooms: 0,
    });
    await assert.rejects(
      cancelTenantBooking(cancellationInput(inconsistentBooking)),
      error => error && error.code === "INVENTORY_INCONSISTENT",
    );
    const [unchangedBooking, unchangedDay] = await Promise.all([
      Booking.findById(inconsistentBooking._id).lean(),
      InventoryDay.findOne({ tenantId, propertyId, roomTypeId, date: dates[0] }).lean(),
    ]);
    assert.equal(unchangedBooking.status, "confirmed");
    assert.deepEqual([unchangedDay.availableRooms, unchangedDay.reservedRooms], [1, 1]);

    const validRoomTypeId = new mongoose.Types.ObjectId();
    const validBooking = await createBooking(validRoomTypeId);
    await InventoryDay.create(dates.map(date => ({
      tenantId, propertyId, roomTypeId: validRoomTypeId, date,
      totalRooms: 2, availableRooms: 1, reservedRooms: 1, blockedRooms: 0,
    })));
    const cancelled = await cancelTenantBooking(cancellationInput(validBooking));
    assert.equal(cancelled.status, "cancelled");
    const releasedDays = await InventoryDay.find({ tenantId, propertyId, roomTypeId: validRoomTypeId }).sort({ date: 1 }).lean();
    assert.equal(releasedDays.length, 2);
    assert.ok(releasedDays.every(day => day.availableRooms === 2 && day.reservedRooms === 0));
    assert.equal(await AuditLog.countDocuments({ tenantId, propertyId, action: "booking.cancelled" }), 1);

    // Retrying a successful cancellation is idempotent and must not release inventory twice.
    const repeated = await cancelTenantBooking(cancellationInput(validBooking));
    assert.equal(repeated.status, "cancelled");
    const afterRetry = await InventoryDay.find({ tenantId, propertyId, roomTypeId: validRoomTypeId }).lean();
    assert.ok(afterRetry.every(day => day.availableRooms === 2 && day.reservedRooms === 0));
    assert.equal(await AuditLog.countDocuments({ tenantId, propertyId, action: "booking.cancelled" }), 1);
  } finally {
    if (mongoose?.connection?.readyState && tenantId) {
      await Promise.all([
        AuditLog.deleteMany({ tenantId }),
        Payment.deleteMany({ tenantId }),
        Booking.deleteMany({ tenantId }),
        InventoryDay.deleteMany({ tenantId }),
      ]);
      await mongoose.disconnect();
    }
    Module._resolveFilename = originalResolveFilename;
    Module._load = originalLoad;
    if (originalTsExtension) Module._extensions[".ts"] = originalTsExtension;
    else delete Module._extensions[".ts"];
  }
});
