import { ESLint } from "eslint";

const eslint = new ESLint();
const files = [
  "src/models/*.ts",
  "src/lib/*.ts",
  "src/app/api/tenants/**/*.ts",
  "src/app/api/public/**/*.ts",
  "src/app/api/auth/**/*.ts",
  "src/app/api/membership-invitations/**/*.ts",
  "src/app/api/contact/route.ts",
  "src/app/api/stripe/**/*.ts",
  "src/app/api/my-bookings/route.ts",
  "src/app/workspace/**/*.tsx",
  "src/app/book/**/*.tsx",
  "src/app/properties/**/*.tsx",
  "src/app/my-bookings/**/*.tsx",
  "src/app/login/**/*.tsx",
  "src/app/page.tsx",
  "src/app/about/page.tsx",
  "src/app/contact/page.tsx",
  "src/app/layout.tsx",
  "src/components/WorkspaceShell.tsx",
  "src/components/PublicLayoutWrapper.tsx",
  "src/components/Navbar.tsx",
  "src/components/Footer.tsx",
  "src/components/ThemeProvider.tsx",
  "src/components/ThemeToggle.tsx",
  "tests/architecture",
];

const results = await eslint.lintFiles(files);
const formatter = await eslint.loadFormatter("stylish");
const output = await formatter.format(results);
if (output) process.stdout.write(output);
const errors = results.reduce((total, result) => total + result.errorCount, 0);
const warnings = results.reduce((total, result) => total + result.warningCount, 0);
process.stdout.write(`\nSaaS lint: ${results.length} files, ${errors} errors, ${warnings} warnings.\n`);
if (errors > 0) process.exitCode = 1;
