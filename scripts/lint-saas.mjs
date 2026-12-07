import { ESLint } from "eslint";
import { readFileSync } from "node:fs";
import path from "node:path";

const eslint = new ESLint();
const files = [
  "src/**/*.{js,jsx,ts,tsx,mjs,cjs}",
  "tests/**/*.{js,mjs,cjs,ts,tsx}",
  "scripts/**/*.{js,mjs,cjs,ts,tsx}",
];
const baseline = JSON.parse(readFileSync(new URL("./lint-baseline.json", import.meta.url), "utf8"));
const results = await eslint.lintFiles(files);
const formatter = await eslint.loadFormatter("stylish");
const output = await formatter.format(results);
if (output) process.stdout.write(output);

const relativePath = (filePath) => path.relative(process.cwd(), filePath).replaceAll("\\", "/");
const regressions = results.flatMap((result) => {
  const file = relativePath(result.filePath);
  const allowedErrors = baseline[file] ?? 0;
  return result.errorCount > allowedErrors
    ? [{ file, current: result.errorCount, baseline: allowedErrors, newErrors: result.errorCount - allowedErrors }]
    : [];
});
const currentErrors = results.reduce((total, result) => total + result.errorCount, 0);
const currentWarnings = results.reduce((total, result) => total + result.warningCount, 0);
const baselineErrors = Object.values(baseline).reduce((total, count) => total + count, 0);
const debtFiles = results.filter((result) => result.errorCount > 0).length;

process.stdout.write(
  `Full repository lint: ${results.length} files, ${currentErrors} errors, ${currentWarnings} warnings. ` +
  `Tracked legacy baseline: ${baselineErrors} errors across ${Object.keys(baseline).length} files.\n`,
);
if (currentErrors < baselineErrors) {
  process.stdout.write(`Lint debt reduced by ${baselineErrors - currentErrors} error(s).\n`);
}
if (regressions.length) {
  process.stderr.write("New lint regressions detected:\n" + regressions.map((item) =>
    `- ${item.file}: ${item.current} errors (baseline ${item.baseline}; ${item.newErrors} new)`
  ).join("\n") + "\n");
  process.exitCode = 1;
} else {
  process.stdout.write(`No per-file lint regressions. Existing legacy debt remains in ${debtFiles} file(s).\n`);
}
