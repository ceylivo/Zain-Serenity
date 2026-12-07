import { NextResponse } from "next/server";
import dbConnect from "@/lib/dbConnect";
import User from "@/models/User";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { canManagePlatform } from "@/lib/platformAccess";

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user || !canManagePlatform(session.user)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { email } = await req.json();
  if (!email) {
    return NextResponse.json({ error: "Email required" }, { status: 400 });
  }

  await dbConnect();
  const user = await User.findOne({ email });
  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  user.isVerified = true;
  user.verificationToken = undefined;
  await user.save();

  return NextResponse.json({ success: true, message: "User verified" });
}