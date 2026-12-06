import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../../scripts/check-deployment-env.mjs", import.meta.url));
const baseEnv = {
  PATH: process.env.PATH ?? "",
  MONGODB_URI: "mongodb+srv://cluster.example/zain_serenity",
  NEXTAUTH_SECRET: "ci-only-secret-with-at-least-32-bytes",
  NEXTAUTH_URL: "https://app.example.invalid",
  NEXT_PUBLIC_BASE_URL: "https://app.example.invalid",
  EMAIL_USER: "ci@example.invalid",
  EMAIL_PASS: "ci-only-mail-password",
  MONGODB_MAX_POOL_SIZE: "10",
  MONGODB_MIN_POOL_SIZE: "0",
};

test("production environment preflight accepts complete CI-safe configuration", () => {
  const result = spawnSync(process.execPath, [script], { encoding: "utf8", env: baseEnv });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /passed static validation/);
});

test("production environment preflight rejects weak secrets, insecure origins and partial integrations", () => {
  const result = spawnSync(process.execPath, [script], {
    encoding: "utf8",
    env: {
      ...baseEnv,
      NEXTAUTH_SECRET: "weak",
      NEXTAUTH_URL: "http://localhost:3000",
      EMAIL_PASS: "",
      GOOGLE_CLIENT_ID: "partial-oauth-config",
      MONGODB_MAX_POOL_SIZE: "0",
      MONGODB_MIN_POOL_SIZE: "1",
    },
  });
  assert.equal(result.status, 1);
  for (const expected of [
    "NEXTAUTH_SECRET must contain at least 32 bytes",
    "NEXTAUTH_URL must use HTTPS",
    "EMAIL_PASS is required",
    "Configure all or none",
    "MONGODB_MAX_POOL_SIZE must be an integer",
    "MONGODB_MIN_POOL_SIZE must not exceed",
  ]) assert.ok(result.stderr.includes(expected), `Expected preflight error: ${expected}`);
});

test("production MongoDB URI requires TLS and replica-set transaction support", () => {
  const insecure = spawnSync(process.execPath, [script], {
    encoding: "utf8",
    env: { ...baseEnv, MONGODB_URI: "mongodb://db.example/zain_serenity?replicaSet=rs0" },
  });
  assert.equal(insecure.status, 1);
  assert.match(insecure.stderr, /must enable TLS/);

  const standalone = spawnSync(process.execPath, [script], {
    encoding: "utf8",
    env: { ...baseEnv, MONGODB_URI: "mongodb://db.example/zain_serenity?tls=true" },
  });
  assert.equal(standalone.status, 1);
  assert.match(standalone.stderr, /must configure a replica set/);

  const secureReplicaSet = spawnSync(process.execPath, [script], {
    encoding: "utf8",
    env: { ...baseEnv, MONGODB_URI: "mongodb://db.example/zain_serenity?replicaSet=rs0&tls=true" },
  });
  assert.equal(secureReplicaSet.status, 0, secureReplicaSet.stderr);
});


test("Stripe test credentials are optional but must use test-key prefixes", () => {
  const disabled = spawnSync(process.execPath, [script], {
    encoding: "utf8",
    env: { ...baseEnv, STRIPE_MODE: "test", STRIPE_ENABLED: "false" },
  });
  assert.equal(disabled.status, 0, disabled.stderr);

  const validTestKeys = spawnSync(process.execPath, [script], {
    encoding: "utf8",
    env: {
      ...baseEnv,
      STRIPE_MODE: "test",
      STRIPE_ENABLED: "false",
      STRIPE_PUBLISHABLE_KEY: "pk_test_placeholder",
      STRIPE_SECRET_KEY: "sk_test_placeholder",
      STRIPE_WEBHOOK_SECRET: "whsec_placeholder",
    },
  });
  assert.equal(validTestKeys.status, 0, validTestKeys.stderr);

  const liveKeys = spawnSync(process.execPath, [script], {
    encoding: "utf8",
    env: {
      ...baseEnv,
      STRIPE_MODE: "test",
      STRIPE_ENABLED: "false",
      STRIPE_PUBLISHABLE_KEY: "pk_live_placeholder",
      STRIPE_SECRET_KEY: "sk_live_placeholder",
      STRIPE_WEBHOOK_SECRET: "whsec_placeholder",
    },
  });
  assert.equal(liveKeys.status, 1);
  assert.match(liveKeys.stderr, /STRIPE_PUBLISHABLE_KEY must be a Stripe test-mode credential/);
  assert.match(liveKeys.stderr, /STRIPE_SECRET_KEY must be a Stripe test-mode credential/);
});

test("Stripe test mode can be enabled only with publishable, secret and webhook credentials", () => {
  const missingWebhook = spawnSync(process.execPath, [script], {
    encoding: "utf8",
    env: {
      ...baseEnv,
      STRIPE_MODE: "test",
      STRIPE_ENABLED: "true",
      STRIPE_PUBLISHABLE_KEY: "pk_test_placeholder",
      STRIPE_SECRET_KEY: "sk_test_placeholder",
      STRIPE_WEBHOOK_SECRET: "",
    },
  });
  assert.equal(missingWebhook.status, 1);
  assert.match(missingWebhook.stderr, /STRIPE_WEBHOOK_SECRET is required/);

  const configured = spawnSync(process.execPath, [script], {
    encoding: "utf8",
    env: {
      ...baseEnv,
      STRIPE_MODE: "test",
      STRIPE_ENABLED: "true",
      STRIPE_PUBLISHABLE_KEY: "pk_test_placeholder",
      STRIPE_SECRET_KEY: "sk_test_placeholder",
      STRIPE_WEBHOOK_SECRET: "whsec_placeholder",
    },
  });
  assert.equal(configured.status, 0);
  assert.match(configured.stdout, /passed static validation/);
});

test("production responses enable HSTS without affecting local development", async () => {
  const config = await readFile(new URL("../../next.config.ts", import.meta.url), "utf8");
  assert.match(config, /process\.env\.NODE_ENV === "production"/);
  assert.match(config, /Strict-Transport-Security/);
  assert.match(config, /max-age=31536000; includeSubDomains/);
});
