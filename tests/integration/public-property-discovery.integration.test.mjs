import test from "node:test";
import assert from "node:assert/strict";
import Module from "node:module";
import path from "node:path";
import { createRequire } from "node:module";

const skipWithoutDatabase = !process.env.MONGODB_URI && process.env.CI !== "true";

test("public property directory and availability endpoints expose scoped, live MongoDB data", {
  skip: skipWithoutDatabase ? "MONGODB_URI is not configured; public discovery integration runs in CI" : false,
}, async () => {
  assert.ok(process.env.MONGODB_URI, "MONGODB_URI is required when CI=true");
  const projectRequire = createRequire(path.join(process.cwd(), "package.json"));
  const ts = projectRequire("typescript");
  const originalResolveFilename = Module._resolveFilename;
  const originalLoad = Module._load;
  const originalTsExtension = Module._extensions[".ts"];
  let mongoose, dbConnect, listProperties, getAvailability;
  let Tenant, Property, RoomType, RatePlan, InventoryDay, Booking, PropertyReview;
  let tenantId;
  const suffix = Math.random().toString(36).slice(2, 10);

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
    ({ GET: listProperties } = projectRequire("./src/app/api/public/properties/route.ts"));
    ({ GET: getAvailability } = projectRequire("./src/app/api/public/tenants/[tenantSlug]/properties/[propertySlug]/availability/route.ts"));
    ({ default: Tenant } = projectRequire("./src/models/Tenant.ts"));
    ({ default: Property } = projectRequire("./src/models/Property.ts"));
    ({ default: RoomType } = projectRequire("./src/models/RoomType.ts"));
    ({ default: RatePlan } = projectRequire("./src/models/RatePlan.ts"));
    ({ default: InventoryDay } = projectRequire("./src/models/InventoryDay.ts"));
    ({ default: Booking } = projectRequire("./src/models/Booking.ts"));
    ({ default: PropertyReview } = projectRequire("./src/models/PropertyReview.ts"));
    await dbConnect();
    await Promise.all([Tenant.init(), Property.init(), RoomType.init(), RatePlan.init(), InventoryDay.init(), Booking.init(), PropertyReview.init()]);

    tenantId = new mongoose.Types.ObjectId();
    const ownerId = new mongoose.Types.ObjectId();
    const tenantSlug = `public-test-${suffix}`;
    const propertySlug = `coastal-${suffix}`;
    const tenant = await Tenant.create({
      _id: tenantId, name: "Public Test Tenant", slug: tenantSlug, status: "active",
      primaryOwnerId: ownerId, defaultLocale: "en", defaultCurrency: "PKR",
    });
    const property = await Property.create({
      tenantId, name: "Coastal Test Property", slug: propertySlug, description: "Public discovery fixture",
      status: "active", timezone: "UTC", locale: "en", currency: "PKR",
      address: { line1: "Private Street 99", city: "Discovery City", region: "Coast", countryCode: "PK" },
    });
    const roomType = await RoomType.create({
      tenantId, propertyId: property._id, name: "Ocean Room", slug: "ocean-room",
      description: "A room for integration tests", baseNightlyRate: 120, currency: "PKR",
      maxAdults: 2, maxChildren: 1, inventoryCount: 2, amenities: ["WiFi"],
      images: ["https://images.example.test/ocean-room.webp"], status: "active",
    });
    await RatePlan.create({
      tenantId, propertyId: property._id, roomTypeId: roomType._id,
      name: "Flexible", code: `FLEX-${suffix.toUpperCase()}`, currency: "PKR",
      nightlyRate: 125, taxRatePercent: 0, isRefundable: true, isActive: true,
      minimumNights: 1,
    });
    const inactiveRoom = await RoomType.create({
      tenantId, propertyId: property._id, name: "Archived Room", slug: "archived-room",
      description: "Inactive room must not affect public price sorting", baseNightlyRate: 1, currency: "PKR",
      maxAdults: 2, maxChildren: 0, inventoryCount: 1, status: "inactive",
    });
    await RatePlan.create({
      tenantId, propertyId: property._id, roomTypeId: inactiveRoom._id,
      name: "Archived Rate", code: `ARCHIVE-${suffix.toUpperCase()}`, currency: "PKR",
      nightlyRate: 1, taxRatePercent: 0, isRefundable: true, isActive: true, minimumNights: 1,
    });
    const noRateProperty = await Property.create({
      tenantId, name: "No Rate Test Property", slug: `no-rate-${suffix}`, description: "An active listing without an active rate",
      accommodationType: "hotel", status: "active", timezone: "UTC", locale: "en", currency: "PKR",
      address: { city: "Discovery City", region: "Coast", countryCode: "PK" },
    });
    const resort = await Property.create({
      tenantId, name: "Resort Test Property", slug: `resort-${suffix}`, description: "A higher priced resort fixture",
      accommodationType: "resort", status: "active", timezone: "UTC", locale: "en", currency: "PKR",
      address: { city: "Discovery City", region: "Coast", countryCode: "PK" },
    });
    const resortRoom = await RoomType.create({
      tenantId, propertyId: resort._id, name: "Resort Suite", slug: "resort-suite",
      description: "Resort room for global sorting tests", baseNightlyRate: 240, currency: "PKR",
      maxAdults: 3, maxChildren: 2, inventoryCount: 4, amenities: ["Pool"], status: "active",
    });
    await RatePlan.create({
      tenantId, propertyId: resort._id, roomTypeId: resortRoom._id,
      name: "Resort Flexible", code: `RESORT-${suffix.toUpperCase()}`, currency: "PKR",
      nightlyRate: 250, taxRatePercent: 0, isRefundable: true, isActive: true, minimumNights: 1,
    });
    await PropertyReview.create([
      { tenantId, propertyId: property._id, bookingId: new mongoose.Types.ObjectId(), userId: ownerId, rating: 3, comment: "Verified stay review for discovery ranking.", verifiedStay: true, status: "published" },
      { tenantId, propertyId: resort._id, bookingId: new mongoose.Types.ObjectId(), userId: ownerId, rating: 4.8, comment: "Excellent resort stay review for ranking.", verifiedStay: true, status: "published" },
    ]);

    await Property.create({
      tenantId, name: "Hidden Property", slug: `hidden-${suffix}`, status: "inactive",
      timezone: "UTC", locale: "en", currency: "PKR",
      address: { city: "Discovery City", countryCode: "PK" },
    });

    const directoryResponse = await listProperties(new Request("http://localhost/api/public/properties?q=Discovery%20City"));
    assert.equal(directoryResponse.status, 200);
    const directoryBody = await directoryResponse.json();
    const listed = directoryBody.data.find((item) => item.slug === propertySlug);
    assert.ok(listed);
    assert.equal(listed.coverImage, "https://images.example.test/ocean-room.webp");
    assert.deepEqual(listed.startingRate, { amount: 125, currency: "PKR" });
    assert.equal(listed.address.city, "Discovery City");
    assert.equal("line1" in listed.address, false);
    assert.equal(directoryBody.data.some((item) => item.slug.startsWith("hidden-")), false);

    const cheapestFirstPage = await listProperties(new Request("http://localhost/api/public/properties?sort=price_low&currency=PKR&limit=1&page=1"));
    const cheapestSecondPage = await listProperties(new Request("http://localhost/api/public/properties?sort=price_low&currency=PKR&limit=1&page=2"));
    const cheapestThirdPage = await listProperties(new Request("http://localhost/api/public/properties?sort=price_low&currency=PKR&limit=1&page=3"));
    const mostExpensive = await listProperties(new Request("http://localhost/api/public/properties?sort=price_high&currency=PKR&limit=1"));
    const highestRated = await listProperties(new Request("http://localhost/api/public/properties?sort=rating&limit=1"));
    const resortOnly = await listProperties(new Request("http://localhost/api/public/properties?accommodationType=resort&minPrice=200&maxPrice=300&currency=PKR"));
    const minimumRating = await listProperties(new Request("http://localhost/api/public/properties?minimumRating=4.5"));
    const priceBand = await listProperties(new Request("http://localhost/api/public/properties?minPrice=100&maxPrice=200&currency=PKR"));
    const [cheapOne, cheapTwo, cheapThree, expensiveOne, ratedOne, resortBody, ratingBody, priceBandBody] = await Promise.all([
      cheapestFirstPage.json(), cheapestSecondPage.json(), cheapestThirdPage.json(), mostExpensive.json(), highestRated.json(), resortOnly.json(), minimumRating.json(), priceBand.json(),
    ]);
    assert.equal(cheapOne.data[0].slug, propertySlug);
    assert.equal(cheapTwo.data[0].slug, resort.slug);
    assert.equal(cheapThree.data[0].slug, noRateProperty.slug);
    assert.equal(expensiveOne.data[0].slug, resort.slug);
    assert.equal(ratedOne.data[0].slug, resort.slug);
    assert.deepEqual(resortBody.data.map((item) => item.slug), [resort.slug]);
    assert.deepEqual(ratingBody.data.map((item) => item.slug), [resort.slug]);
    assert.deepEqual(priceBandBody.data.map((item) => item.slug), [propertySlug]);
    const invalidSort = await listProperties(new Request("http://localhost/api/public/properties?sort=arbitrary"));
    const invalidCurrency = await listProperties(new Request("http://localhost/api/public/properties?sort=price_low&currency=not-a-currency"));
    assert.equal(invalidSort.status, 422);
    assert.equal(invalidCurrency.status, 422);

    await InventoryDay.create([
      { tenantId, propertyId: property._id, roomTypeId: roomType._id, date: "2026-12-10", totalRooms: 2, availableRooms: 2, reservedRooms: 0, blockedRooms: 0 },
      { tenantId, propertyId: property._id, roomTypeId: roomType._id, date: "2026-12-11", totalRooms: 2, availableRooms: 2, reservedRooms: 0, blockedRooms: 0 },
    ]);
    await Booking.create({
      tenantId, propertyId: property._id, userId: new mongoose.Types.ObjectId().toString(),
      roomId: roomType._id.toString(), roomTypeId: roomType._id,
      checkIn: new Date("2026-12-11T00:00:00.000Z"),
      checkOut: new Date("2026-12-12T00:00:00.000Z"),
      guests: 1, children: 0, totalPrice: 125, currency: "PKR",
      status: "confirmed", paymentStatus: "unpaid",
    });

    const blockedProperty = await Property.create({
      tenantId, name: "Newest Fully Blocked Property", slug: `blocked-${suffix}`,
      description: "This newer property must be removed before directory pagination.",
      status: "active", timezone: "UTC", locale: "en", currency: "PKR",
      address: { city: "Discovery City", region: "Coast", countryCode: "PK" },
    });
    const blockedRoom = await RoomType.create({
      tenantId, propertyId: blockedProperty._id, name: "Blocked Room", slug: `blocked-room-${suffix}`,
      description: "No inventory on the requested dates", baseNightlyRate: 90, currency: "PKR",
      maxAdults: 3, maxChildren: 0, inventoryCount: 1, status: "active",
    });
    await RatePlan.create({
      tenantId, propertyId: blockedProperty._id, roomTypeId: blockedRoom._id,
      name: "Blocked Flexible", code: `BLOCKED-${suffix.toUpperCase()}`, currency: "PKR",
      nightlyRate: 90, taxRatePercent: 0, isRefundable: true, isActive: true, minimumNights: 1,
    });
    await InventoryDay.create([
      { tenantId, propertyId: blockedProperty._id, roomTypeId: blockedRoom._id, date: "2026-12-10", totalRooms: 1, availableRooms: 0, reservedRooms: 0, blockedRooms: 1 },
      { tenantId, propertyId: blockedProperty._id, roomTypeId: blockedRoom._id, date: "2026-12-11", totalRooms: 1, availableRooms: 0, reservedRooms: 0, blockedRooms: 1 },
    ]);

    const taxedLowProperty = await Property.create({
      tenantId, name: "Low Nightly High Tax", slug: `taxed-low-${suffix}`,
      description: "Low nightly rate with a higher configured tax for total-stay sorting.",
      status: "active", timezone: "UTC", locale: "en", currency: "PKR",
      address: { city: "Discovery City", region: "Coast", countryCode: "PK" },
    });
    const taxedLowRoom = await RoomType.create({
      tenantId, propertyId: taxedLowProperty._id, name: "Taxed Room", slug: `taxed-room-${suffix}`,
      description: "Taxed total-stay sort fixture", baseNightlyRate: 100, currency: "PKR",
      maxAdults: 3, maxChildren: 0, inventoryCount: 2, status: "active",
    });
    await RatePlan.create({
      tenantId, propertyId: taxedLowProperty._id, roomTypeId: taxedLowRoom._id,
      name: "High Tax", code: `TAXED-${suffix.toUpperCase()}`, currency: "PKR",
      nightlyRate: 100, taxRatePercent: 100, isRefundable: true, isActive: true, minimumNights: 1,
    });

    const higherNightlyProperty = await Property.create({
      tenantId, name: "Higher Nightly Lower Total", slug: `higher-nightly-${suffix}`,
      description: "Higher nightly rate but lower tax-inclusive total.",
      status: "active", timezone: "UTC", locale: "en", currency: "PKR",
      address: { city: "Discovery City", region: "Coast", countryCode: "PK" },
    });
    const higherNightlyRoom = await RoomType.create({
      tenantId, propertyId: higherNightlyProperty._id, name: "Lower Tax Room", slug: `lower-tax-room-${suffix}`,
      description: "Lower total-stay sort fixture", baseNightlyRate: 150, currency: "PKR",
      maxAdults: 3, maxChildren: 0, inventoryCount: 2, status: "active",
    });
    await RatePlan.create({
      tenantId, propertyId: higherNightlyProperty._id, roomTypeId: higherNightlyRoom._id,
      name: "No Tax", code: `NO-TAX-${suffix.toUpperCase()}`, currency: "PKR",
      nightlyRate: 150, taxRatePercent: 0, isRefundable: true, isActive: true, minimumNights: 1,
    });

    const totalFirst = await listProperties(new Request("http://localhost/api/public/properties?sort=total_low&currency=PKR&checkIn=2026-12-10&checkOut=2026-12-12&guests=3&limit=1&page=1"));
    const totalSecond = await listProperties(new Request("http://localhost/api/public/properties?sort=total_low&currency=PKR&checkIn=2026-12-10&checkOut=2026-12-12&guests=3&limit=1&page=2"));
    const nightlyFirst = await listProperties(new Request("http://localhost/api/public/properties?sort=price_low&currency=PKR&checkIn=2026-12-10&checkOut=2026-12-12&guests=3&limit=1&page=1"));
    const [totalFirstBody, totalSecondBody, nightlyFirstBody] = await Promise.all([totalFirst.json(), totalSecond.json(), nightlyFirst.json()]);
    assert.equal(totalFirstBody.data[0]?.slug, higherNightlyProperty.slug);
    assert.deepEqual(totalFirstBody.data[0]?.startingStayTotal, { amount: 300, currency: "PKR" });
    assert.equal(totalSecondBody.data[0]?.slug, taxedLowProperty.slug);
    assert.deepEqual(totalSecondBody.data[0]?.startingStayTotal, { amount: 400, currency: "PKR" });
    assert.equal(nightlyFirstBody.data[0]?.slug, taxedLowProperty.slug);

    const filteredAvailability = await listProperties(new Request("http://localhost/api/public/properties?checkIn=2026-12-10&checkOut=2026-12-12&guests=3&limit=1&page=1"));
    const filteredAvailabilityBody = await filteredAvailability.json();
    assert.equal(filteredAvailability.status, 200);
    assert.equal(filteredAvailabilityBody.data[0]?.slug, resort.slug);
    assert.equal(filteredAvailabilityBody.pagination.total, 1);
    assert.equal(filteredAvailabilityBody.pagination.searchCapped, false);

    const availabilityResponse = await getAvailability(
      new Request("http://localhost/api/public/availability?startDate=2026-12-10&endDate=2026-12-11"),
      { params: Promise.resolve({ tenantSlug, propertySlug }) },
    );
    assert.equal(availabilityResponse.status, 200);
    const availabilityBody = await availabilityResponse.json();
    assert.deepEqual(availabilityBody.data.roomTypes[0].nights, [
      { date: "2026-12-10", inventoryConsistent: true, availableRooms: 2 },
      { date: "2026-12-11", inventoryConsistent: true, availableRooms: 1 },
    ]);

    await InventoryDay.updateOne(
      { tenantId, propertyId: property._id, roomTypeId: roomType._id, date: "2026-12-10" },
      { $set: { availableRooms: 5 } },
    );
    const inconsistentResponse = await getAvailability(
      new Request("http://localhost/api/public/availability?startDate=2026-12-10&endDate=2026-12-11"),
      { params: Promise.resolve({ tenantSlug, propertySlug }) },
    );
    const inconsistentBody = await inconsistentResponse.json();
    assert.equal(inconsistentResponse.status, 200);
    assert.equal(inconsistentBody.data.roomTypes[0].available, false);
    assert.deepEqual(inconsistentBody.data.roomTypes[0].nights[0], {
      date: "2026-12-10", inventoryConsistent: false, availableRooms: 0,
    });
  } finally {
    if (mongoose?.connection?.readyState && tenantId) {
      await Promise.all([
        PropertyReview.deleteMany({ tenantId }),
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
