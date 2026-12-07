import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const run = (args) => execFileSync(npm, args, {
  stdio: "inherit",
  shell: process.platform === "win32",
});

run(["exec", "--", "vinext", "check"]);
run([
  "exec", "--", "vinext", "init",
  "--skip-check",
  "--no-install",
  "--platform=cloudflare",
  "--name=zain-serenity",
  "--cdn-cache=none",
  "--data-cache=none",
  "--image-optimization=none",
  "--no-prerender",
]);

const packageJson = JSON.parse(readFileSync("package.json", "utf8"));
packageJson.devDependencies ??= {};
packageJson.devDependencies.vite = "^8.3.7";
packageJson.overrides ??= {};
packageJson.overrides.vite = "^8.3.7";
packageJson.overrides.satori = {
  ...(packageJson.overrides.satori ?? {}),
  fflate: "^0.7.5",
};
writeFileSync("package.json", JSON.stringify(packageJson, null, 2) + "\n");
run(["install"]);
