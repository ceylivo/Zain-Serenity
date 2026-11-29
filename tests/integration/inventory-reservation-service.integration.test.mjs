import test from "node:test";
import assert from "node:assert/strict";
import Module from "node:module";
import path from "node:path";
import { createRequire } from "node:module";

const skipWithoutDatabase = !process.env.MONGODB_URI && process.env.CI !== "true";

test("inventory booking atomically reserves every night and rejects corrupted counters", {
  skip: skipWithoutDatabase ? "MONGODB_URI is not configured; booking service integration runs in CI" : false,
}, async () => {
  assert.ok(process.env.MONGODB_URI, "MONGODB_URI is required when CI=true");
  const projectRequire = createRequire(path.join(process.cwd(), "package.json"));
  const ts = projectRequire("typescript");
  const originalResolveFilename = Module._resolveFilename;
  const originalLoad = Module._load;
  const originalTsExtension = Module._extensions[".ts"];
  let mongoose, dbConnect, createInventoryBooking, InventoryReservationError;
  let Tenant, Property, RoomType, RatePlan, InventoryDay, Booking;
  let tenantId;
  const suffix = Math.random().toString(36).slice(2, 10);
  const addDays = (days) => {
    const date = new Date();
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
  };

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

  try {
    mongoose = projectRequire("mongoose");
    ({ default: dbConnect } = projectRequire("./src/lib/dbConnect.ts"));
    ({ createInventoryBooking, InventoryReservationError } = projectRequire("./src/lib/inventoryReservation.ts"));
    ({ default: Tenant } = projectRequire("./src/models/Tenant.ts"));
    ({ default: Property } = projectRequire("./src/models/Property.ts"));
    ({ default: RoomType } = projectRequire("./src/models/RoomType.ts"));
    ({ default: RatePlan } = projectRequire("./src/models/RatePlan.ts"));
    ({ default: InventoryDay } = projectRequire("./src/models/InventoryDay.ts"));
    ({ default: Booking } = projectRequire("./src/models/Booking.ts"));
    await dbConnect();
    await Promise.all([Tenant.init(), Property.init(), RoomType.init(), RatePlan.init(), InventoryDay.init(), Booking.init()]);

    tenantId = new mongoose.Types.ObjectId();
    const property = await Property.create({
      tenantId, name: "Reservation Test Property", slug: `reservation-${suffix}`,
      description: "Inventory integration fixture", status: "active", timezone: "UTC",
      locale: "en", currency: "PKR",
      address: { city: "Test City", countryCode: "PK" },
    });
    await Tenant.create({
      _id: tenantId, name: "Reservation Test Tenant", slug: `reservation-tenant-${suffix}`,
      status: "active", primaryOwnerId: new mongoose.Types.ObjectId(),
      defaultLocale: "en", defaultCurrency: "PKR",
    });
    const roomType = await RoomType.create({
      tenantId, propertyId: property._id, name: "Single Inventory Room", slug: `single-${suffix}`,
      description: "One unit only", baseNightlyRate: 1000, currency: "PKR",
      maxAdults: 2, maxChildren: 1, inventoryCount: 1, amenities: [], images: [], status: "active",
    });
    const ratePlan = await RatePlan.create({
      tenantId, propertyId: property._id, roomTypeId: roomType._id,
      name: "Standard", code: `STD-${suffix.toUpperCase()}`, description: "",
      currency: "PKR", nightlyRate: 1000, taxRatePercent: 0,
      isRefundable: true, isActive: true, minimumNights: 1,
    });
    const checkIn = new Date(`${addDays(10)}T00:00:00.000Z`);
    const checkOut = new Date(`${addDays(12)}T00:00:00.000Z`);
    const input = {
      tenantId, propertyId: property._id, userId: new mongoose.Types.ObjectId().toString(),
      roomTypeId: roomType._id.toString(), ratePlanId: ratePlan._id.toString(),
      checkIn, checkOut, timezone: "UTC", guests: 1, children: 0,
    };

    const first = await createInventoryBooking(input);
    assert.ok(first);
    assert.equal(first.totalPrice, 2000);
    const secondAttempt = await Promise.allSettled([createInventoryBooking({ ...input, userId: new mongoose.Types.ObjectId().toString() })]);
    assert.equal(secondAttempt[0].status, "rejected");
    assert.ok(secondAttempt[0].reason instanceof InventoryReservationError);
    assert.equal(secondAttempt[0].reason.code, "INSUFFICIENT_INVENTORY");
    const days = await InventoryDay.find({ tenantId, propertyId: property._id }).sort({ date: 1 }).lean();
    assert.equal(days.length, 2);
    assert.ok(days.every((day) => day.availableRooms === 0 && day.reservedRooms === 1));
    assert.equal(await Booking.countDocuments({ tenantId }), 1);

    const corruptedDate = addDays(13);
    await InventoryDay.create({
      tenantId, propertyId: property._id, roomTypeId: roomType._id, date: corruptedDate,
      totalRooms: 1, availableRooms: 1, reservedRooms: 1, blockedRooms: 0,
    });
    await assert.rejects(
      createInventoryBooking({ ...input, checkIn: new Date(`${corruptedDate}T00:00:00.000Z`), checkOut: new Date(`${addDays(14)}T00:00:00.000Z`) }),
      (error) => error instanceof InventoryReservationError && error.code === "INVENTORY_INCONSISTENT",
    );
    assert.equal(await Booking.countDocuments({ tenantId }), 1);
  } finally {
    if (mongoose?.connection?.readyState && tenantId) {
      await Promise.all([
        Booking.deleteMany({ tenantId }),
        InventoryDay.deleteMany({ tenantId }),
        RatePlan.deleteMany({ tenantId }),
        RoomType.deleteMany({ tenantId }),
        Property.deleteMany({ tenantId }),
        Tenant.deleteMany({ _id: tenantId }),
      ]);
      await mongoose.disconnect();
    }
    Module._resolveFilename = originalResolveFilename;
    Module._load = originalLoad;
    if (originalTsExtension) Module._extensions[".ts"] = originalTsExtension;
    else delete Module._extensions[".ts"];
  }
});
