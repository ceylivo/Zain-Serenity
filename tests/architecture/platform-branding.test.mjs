import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read=(path)=>readFile(new URL(path,import.meta.url),"utf8");

test("brand assets and metadata use the new Zain Serenity identity",async()=>{
 const layout=await read("../../src/app/layout.tsx");
 const navbar=await read("../../src/components/Navbar.tsx");
 const footer=await read("../../src/components/Footer.tsx");
 const mark=await read("../../public/brand/zain-serenity-mark.svg");
 const wordmark=await read("../../public/brand/zain-serenity-logo.svg");
 const social=await read("../../public/brand/zain-serenity-social.svg");
 assert.match(layout,/zain-serenity-mark\.svg/);
 assert.match(layout,/zain-serenity-social\.svg/);
 assert.match(navbar,/zain-serenity-logo\.svg/);
 assert.match(footer,/zain-serenity-logo\.svg/);
 for(const asset of [mark,wordmark,social]) assert.match(asset,/<svg[\s>]/);
});

test("theme preference is persistent and both public and workspace navigation expose a toggle",async()=>{
 const provider=await read("../../src/components/ThemeProvider.tsx");
 const toggle=await read("../../src/components/ThemeToggle.tsx");
 const navbar=await read("../../src/components/Navbar.tsx");
 const shell=await read("../../src/components/WorkspaceShell.tsx");
 const css=await read("../../src/app/globals.css");
 assert.match(provider,/localStorage\.getItem\("zain-serenity-theme"\)/);
 assert.match(provider,/localStorage\.setItem\("zain-serenity-theme"/);
 assert.match(provider,/dataset\.theme/);
 assert.match(toggle,/Switch to light theme/);
 assert.match(navbar,/ThemeToggle/);
 assert.match(shell,/ThemeToggle/);
 assert.match(css,/data-theme="dark"/);
});

test("legacy single-resort entry points no longer expose a separate admin and gallery experience",async()=>{
 const admin=await read("../../src/app/admin/(private)/layout.tsx");
 const login=await read("../../src/app/admin/(public)/login/page.tsx");
 const gallery=await read("../../src/app/gallery/page.tsx");
 const about=await read("../../src/app/about/page.tsx");
 assert.match(admin,/redirect\("\/workspace"\)/);
 assert.match(login,/redirect\("\/login\?callbackUrl=\/workspace"\)/);
 assert.match(gallery,/redirect\("\/properties"\)/);
 assert.match(about,/hospitality platform/i);
 assert.doesNotMatch(about,/Crystal Cove|Mauritius|resort story/i);
});
