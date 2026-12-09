import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import dbConnect from "@/lib/dbConnect";
import { rateLimit } from "@/lib/rateLimiter";
import User from "@/models/User";
import Booking from "@/models/Booking";
import Payment from "@/models/Payment";
import Refund from "@/models/Refund";
import MessageConversation from "@/models/MessageConversation";
import ConversationMessage from "@/models/ConversationMessage";
import GuestServiceRequest from "@/models/GuestServiceRequest";
import PropertyReview from "@/models/PropertyReview";
import GuestWishlistEntry from "@/models/GuestWishlistEntry";
import Notification from "@/models/Notification";
import GuestCRMProfile from "@/models/GuestCRMProfile";

export const runtime = "nodejs";

export async function GET() {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId || !mongoose.isValidObjectId(userId)) {
    return NextResponse.json({ error: { code: "UNAUTHENTICATED", message: "Sign in to export your account data." } }, { status: 401 });
  }
  const limit = await rateLimit(`account-export:${userId}`, 2, 60 * 60_000);
  if (!limit.ok) {
    return NextResponse.json({ error: { code: "EXPORT_RATE_LIMITED", message: "You can request two account exports per hour." } }, { status: 429 });
  }
  await dbConnect();
  const userObjectId = new mongoose.Types.ObjectId(userId);
  const [user, bookings, conversations, reviews, wishlist, notifications, serviceRequests, guestPreferences] = await Promise.all([
    User.findById(userObjectId).select("name email isVerified createdAt").lean(),
    Booking.find({ userId }).select("tenantId propertyId roomTypeId ratePlanId checkIn checkOut guests children totalPrice currency pricing paymentStatus status specialRequests bookingSource guestContact promotionCode groupReference createdAt updatedAt").sort({ createdAt: -1 }).limit(5000).lean(),
    MessageConversation.find({ guestUserId: userObjectId }).select("_id tenantId propertyId subject status bookingId createdAt lastMessageAt lastMessagePreview").sort({ lastMessageAt: -1 }).limit(1000).lean(),
    PropertyReview.find({ userId: userObjectId }).select("tenantId propertyId bookingId rating title comment verifiedStay status createdAt updatedAt").sort({ createdAt: -1 }).limit(2000).lean(),
    GuestWishlistEntry.find({ userId: userObjectId }).select("tenantId propertyId createdAt").sort({ createdAt: -1 }).limit(2000).lean(),
    Notification.find({ recipientUserId: userObjectId }).select("tenantId propertyId type title body href readAt createdAt").sort({ createdAt: -1 }).limit(5000).lean(),
    GuestServiceRequest.find({ guestUserId: userId }).select("tenantId propertyId bookingId category title description requestedChanges status createdAt updatedAt").sort({ createdAt: -1 }).limit(2000).lean(),
    GuestCRMProfile.find({ guestUserId: userObjectId }).select("tenantId propertyId preferences marketingConsent marketingConsentAt marketingConsentSource updatedAt").lean(),
  ]);
  if (!user) return NextResponse.json({ error: { code: "USER_NOT_FOUND", message: "Account profile could not be found." } }, { status: 404 });
  const bookingIds = bookings.map(booking => booking._id);
  const conversationIds = conversations.map(conversation => conversation._id);
  const [payments, refunds, messages] = await Promise.all([
    Payment.find({ userId: userObjectId, bookingId: { $in: bookingIds } }).select("bookingId method status amount currency reference submittedAt verifiedAt createdAt updatedAt").sort({ createdAt: -1 }).limit(5000).lean(),
    Refund.find({ requestedBy: userObjectId, bookingId: { $in: bookingIds } }).select("bookingId paymentId amount currency reason status externalReference reviewNote requestedAt reviewedAt completedAt createdAt updatedAt").sort({ createdAt: -1 }).limit(2000).lean(),
    ConversationMessage.find({ conversationId: { $in: conversationIds }, tenantId: { $exists: true } }).select("conversationId senderRole body createdAt readAtGuest").sort({ createdAt: 1 }).limit(10000).lean(),
  ]);
  const messagesByConversation = new Map<string, typeof messages>();
  for (const message of messages) {
    const key = message.conversationId.toString();
    const current = messagesByConversation.get(key) ?? [];
    current.push(message);
    messagesByConversation.set(key, current);
  }
  const exportData = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    account: { name: user.name, email: user.email, isVerified: user.isVerified, createdAt: user.createdAt },
    bookings,
    payments,
    refunds,
    conversations: conversations.map(conversation => ({
      id: conversation._id.toString(), tenantId: conversation.tenantId.toString(), propertyId: conversation.propertyId.toString(),
      subject: conversation.subject, status: conversation.status, bookingId: conversation.bookingId?.toString() ?? null,
      createdAt: conversation.createdAt, lastMessageAt: conversation.lastMessageAt,
      messages: (messagesByConversation.get(conversation._id.toString()) ?? []).map(message => ({
        senderRole: message.senderRole, body: message.body, createdAt: message.createdAt, readAtGuest: message.readAtGuest ?? null,
      })),
    })),
    serviceRequests,
    guestPreferences,
    reviews,
    wishlist,
    notifications,
    exclusions: ["Passwords, authentication tokens, private payment receipt files, provider secrets, staff-only internal notes and other guests' information are not included."],
  };
  const date = new Date().toISOString().slice(0, 10);
  return new Response(JSON.stringify(exportData, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="zain-serenity-account-export-${date}.json"`,
      "Cache-Control": "private, no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
