import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { loadTsModule } from "./lib/load-ts-module.mjs";

const releases = await loadTsModule(new URL("../src/data/releases.ts", import.meta.url));
const help = await loadTsModule(new URL("../src/data/install-help.ts", import.meta.url));
const mac = releases.BUILDS.find((build) => build.id === "macos");
const current = help.installationHelp(mac).map((item) => item.body).join("\n");
assert.ok(current.includes(mac.displayName));
assert.ok(current.includes("Finder") && current.includes("隱藏 .app"));
assert.ok(current.includes("種類為「應用程式」"));
assert.ok(current.includes("不必進入 Contents／MacOS"));
assert.ok(current.includes("macOS ZIP"));
assert.ok(current.includes("尚未 Apple 公證"));
const legacy = help.installationHelp({ ...mac, build: 2026101401 }).map((item) => item.body).join("\n");
assert.ok(legacy.includes("暮色秘典"));
const future = help.installationHelp({ ...mac, displayName: "測試新名稱", build: 2026101702 }).map((item) => item.body).join("\n");
assert.ok(future.includes("測試新名稱"));
assert.ok(help.FIRST_MATCH_HELP.body.includes("新手教學") && help.FIRST_MATCH_HELP.body.includes(help.STARTER_KIT.reward)
  && help.FIRST_MATCH_HELP.body.includes(help.STARTER_KIT.next));
assert.ok(!help.FIRST_MATCH_HELP.body.includes("引導練習"));
assert.ok(help.FIRST_MATCH_HELP.body.includes("60 張起始卡") && help.FIRST_MATCH_HELP.body.includes("45 張對戰牌組")
  && help.FIRST_MATCH_HELP.body.includes("最多 3 張"));
assert.ok(help.FIRST_MATCH_HELP.body.includes("不必全部開完"));
assert.ok(help.STARTER_KIT.next.indexOf("單人對戰") < help.STARTER_KIT.next.indexOf("30 包") && help.STARTER_KIT.next.includes("150 張"),
  "Play first, then open the 30 packs");
const glyphs = new Set(JSON.parse(await readFile(new URL("../src/fonts/manifest.json", import.meta.url), "utf8")).characters);
assert.deepEqual([...new Set(Object.values(help.STARTER_KIT).join("") + help.FIRST_MATCH_HELP.body)].filter((char) => !glyphs.has(char)), [],
  "Starter copy only uses characters the shipped site font contains");
// Every page that mentions the gift reads this one copy; 60 is the number of cards received, never a deck size.
const pages = ["src/data/install-help.ts", "src/data/game.ts", "src/components/download-panel.tsx", "src/components/collection-panel.tsx",
  "src/components/home-sections.tsx", "src/app/guide/page.tsx"];
for (const page of pages) {
  const text = await readFile(new URL(`../${page}`, import.meta.url), "utf8");
  assert.ok(!/60 張(?:起始)?牌組|60-card (?:starter )?deck|起始 60 張牌組/.test(text.replace(/\/\*\*.*?\*\//gs, "")), `${page} must not describe a 60-card deck`);
  if (page.startsWith("src/components") || page.startsWith("src/app")) assert.ok(text.includes("STARTER_KIT."), `${page} reads the shared starter copy`);
}
console.log("PASS desktop install/onboarding help: starter kit wording on six pages; current, legacy and future package names");
