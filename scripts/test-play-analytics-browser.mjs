// Builds an isolated copy without environment files, then exercises synthetic RPCs only.
// node scripts/test-play-analytics-browser.mjs [screenshot-directory]
import { strict as assert } from "node:assert";
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { chromium } from "playwright-core";
import { installAdminNavigationFixture } from "./lib/admin-navigation-fixture.mjs";
import { testSiteTraffic } from "./lib/site-traffic-browser.mjs";
import { testAdminLogin } from "./lib/admin-login-browser.mjs";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
// Webpack cannot resolve a junction to Next across Windows drive letters.
const scratch = await mkdtemp(join(process.platform === "win32" ? dirname(repo) : tmpdir(), "cardgame-admin-fixture-"));
const output = resolve(process.argv[2] ?? join(repo, "shots/admin-analytics"));
await mkdir(output, { recursive: true });
let server, browser;
const run = (args, cwd) => new Promise((accept, reject) => {
  const child = spawn(process.execPath, args, { cwd, stdio: ["ignore", "pipe", "pipe"] });
  let log = "";
  child.stdout.on("data", b => { log += b; }); child.stderr.on("data", b => { log += b; });
  child.on("error", reject);
  child.on("exit", code => code === 0 ? accept(log) : reject(new Error(`Command failed (${code}):\n${log}`)));
});
try {
  for (const path of ["src", "public", "package.json", "tsconfig.json", "next.config.ts", "postcss.config.mjs", "next-env.d.ts"]) {
    await cp(join(repo, path), join(scratch, path), { recursive: true, filter: path => !/(^|\/)\.env(?:\.|$)/.test(path) });
  }
  // The real console runs against intercepted local URLs only; credentials are synthetic.
  const apiPath = join(scratch, "src/data/supabase.ts");
  const apiSource = await readFile(apiPath, "utf8");
  assert(apiSource.includes('const ORIGIN = "https://xmyksnpupebxkskydkes.supabase.co";'));
  await writeFile(apiPath, apiSource.replace('const ORIGIN = "https://xmyksnpupebxkskydkes.supabase.co";', 'const ORIGIN = "/fixture-backend";'));
  await symlink(join(repo, "node_modules"), join(scratch, "node_modules"), process.platform === "win32" ? "junction" : "dir");
  await mkdir(join(scratch, "src/app/analytics-fixture"));
  await writeFile(join(scratch, "src/app/analytics-fixture/page.tsx"), `"use client";
import { useState } from "react";
import PlayAnalytics from "../admin/play-analytics";
import CardStatsPanel from "../admin/card-stats";
import MatchDuration from "../admin/match-duration";
import { AdminAPI, AdminError } from "../admin/admin-api";
import styles from "../admin/admin.module.css";
class FixtureAPI extends AdminAPI {
  override async rpc<T>(name: string, body: unknown): Promise<T> {
    const response = await fetch("/fixture-rpc/" + name, { method: "POST", body: JSON.stringify(body) });
    const result = await response.json();
    if (!response.ok) throw new AdminError(result.message, false, response.status);
    return result as T;
  }
}
export default function Fixture() {
  const [api] = useState(() => new FixtureAPI());
  const [signed, setSigned] = useState(true);
  return <main className={styles.root}><h1>管理統計 · 合成資料驗證</h1>
    <button onClick={() => setSigned(value => !value)}>{signed ? "Fixture 登出" : "Fixture 登入"}</button>
    {signed ? <>
      <PlayAnalytics siteOrigin="https://fixture.invalid" api={api} disabled={false} onExpired={() => setSigned(false)} />
      <PlayAnalytics siteOrigin="https://fixture.invalid" view="guests" api={api} disabled={false} onExpired={() => setSigned(false)} />
      <PlayAnalytics siteOrigin="https://fixture.invalid" view="player-rates" api={api} disabled={false} onExpired={() => setSigned(false)} />
      <MatchDuration api={api} disabled={false} onExpired={() => setSigned(false)} />
      <CardStatsPanel api={api} disabled={false} onExpired={() => setSigned(false)} />
    </> : <p>PRIVATE DATA CLEARED</p>}
  </main>;
}`);
  const generated_at = new Date().toISOString();
  const daily = Array.from({ length: 28 }, (_, i) => ({ day: `2026-10-${String(i + 1).padStart(2, "0")}`, registered: i === 8 ? null : i % 6,
    guest_installs: i % 4, guest_active: i === 8 ? null : i % 13, matches: i % 9 }));
  const online_samples = Array.from({ length: 31 }, (_, i) => ({ minute: new Date(Date.parse("2026-10-19T03:00:00Z") + i * 60000).toISOString(),
    online_connections: i === 10 ? null : i % 11, lobby_connections: i % 4, playing_connections: i % 7 })).filter((_, i) => i < 15 || i > 19);
  const dashboard = { generated_at, days: 28, counts: { registered: 96, collection_users: 81, admitted_users: 63, completed_users: 59,
    guest_installs: 145, guest_played: 102, guest_online: 0, formal_matches: 287, guest_play_seconds: 3600 }, daily,
    online_samples, servers: [{ server_id: "fixture-local", received_at: generated_at, fresh: true, verified_accounts: 0,
      presence: { online_players: 0, lobby_players: 0, playing_players: 0, public_rooms: 0, matches: 0, protocol: 1 } }],
    guest_modes: [{ mode: "pve", started: 20, wins: 12, losses: 3, draws: 0, abandoned: 5 }, { mode: "lan", started: 5, wins: 2, losses: 1, draws: 1, abandoned: 1 }],
    formal_outcomes: { defeat: 20, disconnect: 3, draws: 0 } };
  const tw = { country: "TW", visitors: 112, clicks: 32, launches: 12, ready: 9, tutorials: 4, matches: 7 };
  const us = { country: "US", visitors: 24, clicks: 8, launches: 4, ready: 4, tutorials: 2, matches: 1 };
  const traffic = {
    countries: { since: "2026-10-26", today: [tw, us], yesterday: [{...tw, visitors: 15, clicks: 0}],
      week: [{ ...tw, visitors: 120 }, us, { ...us, country: "ZZ", visitors: 3, clicks: 0 }] },
    schema_version: 1, today: "2026-10-28", first_day: "2026-10-01", generated_at, site_at: generated_at,
    guest_at: new Date(Date.parse(generated_at) - 90000000).toISOString(), session_at: null,
    events: [
      { day: "2026-10-28", source: "baha", event: "visit", hits: 128 },
      { day: "2026-10-28", source: "baha", event: "view", hits: 61 },
      { day: "2026-10-28", source: "baha", event: "windows", hits: 32 },
      { day: "2026-10-28", source: "discord", event: "visit", hits: 10 },
      { day: "2026-10-28", source: "discord", event: "macos", hits: 6 },
      { day: "2026-10-28", source: "jp_group", event: "visit", hits: 6 },
      { day: "2026-10-28", source: "jp_group", event: "macos", hits: 2 },
      { day: "2026-10-28", source: "game_dev", event: "visit", hits: 5 },
      { day: "2026-10-28", source: "game_dev", event: "view", hits: 1 },
      { day: "2026-10-28", source: "game_dev", event: "windows", hits: 2 },
      { day: "2026-10-28", source: "indie_games", event: "visit", hits: 4 },
      { day: "2026-10-28", source: "indie_games", event: "android", hits: 1 },
      { day: "2026-10-28", source: "discord", event: "mirror", hits: 2 },
      { day: "2026-10-27", source: "facebook", event: "visit", hits: 18 },
    ],
  };
  const group = (source, mode, reason, n) => ({ source, mode, version: "v1.2.3", reason, samples: n,
    avg_seconds: n ? 145.25 : null, median_seconds: n ? 120 : null, p90_seconds: n ? 240 : null, total_seconds: n ? 145.25 * n : null });
  const duration = { schema_version: 2, generated_at, versions: ["2026.12.30-R46", "2026.12.29-R45", "v1.2.3", "delayed", "no-such-version"],
    activity: [{ version: "2026.12.30-R46", started: 0, completed: 0 }, { version: "2026.12.29-R45", started: 3, completed: 2 }],
    turns: [{ mode: "ranked", samples: 15, median: 11, p90: 22, max: 25 }], groups: [group("server", "ranked", "defeat", 12), group("server", "ranked", "concede", 3),
    group("server", "casual", "disconnect", 0), group("self_reported", "pve", "completed", 5), group("self_reported", "hotseat", "abandoned", 2)],
    matches: [
      { match_id: "fixture-formal-new", source: "server", mode: "ranked", version: "v1.2.3", reason: "defeat", duration_seconds: 125.5, completed_at: "2026-10-19T03:00:00Z" },
      { match_id: "fixture-formal-legacy", source: "server", mode: "casual", version: null, reason: "disconnect", duration_seconds: null, completed_at: "2026-10-18T03:00:00Z" },
      { match_id: "fixture-anonymous-zero", source: "self_reported", mode: "hotseat", version: "v1.2.3", reason: "abandoned", duration_seconds: 0, completed_at: "2026-10-17T03:00:00Z" },
    ], accounts: [
      { account_id: "fixture-account-001", total_seconds: 2137.25, server_seconds: 1500, self_reported_seconds: 637.25, matches: 15 },
      { account_id: "fixture-legacy-account", total_seconds: null, matches: 2 },
      { account_id: "fixture-zero-account", total_seconds: 0, server_seconds: 0, self_reported_seconds: 0, matches: 1 },
    ] };
  const cardRow = (card_id, extra = {}) => ({ card_id, decks_with: 12, deck_rate: 40, drawn: 30, played: 18, recycled: 4,
    play_rate: 60, recycle_rate: 13.3, summoned: 16, skill_units: 9, skill_uses: 14, skill_use_rate: 56.3, skill_chances: 20,
    skill_chance_uses: 11, chance_use_rate: 55, avg_alive_turns: 1.8, left_death: 12, left_recall: 1, left_other: 0, left_end: 3,
    deck_wins: 7, deck_losses: 5, edit_seen: 14, edit_kept: 11, edit_keep_rate: 78.6, edit_added: 4, ...extra });
  const cardStats = { generated_at, days: 28, source: "official", controller: "human", mode: null, version: null, matches: 15,
    decks: 30, deck_edits: 9, modes: [{ mode: "ranked", matches: 10 }, { mode: "casual", matches: 5 }],
    versions: [{ version: "2026.10.29-R22", matches: 6 }, { version: "2026.10.29-R21", matches: 9 }],
    cards: [cardRow("tf_tide_healer"), cardRow("soldier", { edit_seen: 12, edit_kept: 5, edit_keep_rate: 41.7, recycle_rate: 45 }),
      cardRow("knight", { skill_chances: 0, skill_chance_uses: 0, chance_use_rate: null, edit_seen: 0, edit_kept: 0, edit_keep_rate: null })] };
  if (process.argv.includes("--serve-fixture")) await installAdminNavigationFixture(scratch, { dashboard, duration, cards: cardStats });
  const portProbe = createServer();
  await new Promise(resolve => portProbe.listen(0, "127.0.0.1", resolve));
  const port = portProbe.address().port;
  await new Promise(resolve => portProbe.close(resolve));
  const origin = `http://127.0.0.1:${port}`;
  process.env.SITE_URL = origin;
  const buildLog = await run([join(repo, "node_modules/next/dist/bin/next"), "build", scratch, "--webpack"], scratch);
  await writeFile(join(output, "build.log"), buildLog);
  console.log("PASS full Next production build in isolated copy (loopback origin, existing dependencies, webpack)");
  server = spawn(process.execPath, [join(repo, "node_modules/next/dist/bin/next"), "start", scratch, "--hostname", "127.0.0.1", "-p", String(port)], { cwd: scratch, stdio: ["ignore", "pipe", "pipe"] });
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Fixture server did not become ready")), 30000);
    server.stdout.on("data", b => { if (b.toString().includes("Ready")) { clearTimeout(timeout); resolve(); } });
    server.on("error", reject); server.on("exit", code => reject(new Error(`Fixture server exited ${code}`)));
  });
  if (process.argv.includes("--serve-fixture")) {
    console.log(`LOCAL FIXTURE READY http://127.0.0.1:${port}/admin#card-stats`);
    console.log(`Controls / request log: http://127.0.0.1:${port}/fixture-backend/control`);
    console.log("Login: fixture-admin@example.invalid / synthetic-password-only. All data is synthetic and all RPCs remain local.");
    await new Promise(resolve => { process.once("SIGTERM", resolve); process.once("SIGINT", resolve); });
    process.exitCode = 0;
  } else {
  const chromePath = process.env.CHROME_PATH ?? (process.platform === "win32"
    ? "C:/Program Files/Google/Chrome/Application/chrome.exe"
    : process.platform === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : "/usr/bin/google-chrome");
  browser = await chromium.launch({ executablePath: chromePath, headless: true });
  await testSiteTraffic(browser, origin);
  let scenario = "normal";
  let delayDashboard = false;
  const requests = [], errors = [], outside = [];
  const contexts = [];
  const makePage = async mobile => {
    const context = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 1000 }, isMobile: mobile, hasTouch: mobile });
    contexts.push(context);
    await context.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.hostname !== "127.0.0.1") { outside.push(url.origin); return route.abort(); }
      if (!url.pathname.startsWith("/fixture-rpc/")) return route.continue();
      const name = url.pathname.split("/").at(-1), params = route.request().postDataJSON();
      requests.push({ name, params });
      let result;
      if (name === "tcg_admin_match_analytics_v2") {
        if (scenario === "missing") return route.fulfill({ status: 404, json: { message: "管理資料庫尚未安裝，請先完成後台遷移。" } });
        if (scenario === "expired") return route.fulfill({ status: 403, json: { message: "沒有管理權限" } });
        const matches = row => (!params.p_mode || row.mode === params.p_mode) && (!params.p_version || row.version === params.p_version) && (!params.p_reason || row.reason === params.p_reason);
        result = { ...duration, activity: params.p_period === "yesterday" ? [] :
          duration.activity.filter(r => !params.p_version || r.version === params.p_version), groups: duration.groups.filter(matches), matches: duration.matches.filter(matches), accounts: params.p_mode || params.p_version || params.p_reason ? [] : duration.accounts };
        if (params.p_version === "delayed") {
          await new Promise(resolve => setTimeout(resolve, 600));
          result = { ...duration, matches: [{ ...duration.matches[0], match_id: "STALE-PRIVATE-RESULT" }] };
        }
      } else if (name === "tcg_admin_card_stats") {
        if (scenario === "missing") return route.fulfill({ status: 404, json: { message: "管理資料庫尚未安裝，請先完成後台遷移。" } });
        if (scenario === "expired") return route.fulfill({ status: 403, json: { message: "沒有管理權限" } });
        result = { ...cardStats, mode: params.p_mode, version: params.p_version, cards: params.p_version ? cardStats.cards.slice(0, 1) : cardStats.cards };
      } else if (name === "tcg_admin_play_dashboard") {
        if (delayDashboard) await new Promise(resolve => setTimeout(resolve, 600));
        result = dashboard;
      }
      else if (name === "tcg_admin_guest_players") result = { page: 0, total: 0, players: [] };
      else if (name === "tcg_admin_player_rates") result = { page: 0, players: [{ id: "fixture-player", email: "fixture@example.invalid", wins: 3, losses: 1, draws: 0, total: 4, win_rate: 75, loss_rate: 25, verified_match_online: false }] };
      // Optional panels before their migrations show 「尚未啟用」.
      else if (name === "tcg_admin_boot_progress") result = [{
        version: "fixture", launched: 100, download_started: 44, cache_hits: 30, content_ready: 72,
        menu_reached: 70, tutorial_started: 52, tutorial_completed: 28, first_match: 22,
        finished: 15, second_match: 8, updated_at: null, download_ready: 33, practice_offered: 90,
        drill_started: 82, drill_won: 41, early_started: 72, early_completed: 54,
      }];
      else if (name === "tcg_admin_tutorial_versions") result = [
        { version: "fixture", step: 0, name: "MULLIGAN", steps: 19, installs: 18, completed: 0 },
        { version: "fixture", step: 16, name: "HERO", steps: 19, installs: 1, completed: 1 },
        { version: "fixture", step: 17, name: "COMPLETE", steps: 19, installs: 53, completed: 53 },
      ];
      else if (["tcg_admin_player_regions", "tcg_admin_site_traffic", "tcg_admin_growth", "tcg_admin_internal_installs"].includes(name))
        return route.fulfill({ status: 404, json: { code: "PGRST202", message: `Could not find the function public.${name}` } });
      else throw new Error(`Unexpected fixture RPC ${name}`);
      return route.fulfill({ json: result });
    });
    const page = await context.newPage(); page.on("pageerror", error => errors.push(error.message));
    await page.goto(`http://127.0.0.1:${port}/analytics-fixture`, { waitUntil: "networkidle" });
    return page;
  };
  for (const mobile of [false, true]) {
    scenario = "normal";
    const page = await makePage(mobile), prefix = mobile ? "mobile" : "desktop";
    const section = page.getByRole("region", { name: "對局耗時分析", exact: true });
    await section.getByText("fixture-formal-new", { exact: true }).waitFor();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "Page has no horizontal overflow");
    await page.getByText(/官網統計尚未啟用/).waitFor();
    await page.getByText(/玩家地區統計尚未啟用/).waitFor();
    const bootPanel = page.locator("article").filter({ has: page.getByRole("heading", { name: "首次遊玩 · 各版本累計" }) }).first();
    await bootPanel.getByText("逆轉練習", { exact: true }).waitFor();
    assert((await bootPanel.innerText()).includes("33 / 44"));
    const practiceTable = bootPanel.getByRole("table", { name: "啟動頁練習" });
    assert(await practiceTable.evaluate(table => table.scrollWidth <= table.parentElement.clientWidth + 1),
      "All practice metrics are visible without sideways scrolling");
    await bootPanel.getByText(/教學停在哪一步.*完成 54／72 台/).click();
    const tutorialTable = bootPanel.getByRole("table", { name: "教學步驟統計" });
    assert(await tutorialTable.evaluate(table => table.scrollWidth <= table.parentElement.clientWidth + 1),
      "All tutorial columns are visible without sideways scrolling");
    const hero = bootPanel.getByRole("row").filter({ hasText: "攻擊英雄" });
    assert.deepEqual(await hero.locator("td").allTextContents(), ["54", "0", "0.0%"]);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "Tutorial stays inside the page");
    await bootPanel.screenshot({ path: join(output, prefix + "-boot.png") });
    const dailyPanel = page.locator("article").filter({ has: page.getByRole("heading", { name: "每日玩家活動 · 近 28 日" }) });
    const plot = dailyPanel.locator("svg");
    await plot.focus(); await page.keyboard.press("Home");
    assert((await dailyPanel.locator('[aria-live="polite"]').innerText()).includes("2026-10-01"));
    await page.keyboard.press("ArrowRight");
    assert((await dailyPanel.locator('[aria-live="polite"]').innerText()).includes("2026-10-02"));
    await dailyPanel.screenshot({ path: join(output, `${prefix}-daily-bar.png`) });
    await dailyPanel.getByRole("combobox", { name: "每日趨勢圖類型" }).selectOption("line");
    await plot.focus(); await page.keyboard.press("Home");
    for (let i = 0; i < 8; i++) await page.keyboard.press("ArrowRight");
    assert((await dailyPanel.locator('[aria-live="polite"]').innerText()).includes("無資料"));
    await dailyPanel.getByRole("button", { name: /新增註冊/ }).click();
    assert.equal(await dailyPanel.getByRole("button", { name: /新增註冊/ }).getAttribute("aria-pressed"), "false");
    await dailyPanel.getByRole("button", { name: /新增註冊/ }).click();
    await plot.scrollIntoViewIfNeeded();
    if (mobile) await plot.tap({ position: { x: 90, y: 100 } }); else await plot.hover({ position: { x: 90, y: 100 } });
    assert(!(await dailyPanel.locator('[aria-live="polite"]').innerText()).includes("2026-10-09"), "Pointer/touch selects exact day");
    await dailyPanel.screenshot({ path: join(output, `${prefix}-daily.png`) });
    const online = page.locator("article").filter({ has: page.getByRole("heading", { name: "主機連線 · 最近 24 小時" }) });
    await online.locator("svg").focus(); await page.keyboard.press("Home");
    assert((await online.locator('[aria-live="polite"]').innerText()).includes("全部：0 條"));
    await online.screenshot({ path: join(output, `${prefix}-online.png`) });
    assert((await section.innerText()).includes("0 秒") && (await section.innerText()).includes("未記錄"));
    await section.getByText("指標說明", { exact: true }).click();
    for (const text of ["各版本開局與完賽 · 今天", "包含管理者對局", "自行回報含登入與匿名玩家", "帳號累計排除管理者"]) {
      assert((await section.innerText()).includes(text), text);
    }
    await section.getByText("指標說明", { exact: true }).click();
    const accounts = section.getByRole("region", { name: "帳號累積時間表", exact: true });
    const accountRow = accounts.getByRole("row").filter({ hasText: "fixture-account-001" });
    for (const text of ["2,137.25 秒", "1,500 秒", "637.25 秒"]) assert((await accountRow.innerText()).includes(text), text);
    assert.equal(await accounts.getByRole("row").filter({ hasText: "fixture-legacy-account" }).getByRole("cell", { name: "未提供來源拆分", exact: true }).count(), 2);
    assert.equal(await accounts.getByRole("row").filter({ hasText: "fixture-zero-account" }).getByRole("cell", { name: "0 秒", exact: true }).count(), 2);
    await section.screenshot({ path: join(output, `${prefix}-duration.png`) });
    await accounts.screenshot({ path: join(output, `${prefix}-account-sources.png`) });
    if (mobile) {
      const summaryTable = section.getByRole("region", { name: "正式伺服器耗時表", exact: true });
      await summaryTable.focus(); await page.keyboard.press("ArrowRight");
      await page.waitForFunction(() => document.activeElement.scrollLeft > 0);
      await summaryTable.evaluate(element => { element.scrollLeft = element.scrollWidth; });
      await summaryTable.screenshot({ path: join(output, "mobile-duration-statistics.png") });
      const matchTable = section.getByRole("region", { name: "近期對局耗時表", exact: true });
      await matchTable.evaluate(element => { element.scrollLeft = element.scrollWidth; });
      await matchTable.screenshot({ path: join(output, "mobile-duration-values.png") });
      await accounts.evaluate(element => { element.scrollLeft = element.scrollWidth; });
      await accounts.screenshot({ path: join(output, "mobile-account-source-values.png") });
    }
    const cards = page.getByRole("region", { name: "卡牌統計", exact: true });
    const cardTable = cards.getByRole("region", { name: "逐卡統計表", exact: true });
    assert((await cardTable.innerText()).includes("18 次打出／30 抽"), "Default view exposes denominators");
    await cards.getByRole("combobox", { name: "散佈圖卡牌" }).selectOption("soldier");
    assert((await cards.locator('[aria-live="polite"]').innerText()).includes("士兵"));
    await cards.locator("svg").focus(); await page.keyboard.press("End");
    assert((await cards.locator('[aria-live="polite"]').innerText()).includes("騎士"));
    await cards.getByRole("checkbox", { name: "詳細數據", exact: true }).check();
    await cardTable.getByText("tf_tide_healer", { exact: true }).waitFor();
    assert.deepEqual(requests.find(r => r.name === "tcg_admin_card_stats").params, { p_days: 28, p_source: "official",
      p_controller: "human", p_include_tokens: false, p_mode: null, p_version: null });
    const soldierRow = await cardTable.getByRole("row").filter({ hasText: "soldier" }).innerText();
    for (const text of ["士兵", "41.7%", "保留 5／12", "改牌時常被拿掉", "常被回收"]) assert(soldierRow.includes(text), text);
    assert((await cardTable.getByRole("row").filter({ hasText: "knight" }).innerText()).includes("無樣本"));
    const cardSummary = (await cards.innerText()).replace(/\s+/g, " ");
    assert(cardSummary.includes("9 次改牌") && cardSummary.includes("已套用：近 28 日 · 正式對戰 · 真人"));
    await cards.getByRole("combobox", { name: "卡牌統計排序" }).selectOption("edit_keep_rate");
    await cards.getByRole("checkbox", { name: "由低到高" }).check();
    assert.deepEqual(await cardTable.locator("tbody tr td:first-child small").allInnerTexts(), ["soldier", "tf_tide_healer", "knight"],
      "Lowest retention first, no-sample rows last");
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "Card table scrolls inside its region");
    await cards.screenshot({ path: join(output, `${prefix}-card-stats.png`) });
    await cards.getByText("進階篩選", { exact: true }).click();
    assert((await cards.getByRole("combobox", { name: "統計模式" }).innerText()).includes("天梯（10 局）"));
    await cards.getByRole("combobox", { name: "統計模式" }).selectOption("ranked");
    await cards.getByText("篩選尚未套用，下方仍顯示原查詢結果。").waitFor();
    await cards.getByRole("button", { name: "還原篩選" }).click();
    assert.equal(await cards.getByRole("combobox", { name: "統計模式" }).inputValue(), "");
    await cards.getByRole("combobox", { name: "統計模式" }).selectOption("ranked");
    await cards.getByRole("combobox", { name: "統計版本" }).selectOption("2026.10.29-R22");
    await cards.getByRole("button", { name: "套用／更新卡牌統計" }).click();
    await cards.getByText("天梯 · 2026.10.29-R22", { exact: false }).waitFor();
    assert.deepEqual(requests.filter(r => r.name === "tcg_admin_card_stats").at(-1).params, { p_days: 28, p_source: "official",
      p_controller: "human", p_include_tokens: false, p_mode: "ranked", p_version: "2026.10.29-R22" });
    assert(!(await cardTable.innerText()).includes("士兵"), "Filtered card response replaces the previous rows");
    const activity = section.getByRole("region", { name: "各版本開局與完賽" });
    const period = section.getByRole("combobox", { name: "耗時日期" });
    const version = section.getByRole("combobox", { name: "耗時版本" });
    const submit = section.getByRole("button", { name: "查詢", exact: true });
    assert.equal(await period.inputValue(), "today");
    assert.deepEqual(await activity.getByRole("row").filter({ hasText: "R45" }).getByRole("cell").allTextContents(),
      ["R45 · 2026.12.29", "3", "2"]);
    assert.deepEqual(await activity.getByRole("row").filter({ hasText: "R46" }).getByRole("cell").allTextContents(),
      ["R46 · 2026.12.30", "0", "0"]);
    assert(await activity.evaluate(el => el.scrollWidth <= el.clientWidth+1));
    await period.selectOption("yesterday");
    await version.selectOption({ label: "R46 · 2026.12.30" });
    await submit.click();
    await activity.getByText("目前篩選下尚無對局回報。").waitFor();
    assert.deepEqual(requests.filter(r => r.name === "tcg_admin_match_analytics_v2").at(-1).params,
      { p_period: "yesterday", p_mode: "", p_version: "2026.12.30-R46", p_reason: "" });
    await period.selectOption("week");
    await version.selectOption("2026.12.29-R45");
    await submit.click();
    await activity.getByText("各版本開局與完賽 · 近 7 天").waitFor();
    assert.equal(await activity.getByRole("row").count(), 2);
    await period.selectOption("all");
    await page.getByRole("combobox", { name: "耗時模式" }).selectOption("ranked");
    await version.selectOption("v1.2.3");
    await page.getByRole("combobox", { name: "耗時原因" }).selectOption("concede");
    await section.getByRole("button", { name: "查詢", exact: true }).click();
    await page.waitForFunction(() => !document.body.innerText.includes("耗時資料載入中"));
    assert.deepEqual(requests.filter(r => r.name === "tcg_admin_match_analytics_v2").at(-1).params, { p_period: "all", p_mode: "ranked", p_version: "v1.2.3", p_reason: "concede" });
    assert(!(await section.innerText()).includes("fixture-formal-new"));
    await version.selectOption("delayed");
    const delayed = page.waitForRequest(request => request.url().includes("tcg_admin_match_analytics_v2") && request.postDataJSON().p_version === "delayed");
    await section.getByRole("button", { name: "查詢", exact: true }).click(); await delayed;
    await version.selectOption("no-such-version");
    await section.getByRole("button", { name: "查詢", exact: true }).click();
    await page.waitForTimeout(850);
    assert(!(await section.innerText()).includes("STALE-PRIVATE-RESULT"), "Stale filter response is discarded");
    assert((await section.innerText()).includes("尚無近期對局"));
    scenario = "missing";
    await section.getByRole("button", { name: "查詢", exact: true }).click();
    await section.getByText(/對局耗時分析尚未啟用/).waitFor();
    assert((await page.locator("body").innerText()).includes("fixture@example.invalid") && await dailyPanel.isVisible(), "Missing duration RPC does not erase overview");
    await cards.getByRole("button", { name: "套用／更新卡牌統計" }).click();
    await cards.getByText(/卡牌統計尚未啟用/).waitFor();
    assert((await cards.innerText()).includes("請聯絡維護人員") && await dailyPanel.isVisible(),
      "Missing card stats RPC provides a concise next step and leaves the overview");
    delayDashboard = true;
    const delayedOverview = page.waitForRequest(request => request.url().includes("tcg_admin_play_dashboard"));
    await page.getByRole("region", { name: "遊玩統計", exact: true }).getByRole("button", { name: "更新", exact: true }).click(); await delayedOverview;
    const indicator = page.getByRole("progressbar", { name: "載入遊玩統計" });
    await indicator.waitFor();
    assert.equal((await indicator.boundingBox()).height, 3);
    assert.equal(await indicator.getAttribute("aria-valuenow"), null, "Unknown wait time has no invented percentage");
    scenario = "expired";
    await section.getByRole("button", { name: "查詢", exact: true }).click();
    await page.getByText("PRIVATE DATA CLEARED").waitFor();
    await page.waitForTimeout(850); delayDashboard = false;
    assert(!(await page.locator("body").innerText()).includes("fixture@example.invalid"));
    assert.equal(await page.getByRole("region", { name: "遊玩統計", exact: true }).count(), 0);
    scenario = "normal";
    await page.getByRole("button", { name: "Fixture 登入" }).click();
    await section.getByText("fixture-formal-new", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Fixture 登出" }).click();
    await page.getByText("PRIVATE DATA CLEARED").waitFor();
    assert(!(await page.locator("body").innerText()).includes("fixture-account-001"));
    console.log(`PASS ${prefix}: keyboard/hover/touch, units/ticks, zero/null, series filters, exact backend params, stale responses, missing RPC isolation, revoked access/logout, card stats filters/sort/retention`);
  }
  for (const mobile of [false, true]) {
    const context = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 1000 }, isMobile: mobile, hasTouch: mobile });
    contexts.push(context);
    const calls = [];
    let holdRefresh, outage = false;
    let regionRows = [];
    let denyCards = false, uncertainChange = true, slowCards = false;
    const user = { id: "navigation-player", email: "navigation-player@example.invalid", created_at: generated_at,
      email_confirmed_at: generated_at, last_sign_in_at: generated_at, suspended: false, has_wallet: true,
      pack_tickets: 2, starter_draws_remaining: 0, card_types: 1, card_copies: 1 };
    const detail = { user, wallet: { pack_tickets: 2, starter_draws_remaining: 0, opened_packs: 1, last_claim_day: null },
      collection: { soldier: 1 }, restriction: { suspended: false }, record: { wins: 1, losses: 0, draws: 0, total: 1 },
      receipts: [], matches: [], last_submitted_deck: null, audit: [] };
    await context.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.hostname !== "127.0.0.1") { outside.push(url.origin); return route.abort(); }
      if (!url.pathname.startsWith("/fixture-backend/")) return route.continue();
      const name = url.pathname.split("/").at(-1), body = route.request().postDataJSON();
      calls.push({ name, body });
      let result;
      if (name === "token" && body.refresh_token && outage) return route.fulfill({ status: 503, json: {} });
      if (name === "token" && body.refresh_token && holdRefresh) await holdRefresh;
      if (name === "token") result = { access_token: "synthetic-access", refresh_token: "synthetic-refresh", expires_in: 3600 };
      // Second factor: one already-enrolled authenticator; verifying it returns the aal2 session.
      else if (name === "user") result = { factors: [{ id: "00000000-0000-4000-8000-0000000000f1", factor_type: "totp", status: "verified" }] };
      else if (name === "challenge") result = { id: "00000000-0000-4000-8000-0000000000c1" };
      else if (name === "verify") result = { access_token: "synthetic-access-aal2", refresh_token: "synthetic-refresh-aal2", expires_in: 3600 };
      else if (name === "logout") result = {};
      else if (name === "tcg_admin_session") result = { account_id: "fixture-admin", email: "fixture-admin@example.invalid", access_level: "operator" };
      else if (name === "tcg_admin_card_stats") {
        if (slowCards) await new Promise(resolve => setTimeout(resolve, 650));
        if (denyCards) return route.fulfill({ status: 403, json: { code: "42501", message: "Permission revoked" } });
        result = cardStats;
      } else if (name === "tcg_admin_play_dashboard") result = {
        ...dashboard, daily: daily.map(row => row.day === traffic.today ? { ...row, guest_installs: 0 } : row),
      };
      else if (name === "tcg_admin_site_traffic") result = traffic;
      else if (name === "tcg_admin_player_regions") result = {
        schema_version: 1, total_installs: dashboard.counts.guest_installs, regions: regionRows,
      };
      else if (name === "tcg_admin_players") result = { registered: 2, total: 1, page: 0, page_size: 25, players: [user] };
      else if (name === "tcg_admin_player") result = detail;
      else if (name === "tcg_admin_player_mail") result = { total: 1, items: [{ id: "private-mail", title: "PRIVATE MAIL TITLE", body: "PRIVATE MAIL BODY", pack_tickets: 1,
        sender_id: "fixture-admin", reason: "Fixture verification", created_at: generated_at, claimed_at: null, tickets_before: null, tickets_after: null }] };
      else if (name === "tcg_admin_player_rates") result = { page: 0, players: [{ ...user, wins: 1, losses: 0, draws: 0, total: 1, win_rate: 100, loss_rate: 0, verified_match_online: false }] };
      else if (name === "tcg_admin_guest_players") result = { page: 0, total: 0, players: [] };
      else if (name === "tcg_admin_match_analytics_v2") result = duration;
      else if (name === "tcg_admin_change") {
        if (uncertainChange) return route.fulfill({ status: 503, json: { message: "Synthetic uncertain operation" } });
        result = {};
      } else if (["tcg_admin_growth", "tcg_admin_demo_diamonds", "tcg_admin_boot_progress", "tcg_admin_internal_installs", "tcg_admin_tutorial_versions"].includes(name)) {
        // Optional panels before their migrations: the console shows 「尚未啟用」 and keeps working.
        return route.fulfill({ status: 404, json: { code: "PGRST202", message: `Could not find the function public.${name}` } });
      } else throw new Error(`Unexpected console fixture RPC ${name}`);
      return route.fulfill({ json: result });
    });
    const page = await context.newPage();
    page.on("pageerror", error => errors.push(error.message));
    const login = async () => {
      await page.getByRole("textbox", { name: "管理者 Email", exact: true }).fill("fixture-admin@example.invalid");
      await page.getByLabel("管理後台密碼", { exact: true }).fill("synthetic-password-only");
      await page.getByRole("button", { name: "登入管理後台", exact: true }).click();
      await page.getByLabel("驗證 App 的 6 位數字", { exact: true }).fill("123456");
      await page.getByRole("button", { name: "驗證並進入", exact: true }).click();
      await page.getByRole("button", { name: "登出", exact: true }).waitFor();
    };
    const select = async (id, label, waitForHeading = true) => {
      if (mobile) await page.getByRole("combobox", { name: "後台功能", exact: true }).selectOption(id);
      else await page.getByRole("navigation", { name: "後台功能", exact: true }).getByRole("link", { name: new RegExp(label) }).click();
      if (waitForHeading) await page.getByRole("heading", { level: 1, name: label, exact: true }).waitFor();
    };
    await page.goto(`http://127.0.0.1:${port}/admin#card-stats`, { waitUntil: "networkidle" });
    assert.equal(calls.length, 0, "Signed-out console requests no private data");
    await login();
    await page.getByRole("region", { name: "逐卡統計表", exact: true }).waitFor();
    // The header's demo-request badge polls on every page; everything else must be card statistics only.
    assert.deepEqual(calls.filter(c => c.name.startsWith("tcg_admin_") && c.name !== "tcg_admin_demo_diamonds").map(c => c.name),
      ["tcg_admin_session", "tcg_admin_session", "tcg_admin_card_stats"],
      "Deep link checks administrator membership before and after the authenticator code, then loads only card statistics");
    assert.ok(calls.findIndex(c => c.name === "verify") < calls.findLastIndex(c => c.name === "tcg_admin_session"),
      "The console opens only after the authenticator code is verified");
    // Hold the refresh request open: no password form or private content during the round trip.
    let releaseRefresh;
    holdRefresh = new Promise(resolve => { releaseRefresh = resolve; });
    const refreshing = page.waitForRequest("**/token?grant_type=refresh_token");
    await page.reload({ waitUntil: "domcontentloaded" });
    await refreshing;
    const loginForms = await page.getByLabel("管理者 Email", { exact: true }).count();
    const restoring = await page.getByText("正在恢復登入…", { exact: true }).isVisible();
    const privateButtons = await page.getByRole("button", { name: "登出", exact: true }).count();
    await page.screenshot({ path: join(output, `${mobile ? "mobile" : "desktop"}-restoring.png`) });
    releaseRefresh();
    await page.getByRole("region", { name: "逐卡統計表", exact: true }).waitFor();
    assert.equal(loginForms, 0, "Restore must not flash password form");
    assert(restoring && !privateButtons);
    outage = true;
    await page.reload();
    await page.getByRole("button", { name: "重試恢復登入" }).waitFor();
    assert.equal(await page.getByLabel("管理者 Email", { exact: true }).count(), 0);
    outage = false;
    await page.getByRole("button", { name: "重試恢復登入" }).click();
    await page.getByRole("region", { name: "逐卡統計表", exact: true }).waitFor();
    assert.equal(new URL(page.url()).hash, "#card-stats");
    assert.equal(calls.filter(c => c.name === "verify").length, 1);
    assert.equal(await page.getByRole("region", { name: "遊玩統計", exact: true }).count(), 0);
    await select("analytics", "營運總覽");
    await page.getByRole("heading", { name: "每日玩家活動 · 近 28 日" }).waitFor();
    assert.equal(await page.getByRole("region", { name: "卡牌統計", exact: true }).count(), 0, "Previous page unmounts");
    assert.equal(calls.filter(c => ["tcg_admin_guest_players", "tcg_admin_player_rates", "tcg_admin_players", "tcg_admin_match_analytics_v2"].includes(c.name)).length, 0);
    const demo = page.getByRole("article", { name: "Demo 營運快照" });
    const regions = page.getByRole("article", { name: "玩家地區" });
    const prefix = mobile ? "mobile" : "desktop";
    await regions.getByText("待回報", { exact: true }).waitFor();
    await regions.screenshot({ path: join(output, prefix + "-regions-pending.png") });
    regionRows = [{ region: "JP", installs: 8 }, { region: "TW", installs: 2 }];
    const refresh = page.getByRole("region", { name: "遊玩統計", exact: true }).getByRole("button", { name: "更新", exact: true });
    await refresh.click();
    await regions.getByText(/已回報 10 台 · 未回報 135 台/).waitFor();
    assert.match(await regions.innerText(), /日本[\s\S]+80%/);
    assert(await regions.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    await regions.screenshot({ path: join(output, prefix + "-regions.png") });
    await demo.getByRole("cell", { name: "巴哈姆特", exact: true }).waitFor();
    assert.deepEqual(await demo.getByRole("row", { name: /日本社團/ }).getByRole("cell").allTextContents(),
      ["日本社團", "6", "6", "2"]);
    assert.deepEqual(await demo.getByRole("row", { name: /Game Dev/ }).getByRole("cell").allTextContents(),
      ["Game Dev", "5", "6", "2"]);
    assert.deepEqual(await demo.getByRole("row", { name: /Indie Games/ }).getByRole("cell").allTextContents(),
      ["Indie Games", "4", "4", "1"]);
    assert.deepEqual(await demo.locator("dl").first().locator("dd").allTextContents(), ["153次", "215次", "43次", "0台"]);
    await demo.getByText(/近 24 小時卻沒有遊客回報/).waitFor();
    const countries = demo.getByRole("table", { name: "各國統計" });
    assert.deepEqual(await countries.locator("tbody tr").first().locator("td").allTextContents(), ["112", "32", "12", "9", "4", "7"]);
    await demo.getByRole("button", { name: "昨天" }).click();
    assert.equal(await countries.locator("tbody td").first().textContent(), "15");
    assert.equal(await demo.locator("dl dd").first().textContent(), "18次");
    await demo.getByRole("button", { name: "近 7 天" }).click();
    assert.equal(await demo.locator("dl dd").first().textContent(), "171次");
    assert.equal(await countries.locator("tbody td").first().textContent(), "120");
    await countries.getByText("未知", { exact: true }).waitFor();
    assert(await countries.locator("thead th").first().evaluate(el => el.clientWidth >= 90));
    await demo.getByRole("region", { name: "各國流量與遊玩" }).screenshot({ path: join(output, mobile ? "mobile-countries.png" : "desktop-countries.png") });
    const details = demo.getByText("近 7 天每日明細", { exact: true });
    await details.click();
    assert.equal(await demo.getByRole("region", { name: "官網與遊戲每日明細" }).locator("tbody tr").count(), 7);
    await details.click();
    await demo.getByText("製作宣傳連結", { exact: true }).click();
    for (const channel of ["baha", "facebook", "discord", "line", "jp_group", "game_dev", "indie_games"]) {
      await demo.getByRole("combobox", { name: "宣傳來源" }).selectOption(channel);
      assert.equal(await demo.getByLabel("宣傳網址").inputValue(), origin + "/?utm_source=" + channel);
    }
    if (mobile) {
      await demo.evaluate(el => window.scrollBy(0, el.getBoundingClientRect().top - 78));
      await page.screenshot({ path: join(output, "mobile-traffic.png") });
      await demo.getByLabel("宣傳網址").scrollIntoViewIfNeeded();
      await page.screenshot({ path: join(output, "mobile-traffic-detail.png") });
    } else await demo.screenshot({ path: join(output, "desktop-traffic.png") });
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const navigation = mobile ? page.getByRole("combobox", { name: "後台功能", exact: true }) : page.getByRole("navigation", { name: "後台功能", exact: true });
    const bounds = await navigation.boundingBox();
    assert(bounds.y >= 0 && bounds.y < 220 && bounds.y + bounds.height < (mobile ? 844 : 1000), "Navigation remains visible while content scrolls");
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "Console has no horizontal page overflow");
    await page.screenshot({ path: join(output, `${mobile ? "mobile" : "desktop"}-navigation.png`) });
    await page.goBack();
    await page.getByRole("heading", { level: 1, name: "卡牌統計", exact: true }).waitFor();
    await select("players", "玩家查詢");
    await page.getByRole("button", { name: "查看資料", exact: true }).click();
    await page.getByRole("textbox", { name: "原因", exact: true }).fill("Synthetic navigation test");
    await page.getByRole("button", { name: "檢查操作內容", exact: true }).click();
    if (mobile) assert(await navigation.isDisabled());
    else assert.equal(await navigation.getByRole("link", { name: /卡牌統計/ }).getAttribute("aria-disabled"), "true");
    await page.goBack();
    await page.getByRole("button", { name: "確認／重試同一筆操作", exact: true }).waitFor();
    assert.equal(new URL(page.url()).hash, "#players", "Back cannot strand a pending mutation");
    await page.getByRole("button", { name: "取消", exact: true }).click();
    await page.getByRole("button", { name: "檢查操作內容", exact: true }).click();
    await page.getByRole("button", { name: "確認／重試同一筆操作", exact: true }).click();
    await page.getByText("Synthetic uncertain operation", { exact: true }).waitFor();
    const mutationId = calls.find(c => c.name === "tcg_admin_change").body.p_request;
    await page.goto(`http://127.0.0.1:${port}/admin#card-stats`);
    await page.reload(); // A fragment-only goto preserves the document; recovery requires a real reload.
    await page.getByRole("button", { name: "登出", exact: true }).waitFor();
    await page.getByText("找到一筆尚未確認的操作，請重試同一筆以確認結果。", { exact: true }).waitFor();
    assert.equal(new URL(page.url()).hash, "#players", "Restored operation opens its own player page");
    uncertainChange = false;
    await page.getByRole("button", { name: "確認／重試同一筆操作", exact: true }).click();
    await page.getByText("操作完成並已留下紀錄。", { exact: true }).waitFor();
    assert.deepEqual(calls.filter(c => c.name === "tcg_admin_change").map(c => c.body.p_request), [mutationId, mutationId], "Retry preserves mutation UUID");
    await select("guests", "遊客分析");
    await page.getByRole("heading", { name: "所有遊客裝置", exact: true }).waitFor();
    await select("player-rates", "玩家戰績");
    await page.getByText("正式伺服器 · 累計戰績", { exact: true }).waitFor();
    assert.equal(await page.getByRole("heading", { name: "所有遊客裝置", exact: true }).count(), 0);
    slowCards = true;
    await select("card-stats", "卡牌統計");
    await select("match-duration", "對局耗時");
    await page.getByText("fixture-formal-new", { exact: true }).waitFor();
    await page.waitForTimeout(750);
    await page.screenshot({ path: join(output, mobile ? "mobile-match-summary.png" : "desktop-match-summary.png") });
    assert.equal(await page.getByRole("region", { name: "卡牌統計", exact: true }).count(), 0, "Unmounted request cannot restore an old page");
    slowCards = false; denyCards = true;
    await select("card-stats", "卡牌統計", false);
    await page.getByRole("button", { name: "登入管理後台", exact: true }).waitFor();
    assert(!(await page.locator("body").innerText()).includes(user.email), "Revoked permission clears private player data from every page");
    denyCards = false;
    await login();
    await page.getByRole("region", { name: "逐卡統計表", exact: true }).waitFor();
    const playersBefore = calls.filter(c => c.name === "tcg_admin_players").length;
    await select("players", "玩家查詢");
    await page.getByRole("button", { name: "查看資料", exact: true }).waitFor();
    assert.equal(calls.filter(c => c.name === "tcg_admin_players").length, playersBefore + 1, "Re-login reloads player data instead of reusing prior session cache");
    assert.equal(await page.getByRole("textbox", { name: "原因", exact: true }).count(), 0, "Prior player detail is cleared");
    await page.getByRole("button", { name: "登出", exact: true }).click();
    await page.getByRole("button", { name: "登入管理後台", exact: true }).waitFor();
    console.log(`PASS ${mobile ? "mobile" : "desktop"} console: sticky navigation, deep links/back, page isolation, request scoping, pending mutation/retry restoration, stale requests, revoked session and re-login`);
    await context.close();
  }
  for (const width of [320, 390, 768, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    await context.route("**/*", route => new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort());
    const page = await context.newPage(); page.on("pageerror", error => errors.push(error.message));
    await context.route("**/api/traffic", route => route.fulfill({ status: 204 }));
    // Wait for hydration and fonts, independent of the looping hero movie.
    const ready = page.waitForRequest("**/api/traffic");
    await page.goto(origin + "/", { waitUntil: "load" });
    await ready;
    await page.evaluate(() => document.fonts.ready);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await page.screenshot({ path: join(output, `public-home-${width}.png`) });
    if (width <= 1000) {
      await page.getByRole("button", { name: "開啟導覽選單" }).click();
      await page.keyboard.press("Escape");
      assert.equal(await page.getByRole("button", { name: "開啟導覽選單" }).getAttribute("aria-expanded"), "false");
    }
    const download = page.locator(".header-download");
    for (let repeat = 0; repeat < 2; repeat++) {
      await page.evaluate(() => window.scrollTo(0, 0));
      await download.click();
      await page.waitForFunction(() => document.activeElement?.id === "download");
      const bounds = await page.locator("#download").boundingBox();
      const header = await page.locator(".site-header").boundingBox();
      assert(bounds.y >= header.height - 1 && bounds.y <= header.height + 32, "Download section aligns below sticky header without doubled spacing");
    }
    await page.screenshot({ path: join(output, `public-download-${width}.png`) });
    if (width <= 700) {
      for (const control of [page.locator(".menu-toggle"), download, page.getByRole("navigation", { name: "可下載的平台" }).locator("a").first()]) {
        const box = await control.boundingBox();
        assert(box.width >= 44 && box.height >= 44, "Primary mobile controls have comfortable touch areas");
      }
      await page.goto(origin + "/#cards", { waitUntil: "load" });
      await page.getByRole("button", { name: /陷阱/ }).click();
      await page.locator(".codex-description h3", { hasText: "陷阱" }).waitFor();
      assert.equal(await page.getByRole("button", { name: /陷阱/ }).getAttribute("aria-pressed"), "true");
      const rule = await page.locator(".codex-description > p:not(.overline)").boundingBox();
      assert(rule.y > 0 && rule.y + rule.height < 900, "Selected card rule stays visible alongside its controls on mobile");
      await page.waitForTimeout(250); // Capture the completed selection-color transition.
      await page.screenshot({ path: join(output, `public-cards-${width}.png`) });
    }
    await context.close();
    console.log(`PASS public ${width}: no overflow, menu escape, repeated downloads and keyboard focus`);
  }
  assert.deepEqual(errors, []); assert.deepEqual(outside, []);
  await testAdminLogin(browser, `http://127.0.0.1:${port}`, output, cardStats);
  console.log(`PASS no browser errors or external backend requests; screenshots: ${output}`);
  }
} finally {
  if (browser) await browser.close();
  if (server) { server.kill("SIGTERM"); await new Promise(resolve => server.once("exit", resolve)); }
  await rm(scratch, { recursive: true, force: true });
}
