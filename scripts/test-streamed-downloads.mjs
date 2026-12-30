import { releasePins } from "./lib/download-fixtures.mjs";
import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { lstat, readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { basename, dirname, resolve } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadTsModule } from "./lib/load-ts-module.mjs";

let releasePath;
let helpPath;
let androidReleasePath;
let androidReleaseSha256;
const desktopPaths = {};
for (let index = 2; index < process.argv.length; index += 1) {
  const argument = process.argv[index];
  if (argument === "--install-help") {
    helpPath = process.argv[++index];
    assert.ok(helpPath, "--install-help needs an exported HEAD source file");
  } else if (["--windows-release", "--macos-release", "--linux-release"].includes(argument)) {
    const id = argument.slice(2, -8);
    assert.ok(!desktopPaths[id], `Duplicate ${id} manifest`);
    desktopPaths[id] = process.argv[++index];
    assert.ok(desktopPaths[id], `Missing ${id} manifest`);
  } else if (argument === "--android-release") {
    assert.ok(!androidReleasePath, "Supply the Android manifest only once");
    androidReleasePath = process.argv[++index];
    assert.ok(androidReleasePath, "--android-release needs the final release-android.json");
  } else if (argument === "--android-release-sha256") {
    assert.ok(!androidReleaseSha256, "Supply the Android manifest SHA-256 only once");
    androidReleaseSha256 = process.argv[++index];
    assert.match(androidReleaseSha256 ?? "", /^[a-f0-9]{64}$/, "--android-release-sha256 needs the actual fixed supplemental manifest SHA-256");
  } else {
    assert.ok(!argument.startsWith("--") && !releasePath, "Supply one original release.json, optional --install-help source and pinned --android-release");
    releasePath = argument;
  }
}
assert.equal(Boolean(androidReleasePath), Boolean(androidReleaseSha256), "The Android manifest and its SHA-256 pin must be supplied together");
const desktopIds = ["linux", "macos", "windows"];
const split = Object.keys(desktopPaths).length > 0;
if (split) {
  assert.ok(!releasePath, "Use either the final desktop manifest or the three platform paths");
  assert.deepEqual(Object.keys(desktopPaths).sort(), desktopIds);
} else if (releasePath) {
  for (const id of desktopIds) desktopPaths[id] = releasePath;
}
assert.equal(Boolean(androidReleasePath), split || Boolean(releasePath),
  "Artifact checks require all desktop sources and the pinned Android supplement");
if (androidReleasePath) assert.equal(androidReleaseSha256, releasePins.android.manifest);
const load = (file, imports) => loadTsModule(new URL(file, import.meta.url), imports);
const shine = await loadTsModule(new URL("../src/components/download-shine.tsx", import.meta.url), {}, { allowNodeModules: true });
const releases = await load("../src/data/releases.ts");
const game = await load("../src/data/game.ts");
const { GAME_FACTS } = game;
const versions = await load("../src/data/game-version.ts", { "./releases": releases });
const currentHelp = await load("../src/data/install-help.ts");
const help = helpPath ? { ...currentHelp, ...await loadTsModule(pathToFileURL(resolve(helpPath))) } : currentHelp;
const component = await load("../src/components/download-panel.tsx", {
  "@/components/download-shine": shine,
  "@/data/releases": releases,
  "@/data/game": { GAME_FACTS },
  "@/data/install-help": help,
  "next/link": { __esModule: true, default: (props) => createElement("a", props) },
});
const panel = renderToStaticMarkup(createElement(component.DownloadPanel));
const downloads = releases.BUILDS.filter((build) => releases.downloadUrl(build));
assert.deepEqual(downloads.map((build) => build.id).sort(), ["android", "linux", "macos", "windows"]);
assert.equal(GAME_FACTS.protocol, 43);
assert.equal(GAME_FACTS.version, "2026.12.30-R46");
assert.equal(Math.max(...downloads.map((build) => build.build)), 2026123001);
assert.ok(panel.includes("R45 和 R46 可以一起連線對戰") && panel.includes("R45 and R46 players can play together online"));
assert.ok(downloads.every((build) => Number.isSafeInteger(build.build) && build.build >= 2026102801));
const stableNotes = releases.RELEASE_NOTES.find((note) => note.version === GAME_FACTS.version);
assert.ok(stableNotes, "Current online release keeps its own release notes");
const latestNotes = stableNotes.changes.join("\n");
assert.ok(["153 隻從者", "R45 和 R46", "舊素材會保留", releases.UNFINISHED_RUN_NOTICE.zh].every((s) => latestNotes.includes(s)));
assert.ok(latestNotes.includes("Windows／macOS／Linux：2026.12.30-R46。Android：2026.12.29-R45。") && !latestNotes.includes("Linux 保留 R19"),
  "Latest news identifies the exact release on each platform");
assert.ok(!latestNotes.includes("Linux／Android 保留 R19") && !latestNotes.includes("Linux and Android remain on R19"),
  "Latest news cannot retain the obsolete shared Linux/Android R19 announcement");
assert.ok(panel.includes('id="download"') && panel.includes('id="download-windows"'), "Existing download anchors remain available");
assert.equal((panel.match(/href="https:\/\/wuharry\.itch\.io\/deckmarch#download"/g) ?? []).length, 4,
  "Every offered package links to the itch backup page");
assert.ok(panel.includes("新手教學") && panel.includes("60 張起始卡") && panel.includes("45 張對戰牌組") && !panel.includes("引導練習"), "R15 onboarding does not depend on the old install-help paragraph");
assert.ok(panel.includes("Read the built-in rulebook while it downloads") && panel.includes("下載時可以先看內建說明書"), "The waiting-time activity is visible in both languages");
assert.ok(panel.includes("同一版素材下載完成後，下次不用重載") && panel.includes("same version stays cached"), "Cache explanation is scoped to the same content version");
assert.ok(!/href="[^"]+\.pck"/.test(panel) && !panel.includes("protocol"), "Players are not asked to open raw content packs or interpret protocol numbers");
for (const build of downloads) {
  const compatible = build.onlineUpdate ?? build;
  assert.equal(build.delivery, "streamed");
  const pin = releasePins[build.id];
  assert.equal(build.onlineUpdate, undefined);
  assert.equal(build.websiteDelivery, undefined);
  assert.equal(compatible.version, pin.version);
  assert.equal(compatible.build, pin.build);
  assert.equal(build.updated, "2026-12-30");
  assert.equal(build.releaseBase, `https://github.com/wuharry/twilight-codex-downloads/releases/download/${pin.tag}`);
  assert.equal(releases.downloadUrl(build), `${build.releaseBase}/${pin.artifact.filename}`);
  assert.equal(releases.releasePageUrl(build), `https://github.com/wuharry/twilight-codex-downloads/releases/tag/${pin.tag}`);
  matchesArtifact(build, pin.artifact);
  const card = panel.split(`id="download-${build.id}"`)[1].split('id="download-')[0];
  const action = card.indexOf(`href="${releases.downloadUrl(build)}" download="${build.file}"`);
  assert.ok(action > 0 && card.slice(0, action).includes(`>${pin.version}<`), `${build.id} version before download`);
  assert.ok(card.includes(build.size));
  assert.ok(!card.replace(/<[^>]*>/g, " ").includes(build.sha256), `${build.id} keeps the digest out of visible download text`);
  assert.ok(card.includes(`href="${releases.releasePageUrl(build)}"`));
  assert.ok(card.includes('href="https://wuharry.itch.io/deckmarch#download"') && card.includes(`>${build.file}</code>`));
  assert.equal(compatible.minimumBuild, 2026122902, `${build.id} matches the current official online compatibility gate`);
  assert.equal(compatible.protocol, GAME_FACTS.protocol);
  assert.equal(build.size, `${(build.bytes / 1024 ** 2).toFixed(1)} MiB`);
  assert.ok(Number.isSafeInteger(build.content.bytes) && build.content.bytes > 0);
  assert.match(build.content.sha256, /^[a-f0-9]{64}$/);
  assert.equal(build.content.url, `${build.releaseBase ?? releases.RELEASE_BASE}/${build.content.filename}`);
  const websiteUrl = build.websiteDelivery === "static-apk" ? `/downloads/android/${build.sha256}/${build.file}` : releases.downloadUrl(build);
  assert.equal(releases.websiteDownloadUrl(build), websiteUrl);
  assert.ok(panel.includes(`href="${websiteUrl}" download="${build.file}"`), `${build.id} directly downloads its exact package`);
  if (build.downloadNotice) {
    const card = panel.slice(panel.indexOf(`id="download-${build.id}"`));
    for (const notice of Object.values(build.downloadNotice)) {
      assert.ok(card.indexOf(notice) >= 0 && card.indexOf(notice) < card.indexOf(`href="${websiteUrl}"`),
        `${build.id} shows its platform limitation before the download action`);
    }
  }
  assert.ok(build.file.endsWith(build.id === "android" ? ".apk" : ".zip"));
  assert.equal(releases.downloadMirrorPageUrl(build), "https://wuharry.itch.io/deckmarch");
}
const macos = downloads.find((build) => build.id === "macos");
assert.ok(macos.downloadNotice.zh.includes("尚未完成 macOS 原生驗收")
  && macos.downloadNotice.en.includes("Native macOS testing has not been run"),
"macOS download discloses this release native NOT RUN without carrying older startup results");
const androidOffer = downloads.find((build) => build.id === "android");
const android = androidOffer.onlineUpdate ?? androidOffer;
const linux = downloads.find((build) => build.id === "linux");
assert.ok(linux.downloadNotice?.zh.includes("實體顯示卡") && linux.downloadNotice?.en.includes("GPU"),
  "Linux headless checks cannot certify desktop GPU or input");
assert.ok(!/(?:僅支援離線|offline-only|cannot join R23)/i.test(`${linux.note} ${linux.noteEn} ${linux.downloadNotice.zh} ${linux.downloadNotice.en}`),
  "Linux R23 must not retain the retired R19 offline restriction");
assert.ok(android.downloadNotice?.zh.includes("Android") && /(?:尚未|未).*實機驗證/.test(android.downloadNotice.zh)
  && android.downloadNotice?.en.includes("Android") && /(?:not been run|not been tested|untested)/i.test(android.downloadNotice.en),
"R23 Android clearly discloses this APK's native NOT RUN status before download");
assert.ok(!/(?:僅支援離線|offline-only|cannot join R23)/i.test(`${android.note} ${android.noteEn} ${android.downloadNotice.zh} ${android.downloadNotice.en}`),
  "Android R23 must not inherit the retained R19 offline restriction");
assert.equal((panel.match(/首次另下載約 /g) ?? []).length, 4);
assert.equal((panel.match(/First launch adds about /g) ?? []).length, 4);
assert.equal((panel.match(/程式 ZIP · Game ZIP/g) ?? []).length, 3);
assert.equal((panel.match(/程式 APK · Game APK/g) ?? []).length, 1);
const update = versions.versionManifest();
assert.equal(update.schema_version, 1);
for (const build of downloads) {
  const compatible = build.onlineUpdate ?? build;
  assert.equal(update.platforms[build.id].download_url, releases.downloadUrl(compatible));
  assert.equal(update.platforms[build.id].bytes, compatible.bytes, "Online update identifies its compatible package, not content or an offline preview");
}
assert.ok(Buffer.byteLength(JSON.stringify(update), "utf8") < 16 * 1024, "Game update response remains within the existing client limit");
assert.ok(/href="[^"]+\.apk"/.test(panel), "Android preview offers the final APK");

// The guide must describe the same draw-loss boundary and starter route as R15.
const deckRule = game.RESOURCE_RULES.find((rule) => rule.label === "Deck");
assert.ok(deckRule.note.includes("最後一張不會落敗") && deckRule.note.includes("再要抽牌時落敗"), "An empty deck loses only on a required draw, not when its last card is taken");
const starter = game.COLLECTION_FEATURES.find((rule) => rule.label === "Tutorial starter");
assert.ok(starter?.value === "60 張起始卡" && starter.note.includes("45 張對戰牌組") && starter.note.includes("直接對戰") && starter.note.includes("不扣新手抽卡額度"), "The tutorial starter is separate from free draws and ready to play");
const collection = await readFile(new URL("../src/components/collection-panel.tsx", import.meta.url), "utf8");
const guide = await readFile(new URL("../src/app/guide/page.tsx", import.meta.url), "utf8");
assert.ok(!collection.includes("湊滿") && !collection.includes("引導練習") && collection.includes("STARTER_KIT.reward") && help.STARTER_KIT.reward.includes("新手教學"), "The guide no longer presents free draws as the starting gate or uses the old tutorial name");
assert.ok(!collection.includes(GAME_FACTS.version) && !collection.includes("原生展示畫面"), "Menu screenshot caption neither stamps the current download version nor leaks internal capture provenance");
assert.ok(guide.includes("STARTER_KIT.cards") && guide.includes("STARTER_KIT.deck") && guide.includes("八章圖解說明書") && !guide.includes("八章圖解的「新手教學」"), "The guided tutorial and bundled illustrated rulebook are distinct");

async function pinnedManifest(path, filename, expectedSha256) {
  const name = basename(resolve(path));
  assert.ok(name === filename || (filename === "release.json" && name === "base-release.json"),
    "Compare only the named public release manifest or its fixed base-release.json evidence copy");
  const info = await lstat(path);
  assert.ok(info.isFile() && !info.isSymbolicLink() && info.size > 0 && info.size <= 2 * 1024 ** 2,
    "Release metadata is a bounded regular file");
  const bytes = await readFile(path);
  assert.equal(createHash("sha256").update(bytes).digest("hex"), expectedSha256, `${filename} matches its fixed SHA-256 pin`);
  return JSON.parse(bytes.toString("utf8"));
}

function matchesArtifact(build, artifact) {
  assert.ok(artifact, `${build.id} has a final packaged artifact in its own manifest`);
  assert.equal(build.file, artifact.filename);
  assert.equal(build.bytes, artifact.bytes);
  assert.equal(build.sha256, artifact.sha256);
  assert.deepEqual(build.content, artifact.content);
}

async function verifyArtifact(directory, artifact) {
  assert.match(artifact.filename, /^[A-Za-z0-9][A-Za-z0-9._-]{0,179}$/);
  assert.match(artifact.sha256, /^[a-f0-9]{64}$/);
  assert.ok(Number.isSafeInteger(artifact.bytes) && artifact.bytes > 0);
  const path = resolve(directory, artifact.filename);
  const before = await lstat(path);
  assert.ok(before.isFile() && !before.isSymbolicLink(), "Final artifact is a regular nonsymlink file");
  assert.equal(before.size, artifact.bytes, `${artifact.filename} actual bytes match the fixed manifest`);
  const hash = createHash("sha256");
  for await (const block of createReadStream(path)) hash.update(block);
  const after = await lstat(path);
  assert.equal(after.size, before.size, "Artifact size remained stable during verification");
  assert.equal(after.mtimeMs, before.mtimeMs, "Artifact remained unchanged during verification");
  assert.equal(hash.digest("hex"), artifact.sha256, `${artifact.filename} actual SHA-256 matches the fixed manifest`);
}

if (androidReleasePath) {
  for (const build of downloads) {
    const pin = releasePins[build.id];
    const mobile = build.id === "android";
    const path = mobile ? androidReleasePath : desktopPaths[build.id];
    const name = mobile ? "release-android.json" : "release.json";
    const checks = mobile ? "SHA256SUMS-android" : "SHA256SUMS";
    const final = await pinnedManifest(path, name, pin.manifest);
    assert.equal(final.schema, mobile ? "paper-raven-android-release/v1" : "paper-raven-streamed-player-release/v1");
    assert.equal(final.version, pin.version);
    assert.equal(final.build, pin.build);
    assert.equal(final.protocol, 43);
    assert.equal(final.minimum_build, 2026122902);
    assert.equal(final.source_revision, pin.revision);
    assert.equal(final.tag, pin.tag);
    assert.equal(final.delivery, "streamed");
    assert.equal(final.protection_mode, "encrypted");
    assert.deepEqual(final.artifacts.map((item) => item.platform).sort(), [...pin.platforms].sort());
    if (mobile) {
      assert.deepEqual(pin.platforms, ["android"]);
      assert.equal(final.android_signing.same_update_signer, true);
      assert.equal(final.android_signing.version_code, pin.build);
      assert.equal(final.android_signing.version_name, pin.version);
      assert.equal(final.android_signing.certificate_sha256, "bfa795125d9d51667f1bcab3f390e9c07add4b9e13434a40a34a8a130f3792dc");
      assert.equal(final.android_signing.package, "com.paperraven.deckmarch");
    }
    const artifact = final.artifacts.find((item) => item.platform === build.id);
    matchesArtifact(build, artifact);
    const files = final.artifacts.flatMap((item) => [item, item.content]);
    assert.deepEqual([...final.public_asset_allowlist].sort(), [...files.map((item) => item.filename), name, checks].sort());
    assert.equal(await readFile(resolve(dirname(path), checks), "utf8"),
      files.map((item) => `${item.sha256}  ${item.filename}\n`).join(""));
    // In a mixed wave only the still-offered platforms use the original R45 files.
    for (const file of [artifact, artifact.content]) await verifyArtifact(dirname(resolve(path)), file);
  }
}
console.log("PASS streamed downloads", androidReleasePath ? "four pinned manifests, checksums and all eight package/content hashes" : "website metadata only");
