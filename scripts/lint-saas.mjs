import { ESLint } from "eslint";

const eslint = new ESLint();
const files = [
  "src/**/*.{js,jsx,ts,tsx,mjs,cjs}",
  "tests/**/*.{js,mjs,cjs,ts,tsx}",
  "scripts/**/*.{js,mjs,cjs,ts,tsx}",
];

const results = await eslint.lintFiles(files);
const formatter = await eslint.loadFormatter("stylish");
const output = await formatter.format(results);
if (output) process.stdout.write(output);
const errors = results.reduce((total, result) => total + result.errorCount, 0);
const warnings = results.reduce((total, result) => total + result.warningCount, 0);
process.stdout.write(`Full repository lint: ${results.length} files, ${errors} errors, ${warnings} warnings.\n`);
if (errors > 0) process.exitCode = 1;
