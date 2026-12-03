import test from "node:test";
import assert from "node:assert/strict";
import Module from "node:module";
import path from "node:path";
import { createRequire } from "node:module";

const skipWithoutDatabase = !process.env.MONGODB_URI && process.env.CI !== "true";

test("tenant access service enforces membership and property boundaries against MongoDB", {
  skip: skipWithoutDatabase ? "MONGODB_URI is not configured; tenant access integration runs in CI" : false,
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

  let mongoose, dbConnect, resolveTenantAccess;
  let Tenant, Property, Membership;
  let tenantId;
  try {
    mongoose = projectRequire("mongoose");
    ({ default: dbConnect } = projectRequire("./src/lib/dbConnect.ts"));
    ({ resolveTenantAccess } = projectRequire("./src/lib/tenantAccess.ts"));
    ({ default: Tenant } = projectRequire("./src/models/Tenant.ts"));
    ({ default: Property } = projectRequire("./src/models/Property.ts"));
    ({ default: Membership } = projectRequire("./src/models/Membership.ts"));
    await dbConnect();
    await Promise.all([Tenant.init(), Property.init(), Membership.init()]);

    tenantId = new mongoose.Types.ObjectId();
    const ownerId = new mongoose.Types.ObjectId();
    const managerId = new mongoose.Types.ObjectId();
    const outsiderId = new mongoose.Types.ObjectId();
    const tenant = await Tenant.create({
      _id: tenantId, name: "Access Test Tenant",
      slug: `access-${tenantId.toString().slice(-8)}`,
      status: "active", primaryOwnerId: ownerId,
      defaultLocale: "en", defaultCurrency: "USD",
    });
    const propertyA = await Property.create({
      tenantId, name: "Assigned Property", slug: "assigned-property",
      status: "active", timezone: "UTC", locale: "en", currency: "USD",
      address: { city: "Test City", countryCode: "US" },
    });
    const propertyB = await Property.create({
      tenantId, name: "Unassigned Property", slug: "unassigned-property",
      status: "active", timezone: "UTC", locale: "en", currency: "USD",
      address: { city: "Test City", countryCode: "US" },
    });
    await Membership.create([
      { tenantId, userId: ownerId, role: "tenant_owner", status: "active", propertyIds: [] },
      { tenantId, userId: managerId, role: "property_manager", status: "active", propertyIds: [propertyA._id] },
    ]);

    const ownerAccess = await resolveTenantAccess({
      userId: ownerId.toString(), tenantSlug: tenant.slug,
      propertySlug: propertyB.slug, permission: "inventory:read",
    });
    assert.equal(ownerAccess.ok, true);

    const assignedAccess = await resolveTenantAccess({
      userId: managerId.toString(), tenantSlug: tenant.slug,
      propertySlug: propertyA.slug, permission: "inventory:read",
    });
    assert.equal(assignedAccess.ok, true);

    const crossPropertyAccess = await resolveTenantAccess({
      userId: managerId.toString(), tenantSlug: tenant.slug,
      propertySlug: propertyB.slug, permission: "inventory:read",
    });
    assert.equal(crossPropertyAccess.ok, false);
    assert.equal(crossPropertyAccess.reason, "permission_denied");

    const outsiderAccess = await resolveTenantAccess({
      userId: outsiderId.toString(), tenantSlug: tenant.slug,
      propertySlug: propertyA.slug, permission: "inventory:read",
    });
    assert.equal(outsiderAccess.ok, false);
    assert.equal(outsiderAccess.reason, "membership_required");

    const suspended = await Membership.create({
      tenantId, userId: outsiderId, role: "tenant_owner", status: "suspended", propertyIds: [],
    });
    assert.ok(suspended);
    const suspendedAccess = await resolveTenantAccess({
      userId: outsiderId.toString(), tenantSlug: tenant.slug,
    });
    assert.equal(suspendedAccess.ok, false);
    assert.equal(suspendedAccess.reason, "membership_required");

    // Simulate corrupted legacy data that bypassed Mongoose enum validation.
    await Membership.collection.updateOne(
      { tenantId, userId: ownerId },
      { $set: { role: "platform_superuser" } },
    );
    const malformedRoleAccess = await resolveTenantAccess({
      userId: ownerId.toString(), tenantSlug: tenant.slug,
    });
    assert.equal(malformedRoleAccess.ok, false);
    assert.equal(malformedRoleAccess.reason, "permission_denied");
  } finally {
    if (mongoose?.connection?.readyState && tenantId) {
      await Promise.all([
        Membership.deleteMany({ tenantId }),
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
