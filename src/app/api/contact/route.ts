import { NextResponse } from "next/server";
import nodemailer from "nodemailer10";
import { getEmailWrapper, styledButton, styledDivider } from "@/lib/emailTemplates";
import { rateLimit } from "@/lib/rateLimiter";
import { getTrustedClientIp } from "@/lib/trustedClientIp";

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character] ?? character);
}

export async function POST(request: Request) {
  const ip = getTrustedClientIp(request.headers);
  if (ip) {
    const rate = await rateLimit(`contact-ip:${ip}`, 5, 60_000);
    if (!rate.ok) return NextResponse.json({ error: "Too many attempts. Please try again later." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "A JSON object is required." }, { status: 400 });
  }

  const { name, email, message } = body as Record<string, unknown>;
  if (typeof name !== "string" || typeof email !== "string" || typeof message !== "string") {
    return NextResponse.json({ error: "Name, email and message are required." }, { status: 400 });
  }

  const cleanName = name.trim();
  const cleanEmail = email.trim().toLowerCase();
  const cleanMessage = message.trim();
  if (!cleanName || cleanName.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) ||
      cleanEmail.length > 254 || !cleanMessage || cleanMessage.length > 5000) {
    return NextResponse.json({ error: "Please provide a valid name, email and message (maximum 5,000 characters)." }, { status: 400 });
  }
  const senderLimit = await rateLimit(`contact-sender:${cleanEmail}`, 3, 60 * 60_000);
  if (!senderLimit.ok) {
    return NextResponse.json({ error: "Too many enquiries from this email. Please try again later." }, { status: 429 });
  }

  const safeName = escapeHtml(cleanName);
  const safeEmail = escapeHtml(cleanEmail);
  const safeMessage = escapeHtml(cleanMessage).replace(/\r?\n/g, "<br>");

  try {
    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
    });

    await transporter.sendMail({
      from: `"Guesthouse Website" <${process.env.EMAIL_USER}>`,
      to: process.env.EMAIL_USER,
      subject: "New contact form enquiry",
      replyTo: cleanEmail,
      text: `Name: ${cleanName}\nEmail: ${cleanEmail}\n\n${cleanMessage}`,
      html: getEmailWrapper(
        "New Contact Form Submission",
        `
          <table cellpadding="0" cellspacing="0" style="width:100%; border-collapse:collapse;">
            <tr>
              <td style="padding:10px 0; font-weight:600; color:#1f2937; width:80px;">Name</td>
              <td style="color:#4b5563;">${safeName}</td>
            </tr>
            <tr>
              <td style="padding:10px 0; font-weight:600; color:#1f2937;">Email</td>
              <td style="color:#4b5563;"><a href="mailto:${safeEmail}" style="color:#0d9488;">${safeEmail}</a></td>
            </tr>
            <tr>
              <td style="padding:10px 0; font-weight:600; color:#1f2937; vertical-align:top;">Message</td>
              <td style="color:#4b5563; padding:10px 0;">${safeMessage}</td>
            </tr>
          </table>
          ${styledDivider()}
          <p style="font-size:15px; color:#475569; margin-bottom:20px;">You can reply directly to this enquiry.</p>
          ${styledButton(`mailto:${safeEmail}`, `Reply to ${safeName}`)}
        `
      ),
    });

    return NextResponse.json({ success: "Message sent successfully!" }, { status: 200 });
  } catch {
    return NextResponse.json({ error: "Failed to send message. Please try again later." }, { status: 500 });
  }
}
