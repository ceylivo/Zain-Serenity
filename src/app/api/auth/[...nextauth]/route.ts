import NextAuth, { AuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import GoogleProvider from "next-auth/providers/google";
import bcrypt from "bcryptjs";
import dbConnect from "@/lib/dbConnect";
import User from "@/models/User";
import nodemailer from "nodemailer10";
import { rateLimit } from "@/lib/rateLimiter";
import { welcomeNewAccountEmail, welcomeBackEmail } from "@/lib/emailTemplates";

const providers: AuthOptions["providers"] = [
  ...(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
    ? [GoogleProvider({
        clientId: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      })]
    : []),
  CredentialsProvider({
    name: "credentials",
    credentials: {
      email: { label: "Email", type: "email" },
      password: { label: "Password", type: "password" },
    },
    async authorize(credentials) {
      if (!credentials?.email || !credentials?.password) {
        throw new Error("Please enter email and password");
      }

      const normalizedEmail = credentials.email.trim().toLowerCase();
      // This account-scoped bucket complements ingress IP throttling and remains
      // effective when an attacker rotates visitor IDs or source addresses.
      const accountLimit = await rateLimit(`auth-login-account:${normalizedEmail}`, 10, 15 * 60_000);
      if (!accountLimit.ok) {
        throw new Error("Too many sign-in attempts. Please try again later.");
      }

      await dbConnect();
      const user = await User.findOne({ email: normalizedEmail });
      if (!user) throw new Error("Invalid email or password");
      if (!user.isVerified) {
        throw new Error("Please verify your email address before logging in.");
      }
      const isPasswordValid = await bcrypt.compare(credentials.password, user.passwordHash || "");
      if (!isPasswordValid) throw new Error("Invalid email or password");
      return {
        id: user._id.toString(),
        email: user.email,
        role: user.role,
        platformRole: user.platformRole,
        tokenVersion: user.tokenVersion ?? 0,
      };
    },
  }),
];

export const authOptions: AuthOptions = {
  providers,
  session: { strategy: "jwt" },
  callbacks: {
    async signIn({ user, account }) {
      await dbConnect();
      if (account?.provider === "google") {
        const existingUser = await User.findOne({ email: user.email });
        if (!existingUser) {
          await User.create({
            name: user.name || "Google User",
            email: user.email || "",
            role: "customer",
            isVerified: true,
          });
        }
        const dbUser = existingUser || (await User.findOne({ email: user.email }));
        if (dbUser) {
          user.id = dbUser._id.toString();
          user.role = dbUser.role;
          user.platformRole = dbUser.platformRole;
          user.tokenVersion = dbUser.tokenVersion ?? 0;
        }
      }

      const dbUser = await User.findOne({ email: user.email });
      if (dbUser) {
        const isFirstLogin = !dbUser.lastLogin;
        if (process.env.EMAIL_USER && process.env.EMAIL_PASS && process.env.NEXT_PUBLIC_BASE_URL) {
          const transporter = nodemailer.createTransport({
            service: "gmail",
            auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
          });
          const loginUrl = `${process.env.NEXT_PUBLIC_BASE_URL}/my-bookings`;
          if (isFirstLogin) {
            transporter.sendMail({
              from: `"Zain Serenity" <${process.env.EMAIL_USER}>`,
              replyTo: "hello.ceylivo@gmail.com",
              to: dbUser.email,
              subject: "Welcome to Zain's Serenity!",
              html: welcomeNewAccountEmail(dbUser.name, loginUrl),
            }).catch(err => console.error("Welcome email failed:", err));
          } else {
            transporter.sendMail({
              from: `"Zain Serenity" <${process.env.EMAIL_USER}>`,
              replyTo: "hello.ceylivo@gmail.com",
              to: dbUser.email,
              subject: "Welcome Back to Zain's Serenity",
              html: welcomeBackEmail(dbUser.name, loginUrl),
            }).catch(err => console.error("Welcome back email failed:", err));
          }
        }
        dbUser.lastLogin = new Date();
        await dbUser.save();
        user.id = dbUser._id.toString();
        user.role = dbUser.role;
        user.platformRole = dbUser.platformRole;
        user.tokenVersion = dbUser.tokenVersion ?? 0;
      }
      return true;
    },
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
        token.platformRole = user.platformRole;
        token.tokenVersion = user.tokenVersion ?? 0;
      }

      // Re-check the persisted version whenever NextAuth reads/refreshes a JWT.
      // A missing account, revoked version or unverified account loses its identity.
      if (typeof token.id === "string" && token.id && !token.sessionInvalidated) {
        await dbConnect();
        const currentUser = await User.findById(token.id).select("tokenVersion isVerified role platformRole").lean();
        if (!currentUser || currentUser.isVerified !== true ||
            (currentUser.tokenVersion ?? 0) !== (token.tokenVersion ?? 0)) {
          token.sessionInvalidated = true;
          token.id = "";
          token.role = "";
          token.platformRole = undefined;
        } else {
          // Apply persisted role changes immediately; legacy admin is not a platform role.
          token.role = currentUser.role;
          token.platformRole = currentUser.platformRole;
        }
      }
      return token;
    },
    async session({ session, token }) {
      // Returning no user makes existing API guards (session?.user) fail closed
      // after revocation; an empty ID on a still-present user object is unsafe.
      if (token.sessionInvalidated || typeof token.id !== "string" || !token.id) {
        return { ...session, user: undefined };
      }
      if (session.user) {
        session.user.id = token.id;
        session.user.role = token.role;
        session.user.platformRole = token.platformRole;
      }
      return session;
    },
  },
  pages: { signIn: "/login" },
  secret: process.env.NEXTAUTH_SECRET as string,
};

const handler = NextAuth(authOptions);
export { handler as GET, handler as POST };
