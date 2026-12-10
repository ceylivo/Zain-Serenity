import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const read = path => readFile(new URL(path, import.meta.url), "utf8");
const listingApi=await readFile(new URL("../../src/app/api/public/properties/route.ts",import.meta.url),"utf8");const directory=await readFile(new URL("../../src/components/PropertyDirectory.tsx",import.meta.url),"utf8");const directoryPage=await readFile(new URL("../../src/app/properties/page.tsx",import.meta.url),"utf8");const detailPage=await readFile(new URL("../../src/app/properties/[tenantSlug]/[propertySlug]/page.tsx",import.meta.url),"utf8");const homepage=await readFile(new URL("../../src/app/page.tsx",import.meta.url),"utf8");const navbar=await readFile(new URL("../../src/components/Navbar.tsx",import.meta.url),"utf8");
test("public directory lists only active properties belonging to active tenants and applies live stay filters",()=>{assert.match(listingApi,/from:Tenant\.collection\.name/);assert.match(listingApi,/"tenantRecord\.status":"active"/);assert.match(listingApi,/escapeRegex/);assert.match(listingApi,/RoomType\.find/);assert.match(listingApi,/RatePlan\.find/);assert.ok(listingApi.includes("propertyScopes=allProperties.map"));assert.ok(listingApi.includes('RoomType.find({$or:propertyScopes,status:"active"})'));assert.ok(listingApi.includes('RatePlan.find({$or:propertyScopes,isActive:true})'));assert.match(listingApi,/InventoryDay\.find/);assert.match(listingApi,/bookingSource:"online"/);assert.match(listingApi,/minimumNights<=nights/);assert.match(listingApi,/coverImage/);assert.match(listingApi,/startingRate/);assert.match(listingApi,/rate\.currency!==currencyById\.get\(key\)/);assert.match(listingApi,/address:\{city:"\$address\.city",region:"\$address\.region",countryCode:"\$address\.countryCode"\}/);assert.doesNotMatch(listingApi,/address\.line1/);assert.match(listingApi,/rankProperties/);assert.match(listingApi,/Property\.aggregate/);assert.match(listingApi,/\$facet/);assert.match(listingApi,/\$skip:checkIn\?0:\(page-1\)\*limit/);assert.match(listingApi,/\$limit:checkIn\?500:limit/);assert.match(listingApi,/globallySorted\.slice\(\(page-1\)\*limit,page\*limit\)/);assert.match(listingApi,/searchCapped/);assert.match(listingApi,/scope:sortBy==="recommended"\?"current_page_candidates":"global_before_pagination"/);assert.match(listingApi,/sortBy==="price_low"/);assert.match(listingApi,/sortBy==="price_high"/);assert.match(listingApi,/needsRateStats/);assert.match(listingApi,/needsReviewStats/);assert.match(listingApi,/activeRoom\.0/);assert.match(listingApi,/estimateStayTotal/);assert.match(listingApi,/\$\$tenantId/);assert.match(listingApi,/\$\$propertyId/);assert.match(listingApi,/activeRoom\.0/);assert.match(listingApi,/\$\$roomTypeId/);assert.match(listingApi,/minimumRating/);assert.match(listingApi,/minPrice/);assert.match(listingApi,/maxPrice/);assert.match(listingApi,/accommodationType/);assert.match(listingApi,/global_before_pagination/);assert.match(listingApi,/startingStayTotalByProperty/);assert.match(listingApi,/percentageOfMinorUnits/);assert.match(directory,/startingStayTotal/);assert.match(directory,/cheapestTotalStay/);assert.match(listingApi,/Cache-Control.*no-store/);});
test("public directory provides debounced search, cancellation, pagination and empty/error states",async()=>{assert.match(directory,/\/api\/public\/properties/);assert.match(directory,/AbortController/);assert.match(directory,/setTimeout\(\(\) =>/);assert.match(directory,/t\("directory\.previous"\)/);assert.match(directory,/t\("directory\.next"\)/);assert.match(directory,/t\("directory\.emptyTitle"\)/);assert.match(directory,/property\.coverImage/);assert.match(directory,/directory\.accommodationType/);assert.match(directory,/directory\.minimumPrice/);assert.match(directory,/directory\.maximumPrice/);assert.match(directory,/directory\.sortPriceLow/);assert.match(directory,/directory\.globalSortNote/);assert.match(directory,/availabilitySearchCapped/);assert.match(directory,/router\.replace\(nextSearch/);assert.match(directory,/window\.addEventListener\("popstate"/);assert.match(directory,/params\.set\("accommodationType"/);assert.match(directory,/params\.set\("minimumRating"/);assert.match(directory,/searchParams\.get\("sort"\)/);assert.match(directory,/searchParams\.get\("minimumRating"\)/);assert.match(directory,/property\.startingRate/);assert.match(directory,/role="alert"/);assert.match(directoryPage,/PropertyDirectory/);const messages=await readFile(new URL("../../src/lib/localeMessages.ts",import.meta.url),"utf8");assert.match(messages,/"directory\.previous": "Previous"/);assert.match(messages,/"directory\.next": "Next"/);assert.match(messages,/"directory\.emptyTitle": "No stays match this search"/);});
test("public property detail is scoped to active tenant/property and publishes only active room and rate records",()=>{assert.match(detailPage,/resolvePublicProperty\(\{ tenantSlug, propertySlug \}\)/);assert.match(detailPage,/status: "active"/);assert.match(detailPage,/isActive: true/);assert.match(detailPage,/tenantId: resolved\.tenantId, propertyId: resolved\.propertyId/);assert.match(detailPage,/\/book\//);assert.match(detailPage,/notFound\(\)/);});
test("homepage and public navigation link customers to the SaaS property directory",()=>{assert.match(homepage,/href="\/properties"/);assert.match(navbar,/\/properties/);});
test("property accommodation type is captured at onboarding and filters are server validated", async () => {
  const propertyModel = await readFile(new URL("../../src/models/Property.ts", import.meta.url), "utf8");
  const propertyApi = await readFile(new URL("../../src/app/api/tenants/[tenantSlug]/properties/route.ts", import.meta.url), "utf8");
  const setupPage = await readFile(new URL("../../src/app/workspace/setup/page.tsx", import.meta.url), "utf8");
  const locales = await readFile(new URL("../../src/lib/localeMessages.ts", import.meta.url), "utf8");
  assert.match(propertyModel,/accommodationType: \{ type: String, enum: \["hotel", "resort", "guesthouse", "hostel", "apartment", "villa", "other"\]/);
  assert.ok(propertyApi.includes("Choose a supported accommodation type"));
  assert.ok(propertyApi.includes("accommodationType,"));
  assert.ok(setupPage.includes("Accommodation type"));
  assert.ok(setupPage.includes("accommodationType,"));
  assert.equal((locales.match(/"directory\.sortPriceLow"/g) ?? []).length, 2);
  assert.equal((locales.match(/"directory\.type\.guesthouse"/g) ?? []).length, 2);
});

test("tax-inclusive total-stay sorting is currency-scoped, date-bound and global before pagination", async () => {
  const route = await read("../../src/app/api/public/properties/route.ts");
  const directory = await read("../../src/components/PropertyDirectory.tsx");
  const messages = await read("../../src/lib/localeMessages.ts");
  assert.match(route, /"total_low"/);
  assert.match(route, /sortBy==="total_low"&&\(!checkIn\|\|!checkOut\)/);
  assert.match(route, /availableRoomKeys\.has\(propertyId\+":"\+rate\.roomTypeId\.toString\(\)\)/);
  assert.match(route, /estimateStayTotal\(rate\.nightlyRate,nights,rate\.currency,rate\.taxRatePercent/);
  assert.match(route, /stayTotalSortByProperty\.get\(a\._id\.toString\(\)\)/);
  assert.match(directory, /value="total_low" disabled=\{!checkIn \|\| !checkOut\}/);
  assert.match(directory, /property\.startingStayTotal\.amount/);
  assert.match(directory, /item\.startingStayTotal\.amount/);
  assert.match(directory, /directory\.estimatedStayTotal/);
  assert.match(messages, /"directory\.sortTotalLow": "Lowest estimated total stay"/);
  assert.match(messages, /"directory\.sortTotalLow": "قیام کی کم ترین تخمینی مجموعی قیمت"/);
});
