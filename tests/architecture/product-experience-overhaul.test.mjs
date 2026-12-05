import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("restores the original purple-indigo palette and premium typography", async () => {
  const css = await read("../../src/app/globals.css");
  const layout = await read("../../src/app/layout.tsx");
  const home = await read("../../src/app/page.tsx");
  assert.match(css, /--accent: #5b5ce2/);
  assert.match(css, /--accent: #9293ff/);
  assert.match(css, /--background: #0b1020/);
  assert.match(layout, /Outfit/);
  assert.match(layout, /DM_Serif_Display/);
  assert.match(home, /#10132a/);
  assert.doesNotMatch(home, /#102d2a|#173936|#245a56/);
});

test("wide display canvas scales through 2K, 4K and 8K while mobile and tablet retain dedicated rules", async () => {
  const css = await read("../../src/app/globals.css");
  assert.match(css, /min-width: 1920px/);
  assert.match(css, /max-width: min\(88vw, 1600px\)/);
  assert.match(css, /max-width: min\(82vw, 1760px\)/);
  assert.match(css, /max-width: min\(78vw, 1920px\)/);
  assert.match(css, /max-width: 639px/);
  assert.match(css, /max-width: 1023px/);
  assert.match(css, /\.zs-glass/);
  assert.match(css, /prefers-reduced-motion/);
});

test("property maps are compact by default and only load the embedded map after an explicit interaction", async () => {
  const map = await read("../../src/components/PropertyLocationMap.tsx");
  assert.match(map, /useState\(false\)/);
  assert.match(map, /expanded \?/);
  assert.match(map, /Explore map/);
  assert.match(map, /h-52 w-full/);
  assert.match(map, /loading="lazy"/);
});

test("guest messaging is tenant/property scoped, rate limited and only linked to a guest-owned booking", async () => {
  const route = await read("../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/messages/route.ts");
  const permissions = await read("../../src/lib/permissions.ts");
  const conversation = await read("../../src/models/MessageConversation.ts");
  const message = await read("../../src/models/ConversationMessage.ts");
  assert.match(route, /resolvePublicProperty/);
  assert.match(route, /resolveTenantAccess/);
  assert.match(route, /permission: "message:read"/);
  assert.match(route, /permission: "message:reply"/);
  assert.match(route, /rateLimit/);
  assert.match(route, /export async function PATCH/);
  assert.match(route, /status: body.status/);
  assert.match(route, /guestUserId: new mongoose.Types.ObjectId\(userId\)/);
  assert.match(route, /userId,/);
  assert.match(route, /\.session\(dbSession\)/);
  assert.match(route, /maxlength: 2000|text.length > 2000/);
  assert.match(permissions, /"message:read"/);
  assert.match(permissions, /"message:reply"/);
  assert.match(conversation, /tenantId: 1, propertyId: 1/);
  assert.match(message, /conversationId: 1/);
});

test("guest property pages and property workspaces expose the messaging experience", async () => {
  const page = await read("../../src/app/properties/[tenantSlug]/[propertySlug]/page.tsx");
  const shell = await read("../../src/components/WorkspaceShell.tsx");
  const inbox = await read("../../src/app/workspace/messages/page.tsx");
  const guest = await read("../../src/components/GuestPropertyMessaging.tsx");
  assert.match(page, /GuestPropertyMessaging/);
  assert.match(shell, /\/workspace\/messages/);
  assert.match(inbox, /guest conversations/i);
  assert.match(inbox, /message/);
  assert.match(guest, /Talk to your host/);
  assert.match(guest, /status === "unauthenticated"/);
});

test("saved stays remain private to the signed-in guest and discovery ranking penalizes no-shows", async () => {
  const wishlist = await read("../../src/app/api/wishlist/route.ts");
  const model = await read("../../src/models/GuestWishlistEntry.ts");
  const saveButton = await read("../../src/components/SaveStayButton.tsx");
  const ranking = await read("../../src/lib/propertyRanking.ts");
  const discovery = await read("../../src/app/api/public/properties/route.ts");
  assert.match(wishlist, /getServerSession/);
  assert.match(wishlist, /userId: new mongoose.Types.ObjectId\(id\)/);
  assert.match(wishlist, /resolvePublicProperty/);
  assert.match(model, /unique: true/);
  assert.match(saveButton, /aria-pressed/);
  assert.match(ranking, /noShowBookings/);
  assert.match(ranking, /noShows \* 1\.5/);
  assert.match(discovery, /reliabilityRows/);
  assert.match(discovery, /noShowBookings/);
});

test("platform owner command center reports guest messaging operations without exposing private message content", async () => {
  const page = await read("../../src/app/platform/page.tsx");
  assert.match(page, /MessageConversation\.countDocuments/);
  assert.match(page, /ConversationMessage\.countDocuments/);
  assert.match(page, /Open guest conversations/);
  assert.match(page, /Guest messages · 30 days/);
  assert.doesNotMatch(page, /ConversationMessage\.find/);
});
