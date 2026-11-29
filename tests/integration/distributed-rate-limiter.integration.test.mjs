import test from "node:test";
import assert from "node:assert/strict";
import Module from "node:module";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { createRequire } from "node:module";

const skipWithoutDatabase = !process.env.MONGODB_URI && process.env.CI !== "true";

test("MongoDB rate limiter enforces one atomic shared counter across concurrent requests", {
  skip: skipWithoutDatabase ? "MONGODB_URI is not configured; distributed rate-limit integration runs in CI" : false,
}, async () => {
  assert.ok(process.env.MONGODB_URI, "MONGODB_URI is required when CI=true");
  const projectRequire = createRequire(path.join(process.cwd(), "package.json"));
  const ts = projectRequire("typescript");
  const originalResolveFilename = Module._resolveFilename;
  const originalLoad = Module._load;
  const originalTsExtension = Module._extensions[".ts"];
  let mongoose, dbConnect, rateLimit, RateLimitBucket;
  const key = `rate-limit-integration:${randomUUID()}`;
  const digest = createHash("sha256").update(key).digest("hex");
  const windowMs = 60_000_000;

  Module._resolveFilename = function(request, parent, isMain, options) {
    if (request.startsWith("@/")) request = path.join(process.cwd(), "src", request.slice(2));
    return originalResolveFilename.call(this, request, parent, isMain, options);
  };
  Module._load = function(request, parent, isMain) {
    if (request === "server-only") return {};
    return originalLoad.call(this, request, parent, isMain);
  };
  Module._extensions[".ts"] = function(module, filename) {
    const source = projectRequire("node:fs").readFileSync(filename, "utf8");
    const output = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
        esModuleInterop: true, moduleResolution: ts.ModuleResolutionKind.Node10,
      },
      fileName: filename,
    }).outputText;
    module._compile(output, filename);
  };

  try {
    mongoose = projectRequire("mongoose");
    ({ default: dbConnect } = projectRequire("./src/lib/dbConnect.ts"));
    ({ rateLimit } = projectRequire("./src/lib/rateLimiter.ts"));
    ({ default: RateLimitBucket } = projectRequire("./src/models/RateLimitBucket.ts"));
    await dbConnect();

    const results = await Promise.all(Array.from({ length: 10 }, () => rateLimit(key, 3, windowMs)));
    assert.equal(results.filter((result) => result.ok).length, 3);
    assert.equal(results.filter((result) => !result.ok).length, 7);
    const now = new Date();
    const windowStart = new Date(Math.floor(now.getTime() / windowMs) * windowMs);
    const bucket = await RateLimitBucket.findOne({ key: digest, windowStart }).lean();
    assert.equal(bucket.count, 10);
    assert.equal(typeof bucket.expiresAt.getTime(), "number");
    await assert.rejects(rateLimit(" ", 3, windowMs), TypeError);
    await assert.rejects(rateLimit("invalid-limit", 0, windowMs), RangeError);
  } finally {
    if (mongoose?.connection?.readyState) {
      await RateLimitBucket?.deleteMany({ key: digest });
      await mongoose.disconnect();
    }
    Module._resolveFilename = originalResolveFilename;
    Module._load = originalLoad;
    if (originalTsExtension) Module._extensions[".ts"] = originalTsExtension;
    else delete Module._extensions[".ts"];
  }
});
