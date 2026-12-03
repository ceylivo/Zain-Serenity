import Module from "node:module";
import path from "node:path";
import { createRequire } from "node:module";

export default async function globalSetup() {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is required for browser E2E fixtures");
  const projectRequire = createRequire(path.join(process.cwd(), "package.json"));
  const ts = projectRequire("typescript");
  const originalResolveFilename = Module._resolveFilename;
  const originalTsExtension = Module._extensions[".ts"];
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
  let tenantId;
  let Tenant, Property, RoomType, RatePlan, User, PaymentSettings, InventoryDay, Booking, Payment, AuditLog;
  let testUserEmail;
  try {
    mongoose = projectRequire("mongoose");
    Tenant = projectRequire("./src/models/Tenant.ts").default;
    Property = projectRequire("./src/models/Property.ts").default;
    RoomType = projectRequire("./src/models/RoomType.ts").default;
    RatePlan = projectRequire("./src/models/RatePlan.ts").default;
    User = projectRequire("./src/models/User.ts").default;
    PaymentSettings = projectRequire("./src/models/PaymentSettings.ts").default;
    InventoryDay = projectRequire("./src/models/InventoryDay.ts").default;
    Booking = projectRequire("./src/models/Booking.ts").default;
    Payment = projectRequire("./src/models/Payment.ts").default;
    AuditLog = projectRequire("./src/models/AuditLog.ts").default;
    await mongoose.connect(process.env.MONGODB_URI);
    const suffix = `${process.env.GITHUB_RUN_ID ?? "local"}-${process.pid}-${Date.now().toString(36)}`.toLowerCase().replace(/[^a-z0-9-]/g, "-").slice(-48);
    const tenantSlug = `e2e-${suffix}`.slice(0, 63);
    const propertySlug = `playwright-fixture-${suffix}`.slice(0, 63);
    const ownerId = new mongoose.Types.ObjectId();
    const tenant = await Tenant.create({
      name: "Playwright E2E Fixture",
      slug: tenantSlug,
      status: "active",
      primaryOwnerId: ownerId,
      defaultLocale: "en",
      defaultCurrency: "PKR",
    });
    tenantId = tenant._id;
    const property = await Property.create({
      tenantId,
      name: "Playwright Fixture Property",
      slug: propertySlug,
      description: "Automated browser test fixture",
      status: "active",
      timezone: "UTC",
      locale: "en",
      currency: "PKR",
      address: { city: "Test City", countryCode: "PK" },
    });
    const room = await RoomType.create({
      tenantId,
      propertyId: property._id,
      name: "E2E Standard Room",
      slug: "e2e-standard-room",
      description: "Browser test room",
      baseNightlyRate: 100,
      currency: "PKR",
      maxAdults: 2,
      maxChildren: 1,
      inventoryCount: 2,
      amenities: ["WiFi"],
      images: [],
      status: "active",
    });
    await RatePlan.create({
      tenantId,
      propertyId: property._id,
      roomTypeId: room._id,
      name: "E2E Flexible",
      code: `E2E-${suffix.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(-20)}`,
      description: "Browser test rate",
      currency: "PKR",
      nightlyRate: 100,
      taxRatePercent: 0,
      isRefundable: true,
      isActive: true,
      minimumNights: 1,
    });
    const bcrypt = projectRequire("bcryptjs");
    testUserEmail = `e2e-${suffix}@example.test`;
    const testPassword = `E2ePass-${suffix}-42`;
    await User.create({
      name: "Playwright Guest",
      email: testUserEmail,
      passwordHash: await bcrypt.hash(testPassword, 10),
      role: "customer",
      isVerified: true,
    });
    await PaymentSettings.create({
      tenantId,
      propertyId: property._id,
      enabledMethods: ["bank_transfer"],
      bankTransfer: {
        bankName: "Playwright Test Bank",
        accountTitle: "Zain Serenity Test",
        accountNumber: "000123456789",
        instructions: "Use this test-only account detail for the automated booking journey.",
      },
    });
    process.env.E2E_USER_EMAIL = testUserEmail;
    process.env.E2E_USER_PASSWORD = testPassword;
    process.env.E2E_TENANT_SLUG = tenantSlug;
    process.env.E2E_PROPERTY_SLUG = propertySlug;
  } catch (error) {
    if (mongoose?.connection?.readyState) {
      if (tenantId) {
        await Promise.allSettled([
          AuditLog?.deleteMany({ tenantId }),
          Payment?.deleteMany({ tenantId }),
          Booking?.deleteMany({ tenantId }),
          InventoryDay?.deleteMany({ tenantId }),
          PaymentSettings?.deleteMany({ tenantId }),
          User?.deleteOne({ email: testUserEmail }),
          RatePlan?.deleteMany({ tenantId }),
          RoomType?.deleteMany({ tenantId }),
          Property?.deleteMany({ tenantId }),
          Tenant?.deleteOne({ _id: tenantId }),
        ]);
      }
      await mongoose.disconnect();
    }
    throw error;
  } finally {
    Module._resolveFilename = originalResolveFilename;
    if (originalTsExtension) Module._extensions[".ts"] = originalTsExtension;
    else delete Module._extensions[".ts"];
  }

  return async () => {
    const projectRequire = createRequire(path.join(process.cwd(), "package.json"));
    const ts = projectRequire("typescript");
    const originalResolveFilename = Module._resolveFilename;
    const originalTsExtension = Module._extensions[".ts"];
    Module._extensions[".ts"] = function(module, filename) {
      const source = projectRequire("node:fs").readFileSync(filename, "utf8");
      const output = ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true, moduleResolution: ts.ModuleResolutionKind.Node10 },
        fileName: filename,
      }).outputText;
      module._compile(output, filename);
    };
    try {
      const Tenant = projectRequire("./src/models/Tenant.ts").default;
      const Property = projectRequire("./src/models/Property.ts").default;
      const RoomType = projectRequire("./src/models/RoomType.ts").default;
      const RatePlan = projectRequire("./src/models/RatePlan.ts").default;
      const User = projectRequire("./src/models/User.ts").default;
      const PaymentSettings = projectRequire("./src/models/PaymentSettings.ts").default;
      const InventoryDay = projectRequire("./src/models/InventoryDay.ts").default;
      const Booking = projectRequire("./src/models/Booking.ts").default;
      const Payment = projectRequire("./src/models/Payment.ts").default;
      const AuditLog = projectRequire("./src/models/AuditLog.ts").default;
      await Promise.all([
        AuditLog.deleteMany({ tenantId }),
        Payment.deleteMany({ tenantId }),
        Booking.deleteMany({ tenantId }),
        InventoryDay.deleteMany({ tenantId }),
        PaymentSettings.deleteMany({ tenantId }),
        User.deleteOne({ email: testUserEmail }),
        RatePlan.deleteMany({ tenantId }),
        RoomType.deleteMany({ tenantId }),
        Property.deleteMany({ tenantId }),
        Tenant.deleteOne({ _id: tenantId }),
      ]);
      await mongoose.disconnect();
    } finally {
      Module._resolveFilename = originalResolveFilename;
      if (originalTsExtension) Module._extensions[".ts"] = originalTsExtension;
      else delete Module._extensions[".ts"];
    }
  };
}
