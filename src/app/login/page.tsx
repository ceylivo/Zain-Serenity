import { Suspense } from "react";
import LoginContent from "./LoginContent";

export default function LoginPage() {
  const googleEnabled = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
  return (
    <Suspense fallback={<p className="text-center text-gray-400 py-12">Loading...</p>}>
      <LoginContent googleEnabled={googleEnabled} />
    </Suspense>
  );
}