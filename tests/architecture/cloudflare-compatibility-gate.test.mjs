import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("Cloudflare compatibility scan is a blocking CI gate rather than a tee-masked warning", async () => {
  const workflow = await read("../../.github/workflows/cloudflare-bootstrap.yml");
  const deployment = await read("../../docs/deployment/CLOUDFLARE_WORKERS.md");
  assert.match(workflow, /set -o pipefail[\s\S]*npm run cloudflare:check/);
  assert.match(workflow, /Build Cloudflare Worker output/);
  assert.match(deployment, /Vercel is not a deployment target/);
  assert.match(deployment, /next-auth.*incompatible/i);
  assert.match(deployment, /Do not claim Cloudflare production readiness/);
});
