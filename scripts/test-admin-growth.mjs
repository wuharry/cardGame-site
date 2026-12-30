import { strict as assert } from "node:assert";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadTsModule } from "./lib/load-ts-module.mjs";

const load = (file, imports = {}) => loadTsModule(new URL(file, import.meta.url), imports);
const { AdminError } = await load("../src/app/admin/admin-api.ts", { "@/data/supabase": {} });
const data = await load("../src/app/admin/growth-data.ts", { "./admin-api": { AdminError } });
const visuals = await load("../src/app/admin/growth-visuals.tsx", { "./growth-data": data, "./admin.module.css": {} });
const render = (component, props) => renderToStaticMarkup(createElement(component, props));
let checks = 0;
const check = (condition, message) => { assert.ok(condition, message); checks++; };

const growth = {
  schema_version: 1, generated_at: "2026-11-12T06:00:00Z", days: 28, today: "2026-11-12",
  funnel: { installs: 42, onboarding_reported: 30, tutorial_started: 28, tutorial_completed: 17, first_match_started: 21,
    first_match_finished: 16, second_match_started: 9 },
  tutorial_steps: [
    { version: "2026.11.11-R25", step: 3, name: "SUMMON", steps: 16, installs: 4, completed: 0 },
    { version: "2026.11.11-R25", step: 14, name: "COMPLETE", steps: 16, installs: 12, completed: 12 },
    { version: "2026.11.03-R24", step: 1, name: "INSPECT", steps: 15, installs: 2, completed: 0 }],
  retention: [
    { day: "2026-11-01", installs: 10, d1: 4, d7: 2, within7: 6 },
    { day: "2026-11-10", installs: 5, d1: 1, d7: null, within7: null },
    { day: "2026-11-12", installs: 3, d1: null, d7: null, within7: null }],
  platforms: [{ platform: "Android", installs: 25 }], versions: [{ version: "2026.11.11-R25", installs: 24 }],
  turns: [{ mode: "casual", samples: 40, median: 24, p90: 34, max: 52 }],
  economy: [{ action: "buy_pack", receipts: 61, gold_in: 0, gold_out: 9150 }, { action: "mystery", receipts: 1, gold_in: 5, gold_out: 0 }],
};
const frozen = JSON.stringify(growth);
check(data.readGrowth(growth) === growth, "a complete growth payload is accepted as-is");
for (const broken of [{ ...growth, schema_version: 2 }, { ...growth, funnel: { ...growth.funnel, installs: -1 } },
  { ...growth, retention: [{ day: "x", installs: 1, d1: "1", d7: null, within7: null }] }, { ...growth, economy: null }])
  assert.throws(() => data.readGrowth(broken), /格式不符/);
checks++;

const guest = data.funnelRates(data.guestFunnel(growth.funnel));
check(guest.every(step => step.ofFirst === null || step.ofFirst <= 1), "steps that are not nested never exceed the starting count");
check(guest.find(step => step.label === "曾開局").ofFirst === 0.5, "a step is a share of the first step");
check(data.funnelRates([{ label: "a", value: 0 }, { label: "b", value: 0 }]).every(step => step.ofFirst === null), "an empty start has no rates");
check(data.accountFunnel({ registered: 5, collection_users: 4, admitted_users: 2, completed_users: 1 }).map(s => s.value).join() === "5,4,2,1",
  "account funnel keeps the dashboard counts in order");

const totals = Object.fromEntries(data.retentionTotals(growth.retention).map(t => [t.key, t]));
check(totals.d1.installs === 15 && totals.d1.returned === 5, "next-day retention only counts cohorts whose day has passed");
check(totals.within7.installs === 10 && totals.within7.rate === 0.6, "seven-day retention skips open windows instead of counting zero");
check(data.retentionRate(null, 4) === null && data.retentionRate(0, 0) === null && data.retentionRate(0, 3) === 0,
  "null windows and empty cohorts have no rate; a closed window can be a real zero");

const groups = data.stepsByVersion(growth.tutorial_steps);
check(groups.length === 2 && groups[0].version === "2026.11.11-R25" && groups[0].installs === 16
  && groups[0].steps.map(s => s.name).join() === "SUMMON,COMPLETE", "tutorial steps are grouped by client version and ordered");

for (const [input, expected] of [["Traveler-1A2B3C4D", "1a2b3c4d"], [" 1a2b3c4d ", "1a2b3c4d"],
  ["1a2b3c4d-0000-4000-8000-000000000001", "1a2b3c4d"], ["traveler-ABCDEF12", "abcdef12"],
  ["1a2b3c4", null], ["1a2b3c4%", null], ["Traveler-1A2B3C4D9", null], ["", null]])
  assert.equal(data.guestCode(input), expected, input);
checks++;
check(data.missingGrowthRPC(new AdminError("管理資料庫尚未安裝，請先完成後台遷移。", false, 404))
  && !data.missingGrowthRPC(new AdminError("管理資料庫尚未安裝", false, 500)) && !data.missingGrowthRPC(new Error("PGRST202")),
  "only a 404 from the database marks growth as not installed");

const funnel = render(visuals.FunnelChart, { steps: data.guestFunnel(growth.funnel), label: "遊客漏斗" });
check(funnel.includes("佔 50%") && !funnel.includes("124%") && !funnel.includes("NaN"), "funnel shows shares of the start only");
check(render(visuals.FunnelChart, { steps: [{ label: "註冊", value: 0 }], label: "空" }).includes("尚無資料"), "an empty funnel says so");
const retention = render(visuals.RetentionPanel, { rows: growth.retention });
check(retention.includes("60%") && retention.includes("6／10 台") && retention.includes('data-open="true"'), "retention tiles show the denominator and open windows");
check(render(visuals.RetentionPanel, { rows: [] }).includes("沒有新遊客"), "no cohorts renders an empty state");
const steps = render(visuals.TutorialSteps, { growth });
check(steps.includes("4／16 召喚") && steps.includes("2026.11.03-R24") && steps.includes("12 台完成"), "tutorial steps use readable names per version");
check(render(visuals.TutorialSteps, { growth: { ...growth, tutorial_steps: [] } }).includes("新版遊戲"), "no tutorial reports explains the client requirement");
const economy = render(visuals.EconomyPanel, { growth });
check(economy.includes("買卡包") && economy.includes("−9,150") && economy.includes("mystery") && economy.includes("+5"), "gold flow labels known actions and keeps unknown ones");
check(render(visuals.TurnsPanel, { growth }).includes("休閒") && render(visuals.TurnsPanel, { growth: { ...growth, turns: [] } }).includes("沒有記錄回合數"),
  "turn counts render, and an empty period says so");
const modes = { pve: { started: 4, wins: 2, losses: 1, draws: 0, abandoned: 1 }, lan: { started: 0, wins: 0, losses: 0, draws: 0, abandoned: 0 } };
const device = render(visuals.DeviceModes, { modes });
check(device.includes("單人 AI") && !device.includes("區網") && device.includes("width:50%"), "device bars show only played modes, scaled by starts");
check(render(visuals.DeviceModes, { modes: { pve: { ...modes.lan } } }).includes("尚未開局"), "a device without matches says so");
const badge = render(visuals.TutorialBadge, { onboarding: { version: "x", tutorial_started: 1, tutorial_completed: 0, tutorial_step: 7,
  tutorial_step_name: "BLOCK", tutorial_steps: 16, updated_at: "2026-11-12T00:00:00Z" } });
check(badge.includes("最遠到 前排阻擋") && badge.includes("width:50%"), "tutorial badge identifies furthest progress, not dropout");
check(render(visuals.TutorialBadge, { onboarding: null }).includes("無教學紀錄"), "devices without reports show no progress");
check(JSON.stringify(growth) === frozen, "rendering never mutates RPC data");
check(render(visuals.GuestProgress, { funnel: { ...growth.funnel, onboarding_reported: 0, tutorial_started: 0, tutorial_completed: 0 } }).includes("不能判定"), "missing tutorial telemetry is unknown, never zero progress");
check(data.guestFunnel(growth.funnel).some(row => row.label === "曾完賽") && !data.guestFunnel(growth.funnel).some(row => row.label.includes("第一場")), "independent match milestones do not claim first-attempt completion");
assert.throws(() => data.readGrowth({ ...growth, platforms: [{ platform: "Android", installs: -1 }] })); checks++;
assert.throws(() => data.readGrowth({ ...growth, tutorial_steps: [{ version: "x", name: "SUMMON", step: 3, steps: 0, installs: 1, completed: 0 }] })); checks++;
const internal = { installs: [{ install_id: "decade00-0000-4000-8000-00000000d003", code: "DECADE00", note: "", marked_at: "2026-12-14T03:00:00Z" }] };
check(data.readInternalInstalls(internal).installs[0].code === "DECADE00" && data.readInternalInstalls({ installs: [] }).installs.length === 0,
  "internal install list accepts marked devices and an empty list");
assert.throws(() => data.readInternalInstalls({ installs: [{ ...internal.installs[0], install_id: "DECADE00" }] })); checks++;
assert.throws(() => data.readInternalInstalls({})); checks++;
check(data.missingInternalRPC(new AdminError("Could not find the function public.tcg_admin_internal_installs (PGRST202)", false, 404))
  && !data.missingInternalRPC(new AdminError("tcg_admin_mark_internal_install", false, 500)) && !data.missingInternalRPC(new Error("PGRST202")),
  "only a 404 for the internal-install RPCs reads as a missing migration");

// Each build answers for itself; the all-time furthest step may only describe devices.
const boot = await loadTsModule(new URL("../src/app/admin/boot-funnel.tsx", import.meta.url),
  { "./growth-data": data, "./admin.module.css": {} }, { allowNodeModules: true });
const row = version => ({ version, launched: 9, content_ready: 9, menu_reached: 9, tutorial_started: 8, tutorial_completed: 1, first_match: 1,
  finished: 1, second_match: 0, download_started: 0, cache_hits: 9, updated_at: null });
const versions = data.readTutorialVersions([
  { version: "B", step: 3, name: "SUMMON", steps: 19, installs: 3, completed: 0 },
  { version: "B", step: 18, name: "COMPLETE", steps: 19, installs: 1, completed: 1 },
  { version: "A", step: 9, name: "DAMAGE", steps: 16, installs: 2, completed: 1 }]);
const lifetimeOnly = { ...growth, tutorial_steps: [{ version: "B", step: 9, name: "DAMAGE", steps: 16, installs: 7, completed: 6 }] };
const stops = render(boot.BootFunnel, { rows: [row("B")], note: "", growth: lifetimeOnly, tutorial: versions, tutorialNote: "" });
check(stops.includes("教學停在哪一步 · 完成 1／4 台") && stops.includes("4 · 召喚") && stops.includes("75.0%") && !stops.includes("傷害"),
  "a build's stops come only from that build");
const recovered = { version: "R46", step: 16, name: "HERO", steps: 19, installs: 1, completed: 1 };
const mulligan = { version: "R46", step: 0, name: "MULLIGAN", steps: 19, installs: 1, completed: 0 };
const r46 = render(boot.BootFunnel, { rows: [row("R46")], note: "", growth, tutorial: [recovered, mulligan], tutorialNote: "" });
check(r46.includes("完成 1／2 台") && r46.includes("17 · 攻擊英雄</th><td>1</td><td>0</td>")
  && r46.includes("1 · 換牌</th><td>2</td><td>1</td>"), "a confirmed completion never counts as stuck at the last reported step");
const noStep = { version: "R46", step: null, name: null, steps: null, installs: 1, completed: 1 };
const withoutSteps = render(boot.BootFunnel, { rows: [row("R46")], note: "", growth,
  tutorial: data.readTutorialVersions([noStep]), tutorialNote: "" });
check(withoutSteps.includes("完成 1／1 台") && withoutSteps.includes("1 台未回報步驟，其中 1 台已完成")
  && !withoutSteps.includes("停在此步"), "boot-only completion counts without a made-up step");
const justStarted = render(boot.BootFunnel, { rows: [row("R46")], note: "", growth,
  tutorial: data.readTutorialVersions([{ ...noStep, completed: 0 }]), tutorialNote: "" });
check(justStarted.includes("完成 0／1 台") && justStarted.includes("1 台未回報步驟，其中 0 台已完成"), "start-only milestones stay in the denominator");
assert.throws(() => data.readTutorialVersions([{ ...noStep, completed: 2 }]), /格式不符/);
const recoveredBadge = render(visuals.TutorialBadge, { onboarding: { version: null, tutorial_step: null, tutorial_steps: null,
  tutorial_step_name: null, tutorial_started: 1, tutorial_completed: 1, completion_recovered: true, updated_at: null } });
check(recoveredBadge.includes("教學完成") && recoveredBadge.includes("至少") && !/NaN|null|第 1／/.test(recoveredBadge),
  "milestones only provide a lower bound, with no invented step");
const lifetimeView = render(boot.BootFunnel, { rows: [row("B")], note: "", growth: lifetimeOnly, tutorial: null, tutorialNote: "分版本教學統計尚未啟用" });
check(lifetimeView.includes("歷來最遠步驟 · 7 台") && lifetimeView.includes("尚未啟用") && lifetimeView.includes("不能用來比較版本流失")
  && !lifetimeView.includes("停留比例"), "without per-build data the all-time view never claims a drop-off");
check(render(boot.BootFunnel, { rows: [row("C")], note: "", growth, tutorial: versions, tutorialNote: "" }).includes("尚未回報分版本教學進度"),
  "a build without reports says so");
for (const broken of [null, {}, [{ version: "B", step: 19, name: "X", steps: 19, installs: 1, completed: 0 }], [{ version: "B", step: 1, name: "X", steps: 19, installs: 1, completed: 2 }]])
  assert.throws(() => data.readTutorialVersions(broken), /格式不符/);
checks++;
check(data.missingTutorialRPC(new AdminError("PGRST202", false, 404)) && !data.missingTutorialRPC(new AdminError("PGRST202", false, 500)), "only a 404 marks per-build progress as not installed");
const startedBadge = render(visuals.TutorialBadge, { onboarding: { version: null, tutorial_step: null, tutorial_steps: null,
  tutorial_step_name: null, tutorial_started: 1, tutorial_completed: 0, updated_at: null } });
check(startedBadge.includes("已開始") && !startedBadge.includes("100%"), "a missing step report alone never means completion");
// Support reads receipts: where the cards came from, which pool, and how many.
assert.deepEqual(data.receiptLabel({ source: "starter", pack_id: "theme_alchemy", draw_count: 10 }), { source: "新手贈包", pool: "鍊金鍋爐主題包", amount: "2 包（10 張）" });
assert.deepEqual(data.receiptLabel({ source: "starter", pack_id: "starter", draw_count: 7 }), { source: "新手贈包", pool: "新手全卡池", amount: "7 張" });
assert.deepEqual(data.receiptLabel({ source: "pack", pack_id: "future_pool", draw_count: 5 }), { source: "卡包券", pool: "future_pool", amount: "1 包（5 張）" });
check(data.drawAmount(0) === "0 張" && data.drawAmount(3) === "3 張" && data.drawAmount(150) === "30 包（150 張）", "odd early gifts are cards, never a fraction of a pack");
console.log(`PASS admin growth: ${checks} checks for payload validation, funnels, retention windows, tutorial steps, guest codes and visuals`);
