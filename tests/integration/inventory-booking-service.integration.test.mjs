import test from "node:test";
import assert from "node:assert/strict";
import Module from "node:module";
import path from "node:path";
import { createRequire } from "node:module";

const skipWithoutDatabase = !process.env.MONGODB_URI && process.env.CI !== "true";

test("createInventoryBooking enforces real MongoDB reservation and rollback behavior", {
  skip: skipWithoutDatabase ? "MONGODB_URI is not configured; service integration runs in CI" : false,
}, async () => {
  assert.ok(process.env.MONGODB_URI, "MONGODB_URI is required when CI=true");

  const projectRequire = createRequire(path.join(process.cwd(), "package.json"));
  const ts = projectRequire("typescript");
  const originalResolveFilename = Module._resolveFilename;
  const originalLoad = Module._load;
  const originalTsExtension = Module._extensions[".ts"];

  Module._resolveFilename = function(request, parent, isMain, options) {
    if (request.startsWith("@/")) {
      request = path.join(process.cwd(), "src", request.slice(2));
    }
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
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
        moduleResolution: ts.ModuleResolutionKind.Node10,
      },
      fileName: filename,
    }).outputText;
    module._compile(output, filename);
  };

  let mongoose;
  let dbConnect;
  let createInventoryBooking;
  let InventoryDay;
  let RoomType;
  let RatePlan;
  let Booking;
  const tenantIds = [];

  try {
    mongoose = projectRequire("mongoose");
    ({ default: dbConnect } = projectRequire("./src/lib/dbConnect.ts"));
    ({ createInventoryBooking } = projectRequire("./src/lib/inventoryReservation.ts"));
    ({ default: InventoryDay } = projectRequire("./src/models/InventoryDay.ts"));
    ({ default: RoomType } = projectRequire("./src/models/RoomType.ts"));
    ({ default: RatePlan } = projectRequire("./src/models/RatePlan.ts"));
    ({ default: Booking } = projectRequire("./src/models/Booking.ts"));

    await dbConnect();
    await Promise.all([
      InventoryDay.init(), RoomType.init(), RatePlan.init(), Booking.init(),
    ]);

    const makeFixture = async (inventoryCount) => {
      const tenantId = new mongoose.Types.ObjectId();
      tenantIds.push(tenantId);
      const propertyId = new mongoose.Types.ObjectId();
      const userId = new mongoose.Types.ObjectId().toString();
      const roomType = await RoomType.create({
        tenantId, propertyId, name: "Integration Room", slug: `integration-${tenantId.toString().slice(-8)}`,
        baseNightlyRate: 100, currency: "USD", maxAdults: 3, maxChildren: 2,
        inventoryCount, status: "active",
      });
      const ratePlan = await RatePlan.create({
        tenantId, propertyId, roomTypeId: roomType._id,
        name: "Integration Flexible", code: `IT-${tenantId.toString().slice(-8)}`,
        currency: "USD", nightlyRate: 100, taxRatePercent: 10,
        isRefundable: true, isActive: true, minimumNights: 1,
      });
      const checkIn = new Date(Date.now() + 10 * 86400000);
      checkIn.setUTCHours(0, 0, 0, 0);
      const checkOut = new Date(checkIn.getTime() + 2 * 86400000);
      return {
        tenantId, propertyId, userId, roomType, ratePlan, checkIn, checkOut,
        input: {
          tenantId, propertyId, userId, roomTypeId: roomType._id.toString(),
          ratePlanId: ratePlan._id.toString(), checkIn, checkOut,
          timezone: "UTC", guests: 2, children: 0,
        },
      };
    };

    // Successful service call: actual Mongoose models, inventory rows and booking document.
    const success = await makeFixture(2);
    const created = await createInventoryBooking(success.input);
    assert.ok(created?._id, "service must return the persisted booking");
    assert.equal(created.status, "pending");
    assert.equal(created.paymentStatus, "unpaid");
    assert.equal(created.pricing.total, 220);
    const successDays = await InventoryDay.find({
      tenantId: success.tenantId, propertyId: success.propertyId,
    }).sort({ date: 1 }).lean();
    assert.equal(successDays.length, 2);
    assert.deepEqual(successDays.map(day => [day.availableRooms, day.reservedRooms]), [[1, 1], [1, 1]]);

    // Two real service calls compete for one room-night. Exactly one may commit.
    const concurrent = await makeFixture(1);
    const outcomes = await Promise.allSettled([
      createInventoryBooking(concurrent.input),
      createInventoryBooking(concurrent.input),
    ]);
    assert.equal(outcomes.filter(item => item.status === "fulfilled").length, 1);
    assert.equal(outcomes.filter(item => item.status === "rejected").length, 1);
    const concurrentDays = await InventoryDay.find({
      tenantId: concurrent.tenantId, propertyId: concurrent.propertyId,
    }).lean();
    assert.equal(concurrentDays.length, 2);
    assert.ok(concurrentDays.every(day => day.availableRooms === 0 && day.reservedRooms === 1));
    assert.equal(await Booking.countDocuments({
      tenantId: concurrent.tenantId, propertyId: concurrent.propertyId,
    }), 1);

    // The first night claim must roll back when the second night has no capacity.
    const rollback = await makeFixture(1);
    const firstNight = rollback.checkIn.toISOString().slice(0, 10);
    const secondNight = new Date(rollback.checkIn.getTime() + 86400000).toISOString().slice(0, 10);
    await InventoryDay.create([
      {
        tenantId: rollback.tenantId, propertyId: rollback.propertyId, roomTypeId: rollback.roomType._id,
        date: firstNight, totalRooms: 1, availableRooms: 1, reservedRooms: 0, blockedRooms: 0,
      },
      {
        tenantId: rollback.tenantId, propertyId: rollback.propertyId, roomTypeId: rollback.roomType._id,
        date: secondNight, totalRooms: 1, availableRooms: 0, reservedRooms: 1, blockedRooms: 0,
      },
    ]);
    await assert.rejects(
      createInventoryBooking(rollback.input),
      error => error && error.code === "INSUFFICIENT_INVENTORY",
    );
    const rollbackDays = await InventoryDay.find({
      tenantId: rollback.tenantId, propertyId: rollback.propertyId,
    }).sort({ date: 1 }).lean();
    assert.deepEqual(rollbackDays.map(day => [day.availableRooms, day.reservedRooms]), [[1, 0], [0, 1]]);
    assert.equal(await Booking.countDocuments({
      tenantId: rollback.tenantId, propertyId: rollback.propertyId,
    }), 0);

    // Counter drift must fail closed and must not create a booking.
    const corrupted = await makeFixture(1);
    const corruptedDate = corrupted.checkIn.toISOString().slice(0, 10);
    await InventoryDay.create({
      tenantId: corrupted.tenantId, propertyId: corrupted.propertyId,
      roomTypeId: corrupted.roomType._id, date: corruptedDate,
      totalRooms: 1, availableRooms: 1, reservedRooms: 1, blockedRooms: 0,
    });
    await assert.rejects(
      createInventoryBooking(corrupted.input),
      error => error && error.code === "INVENTORY_INCONSISTENT",
    );
    assert.equal(await Booking.countDocuments({
      tenantId: corrupted.tenantId, propertyId: corrupted.propertyId,
    }), 0);

    // Invalid property-local date is rejected before any inventory mutation.
    const invalid = await makeFixture(1);
    const yesterday = new Date();
    yesterday.setUTCDate(yesterday.getUTCDate() - 1);
    yesterday.setUTCHours(0, 0, 0, 0);
    await assert.rejects(
      createInventoryBooking({ ...invalid.input, checkIn: yesterday, checkOut: new Date(yesterday.getTime() + 86400000) }),
      error => error && error.code === "INVALID_STAY",
    );
    assert.equal(await InventoryDay.countDocuments({
      tenantId: invalid.tenantId, propertyId: invalid.propertyId,
    }), 0);
    await assert.rejects(
      createInventoryBooking({ ...invalid.input, timezone: "Invalid/Property_Zone" }),
      error => error && error.code === "INVALID_STAY",
    );
    assert.equal(await InventoryDay.countDocuments({
      tenantId: invalid.tenantId, propertyId: invalid.propertyId,
    }), 0);
  } finally {
    if (mongoose?.connection?.readyState) {
      for (const tenantId of tenantIds) {
        await Promise.all([
          Booking.deleteMany({ tenantId }),
          InventoryDay.deleteMany({ tenantId }),
          RoomType.deleteMany({ tenantId }),
          RatePlan.deleteMany({ tenantId }),
        ]);
      }
      await mongoose.disconnect();
    }
    Module._resolveFilename = originalResolveFilename;
    Module._load = originalLoad;
    if (originalTsExtension) Module._extensions[".ts"] = originalTsExtension;
    else delete Module._extensions[".ts"];
  }
});
