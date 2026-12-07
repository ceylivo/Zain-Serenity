import RegisterContent from "./RegisterContent";

export default function RegisterPage() {
  const googleEnabled = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
  return <RegisterContent googleEnabled={googleEnabled} />;
}
