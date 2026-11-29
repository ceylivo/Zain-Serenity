import test from "node:test";
import assert from "node:assert/strict";
import Module from "node:module";
import path from "node:path";
import { createRequire } from "node:module";

const skipWithoutDatabase = !process.env.MONGODB_URI && process.env.CI !== "true";

test("assignPhysicalRoom serializes concurrent overlapping assignments on MongoDB", {
  skip: skipWithoutDatabase ? "MONGODB_URI is not configured; room assignment integration runs in CI" : false,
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

  let mongoose, dbConnect, assignPhysicalRoom, transitionBookingStay;
  let Booking, RoomType, PhysicalRoom, AuditLog, HousekeepingTask;
  let tenantId, propertyId, roomTypeId;
  try {
    mongoose = projectRequire("mongoose");
    ({ default: dbConnect } = projectRequire("./src/lib/dbConnect.ts"));
    ({ assignPhysicalRoom, transitionBookingStay } = projectRequire("./src/lib/bookingLifecycle.ts"));
    ({ default: Booking } = projectRequire("./src/models/Booking.ts"));
    ({ default: RoomType } = projectRequire("./src/models/RoomType.ts"));
    ({ default: PhysicalRoom } = projectRequire("./src/models/PhysicalRoom.ts"));
    ({ default: AuditLog } = projectRequire("./src/models/AuditLog.ts"));
    ({ default: HousekeepingTask } = projectRequire("./src/models/HousekeepingTask.ts"));
    await dbConnect();
    await Promise.all([Booking.init(), RoomType.init(), PhysicalRoom.init(), AuditLog.init(), HousekeepingTask.init()]);

    tenantId = new mongoose.Types.ObjectId();
    propertyId = new mongoose.Types.ObjectId();
    const actorUserId = new mongoose.Types.ObjectId();
    const roomType = await RoomType.create({
      tenantId, propertyId, name: "Concurrency Room", slug: `concurrency-${tenantId.toString().slice(-8)}`,
      baseNightlyRate: 100, currency: "USD", maxAdults: 2, maxChildren: 0,
      inventoryCount: 1, status: "active",
    });
    roomTypeId = roomType._id;
    const [room] = await PhysicalRoom.create([{
      tenantId, propertyId, roomTypeId, roomNumber: "C-101", status: "ready", assignmentVersion: 0,
    }]);

    const checkIn = new Date(Date.now() + 20 * 86400000);
    checkIn.setUTCHours(0, 0, 0, 0);
    const checkOut = new Date(checkIn.getTime() + 2 * 86400000);
    const bookings = await Booking.create([
      { tenantId, propertyId, userId: new mongoose.Types.ObjectId().toString(), roomId: roomTypeId.toString(), roomTypeId, checkIn, checkOut, guests: 1, children: 0, totalPrice: 200, currency: "USD", status: "confirmed", paymentStatus: "unpaid" },
      { tenantId, propertyId, userId: new mongoose.Types.ObjectId().toString(), roomId: roomTypeId.toString(), roomTypeId, checkIn, checkOut, guests: 1, children: 0, totalPrice: 200, currency: "USD", status: "confirmed", paymentStatus: "unpaid" },
    ]);

    const input = booking => ({
      tenantId, propertyId, bookingId: booking._id.toString(),
      physicalRoomId: room._id.toString(), actorUserId: actorUserId.toString(),
    });
    const results = await Promise.allSettled(bookings.map(booking => assignPhysicalRoom(input(booking))));
    assert.equal(results.filter(item => item.status === "fulfilled").length, 1);
    assert.equal(results.filter(item => item.status === "rejected").length, 1);

    const [persistedBookings, persistedRoom] = await Promise.all([
      Booking.find({ _id: { $in: bookings.map(booking => booking._id) } }).lean(),
      PhysicalRoom.findById(room._id).lean(),
    ]);
    assert.equal(persistedBookings.filter(booking => booking.physicalRoomId?.toString() === room._id.toString()).length, 1);
    assert.equal(persistedRoom.status, "ready");
    assert.equal(persistedRoom.assignmentVersion, 1);
    assert.equal(await AuditLog.countDocuments({ tenantId, propertyId, action: "booking.physical_room.assigned" }), 1);

    // Exercise the real stay lifecycle on the successfully assigned booking.
    const assignedBooking = persistedBookings.find(booking => booking.physicalRoomId?.toString() === room._id.toString());
    assert.ok(assignedBooking);
    await transitionBookingStay({
      tenantId, propertyId, bookingId: assignedBooking._id.toString(),
      actorUserId: actorUserId.toString(), action: "check_in",
    });
    const occupiedRoom = await PhysicalRoom.findById(room._id).lean();
    assert.equal(occupiedRoom.status, "occupied");

    await transitionBookingStay({
      tenantId, propertyId, bookingId: assignedBooking._id.toString(),
      actorUserId: actorUserId.toString(), action: "check_out",
    });
    const [checkedOutBooking, turnoverRoom, turnoverTasks] = await Promise.all([
      Booking.findById(assignedBooking._id).lean(),
      PhysicalRoom.findById(room._id).lean(),
      HousekeepingTask.find({ tenantId, propertyId, physicalRoomId: room._id }).lean(),
    ]);
    assert.equal(checkedOutBooking.status, "checked_out");
    assert.equal(turnoverRoom.status, "cleaning");
    assert.equal(turnoverTasks.length, 1);
    assert.equal(turnoverTasks[0].status, "open");
  } finally {
    if (mongoose?.connection?.readyState && tenantId) {
      await Promise.all([
        AuditLog.deleteMany({ tenantId }),
        HousekeepingTask.deleteMany({ tenantId }),
        Booking.deleteMany({ tenantId }),
        PhysicalRoom.deleteMany({ tenantId }),
        RoomType.deleteMany({ tenantId }),
      ]);
      await mongoose.disconnect();
    }
    Module._resolveFilename = originalResolveFilename;
    Module._load = originalLoad;
    if (originalTsExtension) Module._extensions[".ts"] = originalTsExtension;
    else delete Module._extensions[".ts"];
  }
});
