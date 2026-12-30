import { strict as assert } from "node:assert";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadTsModule } from "./lib/load-ts-module.mjs";

const load = (file, imports) => loadTsModule(new URL(file, import.meta.url), imports);
const shine = await loadTsModule(new URL("../src/components/download-shine.tsx", import.meta.url), {}, { allowNodeModules: true });

// TypeScript 6 一律產生 esModuleInterop helper，mock 要標明自己是 ES 模組。
const link = { __esModule: true, default: (props) => createElement("a", props) };
const releases = await load("../src/data/releases.ts");
const game = await load("../src/data/game.ts");
const installHelp = await load("../src/data/install-help.ts");
let checks = 0;
function check(condition, message) { assert.ok(condition, message); checks += 1; }

async function renderPanel(builds) {
  const component = await load("../src/components/download-panel.tsx", {
    "@/components/download-shine": shine,
    "@/data/releases": { ...releases, BUILDS: builds }, "next/link": link, "@/data/game": game,
    "@/data/install-help": installHelp,
  });
  return renderToStaticMarkup(createElement(component.DownloadPanel));
}
async function renderGuide(builds) {
  const component = await load("../src/app/install/android/page.tsx", {
    "@/components/download-shine": shine,
    "@/data/releases": { ...releases, BUILDS: builds }, "next/link": link,
    "@/data/seo": { pageMetadata: () => ({}) },
  });
  return renderToStaticMarkup(createElement(component.default));
}

const current = releases.BUILDS.find((build) => build.id === "android");
check(Boolean(current && (current.status !== "available" || releases.downloadUrl(current))), "Actual available Android metadata must provide a verified download");
if (current.status !== "available") {
  const currentPanel = await renderPanel(releases.BUILDS);
  const currentGuide = await renderGuide(releases.BUILDS);
  check(!/href="[^"]+\.apk"/.test(currentPanel + currentGuide) && !currentPanel.includes('href="/install/android"'), "Actual unavailable Android metadata offers no APK link or install flow");
  check(/<button\b[^>]*disabled/.test(currentPanel) && currentPanel.includes("下載 Android APK"), "Unavailable Android download button is visibly disabled");
  check(currentPanel.includes(current.note) && currentGuide.includes(current.note), "Unavailable Android views use the same current readiness note");
  check(!currentGuide.includes("正等待 Samsung Galaxy S24 FE 實機安裝"), "Guide does not replace updated readiness with obsolete device-test claims");
}

// 可下載流程用 available fixture 驗證，不受目前是否暫停下載影響。
const actual = { ...current, status: "available", file: "TwilightCodex-Android-fixture.apk", size: "100 MB", sha256: "a".repeat(64), note: "fixture detailed validation note" };
const publishedBuilds = releases.BUILDS.map((build) => build.id === "android" ? actual : build);
const panel = await renderPanel(publishedBuilds);
check(/<a\b[^>]*href="[^"]+\.apk"[^>]*>[\s\S]*?下載 Android APK/.test(panel), "Android download action explicitly says APK");
check(panel.includes('href="/install/android"'), "Android card has a prominent installation guide");
check(panel.includes("下載完成後") && panel.includes("Downloads") && panel.includes(actual.file), "Instructions locate the actual downloaded APK before and after clicking");
check(panel.includes(`href="${releases.downloadUrl(actual)}"`), "Android card preserves the exact official direct asset URL");
check(panel.includes("版本說明與驗收範圍") && panel.includes(actual.note), "Dense version notes remain available under an explicit disclosure");

const guide = await renderGuide(publishedBuilds);
for (const html of [panel, guide]) {
  // The Android download URL still pins the file by its digest.
  const copy = html.replace(/<[^>]*>/g, " ");
  check(!/校驗碼|SHA-?256|[a-f0-9]{64}/i.test(copy), "No checksum in player-facing download or install text");
}
for (const notice of Object.values(actual.downloadNotice ?? {})) {
  check(guide.indexOf(notice) >= 0 && guide.indexOf(notice) < guide.indexOf(`href="${releases.websiteDownloadUrl(actual)}"`),
    "Android offline limitation is visible before downloading from the installation guide");
}
check(guide.includes(`找到「${actual.displayName}」`), "Install guide identifies the actual package name after a site rebrand");
const oldBrandPanel = await renderPanel([{ ...actual, displayName: "王牌戰線", version: "fixture-legacy" }]);
check(oldBrandPanel.includes("紙鴉牌 Deckmarch") && oldBrandPanel.includes("fixture-legacy（王牌戰線）"), "Download notice distinguishes current site branding from unchanged package branding");
const currentBrandPanel = await renderPanel([{ ...actual, displayName: game.GAME_FACTS.nameZh }]);
check(!currentBrandPanel.includes("玩家包仍使用舊名稱"), "A future package with the current brand does not show an obsolete rebrand warning");
for (const value of [actual.file, actual.version, actual.size, actual.requirement]) {
  check(guide.includes(value), "Guide uses current shared release metadata: " + value);
}
check(guide.includes(`href="${releases.downloadUrl(actual)}"`), "Guide retains the canonical same-file GitHub fallback");
check(guide.includes(`href="${releases.websiteDownloadUrl(actual)}" download="${actual.file}"`), "Guide primary action uses the same static APK as the home page");
check(guide.includes("只有下載完成，沒有安裝視窗"), "No-popup symptom is separated from installation rejection");
check(guide.includes("已看到安裝視窗，但顯示錯誤"), "Installer errors have a separate recovery path");
check(guide.includes("不要關閉 Play 安全防護") && guide.includes("不要先解除安裝"), "Guidance preserves protection and existing player data");
check(guide.includes("無法替你確認下載完成或自動安裝"), "Website makes no false completion or installation claim");

const future = { ...actual, version: "fixture-next", file: "TwilightCodex-Android-fixture-next.apk", size: "fixture-size", requirement: "fixture-requirement", releaseBase: "https://example.invalid/fixture" };
const changed = await renderGuide([future]);
for (const value of [future.file, future.version, future.size, future.requirement, releases.downloadUrl(future)]) {
  check(changed.includes(value), "Future metadata reaches guide without hardcoded R9 data: " + value);
}
check(!changed.includes(actual.file), "Guide does not retain the old release filename");

for (const status of ["planned", "preparing", "suspended"]) {
  const unavailable = { ...future, status, hotfix: undefined, note: "fixture-suspension-reason" };
  const page = await renderGuide([unavailable]);
  const card = await renderPanel([unavailable]);
  check(!page.includes(`href="${releases.downloadUrl(future)}"`) && !card.includes(`href="${releases.downloadUrl(future)}"`) && !card.includes('href="/install/android"'), status + " Android build cannot offer a download or active card installation flow");
  if (status === "suspended") {
    check(page.includes("Android APK 暫停下載") && page.includes(unavailable.note), "suspended guide shows the pause and its reason");
    check(card.includes("暫停下載") && card.includes(unavailable.note), "suspended card shows the pause and its reason");
  } else {
    check(page.includes("目前尚未提供可下載的 Android APK"), status + " guide shows unavailable status clearly");
  }
}
const desktop = await renderPanel(releases.BUILDS.filter((build) => build.id !== "android"));
check(!desktop.includes('href="/install/android"') && !desktop.includes("下載 Android APK"), "Desktop-only panel has no Android installation action");

console.log(`PASS Android install guide: ${checks} checks for direct links, actual/future metadata, no-popup/error guidance and unavailable-platform gating`);
