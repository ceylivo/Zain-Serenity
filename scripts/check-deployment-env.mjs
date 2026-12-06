import process from "node:process";

const errors = [];
const required = ["MONGODB_URI", "NEXTAUTH_SECRET", "NEXTAUTH_URL", "NEXT_PUBLIC_BASE_URL", "EMAIL_USER", "EMAIL_PASS"];

for (const name of required) {
  if (!process.env[name]?.trim()) errors.push(`${name} is required`);
}

const secret = process.env.NEXTAUTH_SECRET ?? "";
if (secret && Buffer.byteLength(secret, "utf8") < 32) {
  errors.push("NEXTAUTH_SECRET must contain at least 32 bytes");
}

for (const name of ["NEXTAUTH_URL", "NEXT_PUBLIC_BASE_URL"]) {
  const value = process.env[name];
  if (!value) continue;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") errors.push(`${name} must use HTTPS in production`);
    if (["localhost", "127.0.0.1", "::1"].includes(url.hostname)) {
      errors.push(`${name} must not point to localhost in production`);
    }
  } catch {
    errors.push(`${name} must be a valid absolute URL`);
  }
}

const mongoUri = process.env.MONGODB_URI ?? "";
if (mongoUri && !/^mongodb(\+srv)?:\/\//i.test(mongoUri)) {
  errors.push("MONGODB_URI must use mongodb:// or mongodb+srv://");
} else if (mongoUri) {
  const usesSrv = /^mongodb\+srv:\/\//i.test(mongoUri);
  const query = mongoUri.includes("?") ? mongoUri.slice(mongoUri.indexOf("?") + 1) : "";
  const options = new URLSearchParams(query);
  const tlsEnabled = usesSrv || options.get("tls")?.toLowerCase() === "true" || options.get("ssl")?.toLowerCase() === "true";
  const replicaSetConfigured = usesSrv || Boolean(options.get("replicaSet")?.trim());
  if (!tlsEnabled) errors.push("Production MONGODB_URI must enable TLS (tls=true) or use mongodb+srv://");
  if (!replicaSetConfigured) errors.push("Production MONGODB_URI must configure a replica set (replicaSet=...) or use mongodb+srv://");
}

const stripeEnabled = process.env.STRIPE_ENABLED?.toLowerCase() === "true";
const stripeMode = process.env.STRIPE_MODE ?? "test";
if (stripeMode !== "test") errors.push("STRIPE_MODE must remain test until a separately approved payment release");
if (stripeEnabled) {
  for (const [name, pattern] of [["STRIPE_PUBLISHABLE_KEY", /^pk_test_[A-Za-z0-9]+$/], ["STRIPE_SECRET_KEY", /^sk_test_[A-Za-z0-9]+$/], ["STRIPE_WEBHOOK_SECRET", /^whsec_[A-Za-z0-9_+/=-]+$/]]) {
    if (!pattern.test(process.env[name]?.trim() ?? "")) errors.push(`${name} is required and must be a valid Stripe test credential when Stripe is enabled`);
  }
}
const stripeKeyFormats = [
  ["STRIPE_PUBLISHABLE_KEY", /^pk_test_/],
  ["STRIPE_SECRET_KEY", /^sk_test_/],
  ["STRIPE_WEBHOOK_SECRET", /^whsec_/],
];
for (const [name, pattern] of stripeKeyFormats) {
  const value = process.env[name]?.trim();
  if (value && !pattern.test(value)) errors.push(`${name} must be a Stripe test-mode credential`);
}

const optionalPairs = [
  ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"],
  ["CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"],
];
for (const group of optionalPairs) {
  const configured = group.filter((name) => Boolean(process.env[name]?.trim()));
  if (configured.length > 0 && configured.length !== group.length) {
    errors.push(`Configure all or none of: ${group.join(", ")}`);
  }
}

for (const name of ["MONGODB_MAX_POOL_SIZE", "MONGODB_MIN_POOL_SIZE"]) {
  const value = process.env[name];
  const minimum = name === "MONGODB_MAX_POOL_SIZE" ? 1 : 0;
  const maximum = 20;
  if (value && (!Number.isInteger(Number(value)) || Number(value) < minimum || Number(value) > maximum)) {
    errors.push(`${name} must be an integer between ${minimum} and ${maximum}`);
  }
}

const maxPoolSize = Number(process.env.MONGODB_MAX_POOL_SIZE ?? 10);
const minPoolSize = Number(process.env.MONGODB_MIN_POOL_SIZE ?? 0);
if (minPoolSize > maxPoolSize) {
  errors.push("MONGODB_MIN_POOL_SIZE must not exceed MONGODB_MAX_POOL_SIZE");
}

if (errors.length) {
  process.stderr.write("Production environment preflight failed:\n");
  for (const error of errors) process.stderr.write(`- ${error}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write("Production environment values passed static validation. External connectivity and credential validity still require staging checks.\n");
}
