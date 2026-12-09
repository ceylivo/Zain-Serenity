import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { resolveTenantAccess } from "@/lib/tenantAccess";
import { resolvePublicProperty } from "@/lib/publicProperty";
import { rateLimit } from "@/lib/rateLimiter";
import dbConnect from "@/lib/dbConnect";
import Booking from "@/models/Booking";
import MessageConversation from "@/models/MessageConversation";
import ConversationMessage from "@/models/ConversationMessage";
import User from "@/models/User";
import Membership from "@/models/Membership";
import Notification from "@/models/Notification";
import { writeAuditLog } from "@/lib/writeAuditLog";

export const runtime = "nodejs";
type Context = { params: Promise<{ tenantSlug: string; propertySlug: string }> };
const fail = (message: string, status: number) => NextResponse.json({ error: { message } }, { status });

async function resolveContext(context: Context, userId: string) {
  const { tenantSlug, propertySlug } = await context.params;
  const property = await resolvePublicProperty({ tenantSlug, propertySlug });
  if (!property.ok) return { ok: false as const, response: fail("This property is not available.", 404) };
  const staff = await resolveTenantAccess({ userId, tenantSlug, propertySlug, permission: "message:read" });
  const staffCanReply = staff.ok && staff.propertyId?.equals(property.propertyId)
    ? await resolveTenantAccess({ userId, tenantSlug, propertySlug, permission: "message:reply" })
    : null;
  return { ok: true as const, tenantSlug, propertySlug, property, staff: staff.ok && staff.propertyId?.equals(property.propertyId), canReply: Boolean(staffCanReply?.ok) };
}

export async function GET(_request: Request, context: Context) {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId || !mongoose.isValidObjectId(userId)) return fail("Sign in to view messages.", 401);
  const resolved = await resolveContext(context, userId);
  if (!resolved.ok) return resolved.response;
  await dbConnect();
  const filter = resolved.staff
    ? { tenantId: resolved.property.tenantId, propertyId: resolved.property.propertyId }
    : { tenantId: resolved.property.tenantId, propertyId: resolved.property.propertyId, guestUserId: new mongoose.Types.ObjectId(userId) };
  const conversations = await MessageConversation.find(filter).sort({ lastMessageAt: -1 }).limit(50).lean();
  const ids = conversations.map((conversation) => conversation._id);
  if (!resolved.staff && ids.length) {
    await ConversationMessage.updateMany(
      { conversationId: { $in: ids }, tenantId: resolved.property.tenantId, propertyId: resolved.property.propertyId, senderRole: "staff", readAtGuest: { $exists: false } },
      { $set: { readAtGuest: new Date() } },
    );
  }
  const [messages, guests] = await Promise.all([
    ConversationMessage.find({ conversationId: { $in: ids }, tenantId: resolved.property.tenantId, propertyId: resolved.property.propertyId }).sort({ createdAt: 1 }).limit(1500).lean(),
    User.find({ _id: { $in: [...new Set(conversations.map((conversation) => conversation.guestUserId.toString()))] } }).select("name").lean(),
  ]);
  const guestNames = new Map(guests.map((guest) => [guest._id.toString(), guest.name]));
  const data = conversations.map((conversation) => ({
    id: conversation._id.toString(),
    subject: conversation.subject,
    status: conversation.status,
    assignedTo: resolved.staff ? conversation.assignedTo?.toString() ?? null : null,
    internalNotes: resolved.staff ? (conversation.internalNotes ?? []).slice(-30).map((note) => ({ body: note.body, createdBy: note.createdBy.toString(), createdAt: note.createdAt })) : [],
    lastRespondedAt: resolved.staff ? conversation.lastRespondedAt ?? null : null,
    firstResponseMinutes: resolved.staff && conversation.firstStaffResponseAt
      ? Math.max(0, Math.round((conversation.firstStaffResponseAt.getTime() - conversation.createdAt.getTime()) / 60_000))
      : null,
    bookingId: conversation.bookingId?.toString() ?? null,
    guestUserId: conversation.guestUserId.toString(),
    guestName: guestNames.get(conversation.guestUserId.toString()) || "Guest",
    lastMessageAt: conversation.lastMessageAt,
    messages: messages.filter((message) => message.conversationId.equals(conversation._id)).slice(-30).map((message) => ({
      id: message._id.toString(), senderRole: message.senderRole, senderUserId: message.senderUserId.toString(),
      body: message.body, createdAt: message.createdAt,
      readAtGuest: message.readAtGuest ?? null, readAtStaff: message.readAtStaff ?? null,
    })),
    unreadCount: messages.filter((message) => message.conversationId.equals(conversation._id) && (resolved.staff
      ? message.senderRole === "guest" && !message.readAtStaff
      : message.senderRole === "staff" && !message.readAtGuest)).length,
  }));
  return NextResponse.json({ data, capabilities: { staff: resolved.staff, canReply: resolved.canReply } }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request, context: Context) {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId || !mongoose.isValidObjectId(userId)) return fail("Sign in before sending a message.", 401);
  const resolved = await resolveContext(context, userId);
  if (!resolved.ok) return resolved.response;
  let input: unknown;
  try { input = await request.json(); } catch { return fail("Message details must be valid JSON.", 400); }
  if (!input || typeof input !== "object" || Array.isArray(input)) return fail("A message object is required.", 422);
  const body = input as Record<string, unknown>;
  const text = typeof body.message === "string" ? body.message.trim() : "";
  const conversationId = typeof body.conversationId === "string" ? body.conversationId : "";
  const bookingId = typeof body.bookingId === "string" ? body.bookingId : "";
  if (text.length < 1 || text.length > 2000) return fail("Messages must contain between 1 and 2,000 characters.", 422);
  if (conversationId && !mongoose.isValidObjectId(conversationId)) return fail("Invalid conversation reference.", 422);
  if (bookingId && !mongoose.isValidObjectId(bookingId)) return fail("Invalid booking reference.", 422);
  const limit = await rateLimit("guest-messaging:" + userId, 30, 60 * 60 * 1000);
  if (!limit.ok) return fail("You have reached the messaging limit. Try again later.", 429);
  await dbConnect();

  if (resolved.staff && !resolved.canReply) return fail("Your role can view messages but cannot reply.", 403);
  const isStaff = resolved.staff && resolved.canReply;
  const dbSession = await mongoose.startSession();
  const responseHolder: { data?: {
    conversationId: string;
    message: { id: string; senderRole: "guest" | "staff"; body: string; createdAt: Date };
  } } = {};
  try {
    await dbSession.withTransaction(async () => {
      let conversation = conversationId
        ? await MessageConversation.findOne({
            _id: conversationId,
            tenantId: resolved.property.tenantId,
            propertyId: resolved.property.propertyId,
          }).session(dbSession)
        : null;

      if (conversationId && !conversation) throw new Error("MESSAGE_CONVERSATION_NOT_FOUND");
      if (conversation && !isStaff && conversation.guestUserId.toString() !== userId) {
        throw new Error("MESSAGE_CONVERSATION_FORBIDDEN");
      }
      if (conversation && conversation.status !== "open") {
        throw new Error("MESSAGE_CONVERSATION_CLOSED");
      }

      if (!conversation) {
        if (isStaff) throw new Error("MESSAGE_CONVERSATION_REQUIRED");
        if (bookingId) {
          const booking = await Booking.findOne({
            _id: bookingId,
            tenantId: resolved.property.tenantId,
            propertyId: resolved.property.propertyId,
            userId,
          }).select("_id").session(dbSession).lean();
          if (!booking) throw new Error("MESSAGE_BOOKING_FORBIDDEN");
        }
        const [created] = await MessageConversation.create([{
          tenantId: resolved.property.tenantId,
          propertyId: resolved.property.propertyId,
          guestUserId: new mongoose.Types.ObjectId(userId),
          ...(bookingId ? { bookingId: new mongoose.Types.ObjectId(bookingId) } : {}),
          subject: typeof body.subject === "string" ? body.subject.trim().slice(0, 120) || "Stay enquiry" : "Stay enquiry",
          status: "open",
          lastMessageAt: new Date(),
          lastMessagePreview: text.slice(0, 180),
          internalNotes: [],
        }], { session: dbSession });
        conversation = created;
      } else {
        conversation.lastMessageAt = new Date();
        conversation.lastMessagePreview = text.slice(0, 180);
        if (isStaff) {
          conversation.lastRespondedAt = new Date();
          conversation.firstStaffResponseAt ??= new Date();
        }
        await conversation.save({ session: dbSession });
      }

      const [message] = await ConversationMessage.create([{
        tenantId: resolved.property.tenantId,
        propertyId: resolved.property.propertyId,
        conversationId: conversation._id,
        senderUserId: new mongoose.Types.ObjectId(userId),
        senderRole: isStaff ? "staff" : "guest",
        body: text,
      }], { session: dbSession });

      const recipients = isStaff
        ? [conversation.guestUserId]
        : (await Membership.find({
            tenantId: resolved.property.tenantId,
            status: "active",
            $or: [
              { role: "tenant_owner" },
              {
                role: { $in: ["property_manager", "booking_manager", "receptionist"] },
                propertyIds: resolved.property.propertyId,
              },
            ],
          }).select("userId").session(dbSession).lean()).map((member) => member.userId);

      const uniqueRecipients = [...new Map(recipients.map((recipient) => [recipient.toString(), recipient])).values()]
        .filter((recipient) => recipient.toString() !== userId);
      if (uniqueRecipients.length) {
        const href = isStaff
          ? `/properties/${encodeURIComponent(resolved.tenantSlug)}/${encodeURIComponent(resolved.propertySlug)}${conversation.bookingId ? `?bookingId=${conversation.bookingId.toString()}` : ""}`
          : `/workspace/messages?tenantSlug=${encodeURIComponent(resolved.tenantSlug)}&propertySlug=${encodeURIComponent(resolved.propertySlug)}&conversationId=${conversation._id.toString()}`;
        await Notification.create(uniqueRecipients.map((recipientUserId) => ({
          recipientUserId,
          tenantId: resolved.property.tenantId,
          propertyId: resolved.property.propertyId,
          type: "message_received" as const,
          title: "New message",
          body: "A new message is waiting in your property conversation.",
          href,
          dedupeKey: `message.received:${message._id.toString()}`,
        })), { session: dbSession });
      }

      await writeAuditLog({
        tenantId: resolved.property.tenantId,
        propertyId: resolved.property.propertyId,
        actorUserId: new mongoose.Types.ObjectId(userId),
        action: "message.sent",
        resourceType: "message_conversation",
        resourceId: conversation._id.toString(),
        outcome: "success",
        metadata: { messageId: message._id.toString(), senderRole: isStaff ? "staff" : "guest" },
      }, { session: dbSession, required: true });

      responseHolder.data = {
        conversationId: conversation._id.toString(),
        message: {
          id: message._id.toString(),
          senderRole: message.senderRole,
          body: message.body,
          createdAt: message.createdAt,
        },
      };
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "MESSAGE_CONVERSATION_NOT_FOUND") return fail("This conversation could not be found.", 404);
    if (code === "MESSAGE_CONVERSATION_FORBIDDEN" || code === "MESSAGE_BOOKING_FORBIDDEN") return fail("You do not have access to this conversation.", 403);
    if (code === "MESSAGE_CONVERSATION_CLOSED") return fail("This conversation is closed. Reopen it before replying.", 409);
    if (code === "MESSAGE_CONVERSATION_REQUIRED") return fail("Select an existing guest conversation before replying.", 422);
    console.error("Message and notification transaction failed", error);
    return fail("MESSAGE_SEND_FAILED", 500);
  } finally {
    await dbSession.endSession();
  }
  if (!responseHolder.data) return fail("MESSAGE_SEND_FAILED", 500);
  return NextResponse.json({ data: responseHolder.data }, { status: 201, headers: { "Cache-Control": "no-store" } });
}


export async function PATCH(request: Request, context: Context) {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId || !mongoose.isValidObjectId(userId)) return fail("Sign in to manage conversations.", 401);
  const resolved = await resolveContext(context, userId);
  if (!resolved.ok) return resolved.response;
  if (!resolved.staff) return fail("Staff message access is required.", 403);
  let input: unknown;
  try { input = await request.json(); } catch { return fail("Conversation details must be valid JSON.", 400); }
  if (!input || typeof input !== "object" || Array.isArray(input)) return fail("A conversation status is required.", 422);
  const body = input as Record<string, unknown>;
  if (typeof body.conversationId !== "string" || !mongoose.isValidObjectId(body.conversationId)) {
    return fail("Provide a valid conversation reference.", 422);
  }
  await dbConnect();
  const scope = { _id: body.conversationId, tenantId: resolved.property.tenantId, propertyId: resolved.property.propertyId };
  if (body.action === "assign") {
    if (!resolved.canReply) return fail("Staff reply permission is required to assign conversations.", 403);
    const assigneeId = body.assignedTo === null || body.assignedTo === "" ? null : typeof body.assignedTo === "string" ? body.assignedTo : undefined;
    if (assigneeId === undefined || (assigneeId !== null && !mongoose.isValidObjectId(assigneeId))) return fail("Provide a valid staff assignee or clear the assignment.", 422);
    if (assigneeId) {
      const member = await Membership.findOne({
        tenantId: resolved.property.tenantId, userId: new mongoose.Types.ObjectId(assigneeId), status: "active",
        role: { $in: ["tenant_owner", "property_manager", "booking_manager", "receptionist"] },
        $or: [{ role: "tenant_owner" }, { propertyIds: resolved.property.propertyId }],
      }).select("_id").lean();
      if (!member) return fail("Assignee must be active staff with access to this property.", 422);
    }
    const assignmentUpdate = assigneeId
      ? { $set: { assignedTo: new mongoose.Types.ObjectId(assigneeId) } }
      : { $unset: { assignedTo: 1 } };
    const updated = await MessageConversation.findOneAndUpdate(scope, assignmentUpdate, { new: true }).select("_id assignedTo").lean();
    if (!updated) return fail("This conversation could not be found.", 404);
    await writeAuditLog({ tenantId: resolved.property.tenantId, propertyId: resolved.property.propertyId, actorUserId: new mongoose.Types.ObjectId(userId), action: "message.conversation_assigned", resourceType: "message_conversation", resourceId: updated._id.toString(), outcome: "success", metadata: { assignedTo: updated.assignedTo?.toString() ?? null } }, { required: true });
    return NextResponse.json({ data: { conversationId: updated._id.toString(), assignedTo: updated.assignedTo?.toString() ?? null } }, { headers: { "Cache-Control": "no-store" } });
  }
  if (body.action === "internal_note") {
    if (!resolved.canReply) return fail("Staff reply permission is required to add internal notes.", 403);
    const note = typeof body.note === "string" ? body.note.trim() : "";
    if (note.length < 1 || note.length > 1000) return fail("Internal notes must contain between 1 and 1,000 characters.", 422);
    const updated = await MessageConversation.findOneAndUpdate(
      scope,
      { $push: { internalNotes: { $each: [{ body: note, createdBy: new mongoose.Types.ObjectId(userId), createdAt: new Date() }], $slice: -100 } } },
      { new: true },
    ).select("_id").lean();
    if (!updated) return fail("This conversation could not be found.", 404);
    await writeAuditLog({ tenantId: resolved.property.tenantId, propertyId: resolved.property.propertyId, actorUserId: new mongoose.Types.ObjectId(userId), action: "message.internal_note_added", resourceType: "message_conversation", resourceId: updated._id.toString(), outcome: "success", metadata: { length: note.length } }, { required: true });
    return NextResponse.json({ data: { conversationId: updated._id.toString() } }, { headers: { "Cache-Control": "no-store" } });
  }
  if (body.action === "mark_read") {
    const dbSession = await mongoose.startSession();
    let conversationId = "";
    let markedRead = 0;
    try {
      await dbSession.withTransaction(async () => {
        const conversation = await MessageConversation.findOne(scope).select("_id").session(dbSession).lean();
        if (!conversation) throw new Error("MESSAGE_CONVERSATION_NOT_FOUND");
        conversationId = conversation._id.toString();
        const result = await ConversationMessage.updateMany(
          { conversationId: conversation._id, tenantId: resolved.property.tenantId, propertyId: resolved.property.propertyId, senderRole: "guest", readAtStaff: { $exists: false } },
          { $set: { readAtStaff: new Date() } },
          { session: dbSession },
        );
        markedRead = result.modifiedCount;
        await writeAuditLog({
          tenantId: resolved.property.tenantId,
          propertyId: resolved.property.propertyId,
          actorUserId: new mongoose.Types.ObjectId(userId),
          action: "message.conversation_read",
          resourceType: "message_conversation",
          resourceId: conversationId,
          outcome: "success",
          metadata: { markedRead },
        }, { session: dbSession, required: true });
      });
    } catch (error) {
      if (error instanceof Error && error.message === "MESSAGE_CONVERSATION_NOT_FOUND") {
        return fail("This conversation could not be found.", 404);
      }
      console.error("Conversation read transaction failed", error);
      return fail("CONVERSATION_READ_FAILED", 500);
    } finally {
      await dbSession.endSession();
    }
    return NextResponse.json({ data: { conversationId, markedRead } }, { headers: { "Cache-Control": "no-store" } });
  }
  if (!resolved.canReply) return fail("Staff reply permission is required to manage conversation status.", 403);
  if (body.status !== "open" && body.status !== "closed") return fail("Provide a valid conversation status.", 422);
  const dbSession = await mongoose.startSession();
  let updatedId = "";
  let updatedStatus = body.status;
  try {
    await dbSession.withTransaction(async () => {
      const updated = await MessageConversation.findOneAndUpdate(
        scope,
        { $set: { status: body.status } },
        { new: true, session: dbSession }
      ).select("_id status").lean();
      if (!updated) throw new Error("MESSAGE_CONVERSATION_NOT_FOUND");
      updatedId = updated._id.toString();
      updatedStatus = updated.status;
      await writeAuditLog({
        tenantId: resolved.property.tenantId,
        propertyId: resolved.property.propertyId,
        actorUserId: new mongoose.Types.ObjectId(userId),
        action: "message.conversation_status_changed",
        resourceType: "message_conversation",
        resourceId: updatedId,
        outcome: "success",
        metadata: { status: updatedStatus },
      }, { session: dbSession, required: true });
    });
  } catch (error) {
    if (error instanceof Error && error.message === "MESSAGE_CONVERSATION_NOT_FOUND") {
      return fail("This conversation could not be found.", 404);
    }
    console.error("Conversation status transaction failed", error);
    return fail("CONVERSATION_STATUS_UPDATE_FAILED", 500);
  } finally {
    await dbSession.endSession();
  }
  return NextResponse.json({ data: { conversationId: updatedId, status: updatedStatus } }, { headers: { "Cache-Control": "no-store" } });
}
