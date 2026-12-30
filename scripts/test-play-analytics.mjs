import { strict as assert } from "node:assert";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { loadTsModule } from "./lib/load-ts-module.mjs";

const load = (file, imports) => loadTsModule(new URL(file, import.meta.url), imports, { allowNodeModules: true });
const helpers = await load("../src/app/admin/play-analytics-types.ts");
const growthData = await load("../src/app/admin/growth-data.ts", { "./admin-api": {} });
const boot = await load("../src/app/admin/boot-funnel.tsx", { "./growth-data": growthData, "./admin.module.css": {} });
const growthVisuals = await load("../src/app/admin/growth-visuals.tsx", { "./growth-data": growthData, "./admin.module.css": {} });
const regions = await load("../src/app/admin/player-regions.tsx", { "./admin.module.css": {} });
const charts = await load("../src/app/admin/play-analytics.tsx", {
  "./player-regions": regions,
  "./boot-funnel": boot, "./traffic-overview": {}, "./traffic-data": {},
  "./growth-data": growthData, "./growth-visuals": growthVisuals,
  "./play-analytics-types": helpers, "./admin-api": {}, "./match-duration": { default: () => null },
  "./card-stats": { default: () => null }, "./admin.module.css": {},
  "./dashboard-visuals": { DashboardOverview: () => null, WinLossBar: () => null },
});
const now = Date.parse("2026-10-13T08:00:00Z");
const sample = { minute: "2026-10-13T07:00:00Z", online_connections: 0, lobby_connections: 0, playing_connections: 0 };
const data = { generated_at: new Date(now).toISOString(), days: 28, servers: [], daily: [], online_samples: [], guest_modes: [] };
let checks = 0;
const check = (ok, label) => { assert.ok(ok, label); checks++; console.log("PASS", label); };
const regionReport = { schema_version: 1, total_installs: 10, regions: [] };
const regionPanel = (report) => renderToStaticMarkup(createElement(regions.PlayerRegionPanel, {
  data: regions.readPlayerRegions(report), note: "",
}));
for (const total_installs of [0, 10]) {
  const empty = regionPanel({ ...regionReport, total_installs });
  check(empty.includes("待回報") && !empty.includes("%") && !empty.includes("0 台"), "No invented region counts before reporting");
}
const jp = { region: "JP", installs: 4 };
const split = regionPanel({ ...regionReport, regions: [jp, { region: "TW", installs: 1 }] });
check(split.includes("已回報 5 台") && split.includes("未回報 5 台") && split.includes("日本") && split.includes("80%"),
  "Only the five region reporters contribute to percentages");
for (const patch of [{ schema_version: 2 }, { total_installs: -1 }, { regions: [jp, jp] }, { regions: null },
  { regions: [{ ...jp, installs: 11 }] }, { regions: [{ ...jp, installs: 0.5 }] }, { regions: [{ ...jp, installs: 0 }] },
  ...["ZZ", "ja-JP", "日本", "jp", "192.0.2.1", null].map(region => ({ regions: [{ ...jp, region }] }))]) {
  assert.throws(() => regions.readPlayerRegions({ ...regionReport, ...patch }));
}
const version = { version: "fixture", launched: 100, download_started: 44, cache_hits: 30, content_ready: 72,
  menu_reached: 70, tutorial_started: 52, tutorial_completed: 28, first_match: 22, finished: 15, second_match: 8, updated_at: null };
const funnel = renderToStaticMarkup(createElement(boot.BootFunnel, { rows: boot.readBoot([version]), note: "", growth: null, tutorial: null, tutorialNote: "" }));
check(funnel.includes("快取命中 30 台") && funnel.includes("開始下載 44 台"), "Cache hits and downloads are distinct");
check(funnel.includes("53.3%") && funnel.includes("46.7%"), "Repeat play retention and loss use finished matches");
check(funnel.includes("尚未提供啟動頁練習統計"), "Legacy responses do not invent practice activity");
const branches = { ...version, practice_offered: 90, download_ready: 33, drill_started: 82, drill_won: 41,
  early_started: 72, early_completed: 54 };
const early = renderToStaticMarkup(createElement(boot.BootFunnel, { rows: boot.readBoot([branches]), note: "", growth: null, tutorial: null, tutorialNote: "" }));
check(early.includes("逆轉練習") && early.includes("50.0%") && early.includes("75.0%") && early.includes("33 / 44"),
  "Early activities can exceed menu visits and share devices, with their own denominators");
for (const invalid of [{ drill_won: 83 }, { early_completed: 73 }, { practice_offered: 81 },
  { download_ready: 45 }, { drill_started: 1.5 }, { early_started: undefined }]) {
  assert.throws(() => boot.readBoot([{ ...branches, ...invalid }]), /Invalid boot/);
}
assert.throws(() => boot.readBoot([{ ...version, cache_hits: 90 }]), /Invalid boot/);
assert.throws(() => boot.readBoot([{ ...version, second_match: 16 }]), /Invalid boot/);
check(helpers.livePresence(data, now) === null, "Missing server is unknown, not zero");
data.servers = [{ fresh: true, received_at: new Date(now).toISOString(), presence: { online_players: 0, lobby_players: 0, playing_players: 0 } }];
check(helpers.livePresence(data, now).online === 0, "A fresh zero measurement is shown as zero");
check(helpers.livePresence(data, now + 45000) === null, "An open dashboard ages an expired heartbeat without a successful refresh");
data.online_samples = [sample, { ...sample, minute: "2026-10-13T07:03:00Z", online_connections: 2 }];
check(helpers.sampleSegments(data.online_samples).length === 2, "No interpolated line across missing heartbeats");
const empty = renderToStaticMarkup(createElement(charts.OnlineChart, { data: { ...data, online_samples: [] } }));
check(empty.includes("尚無伺服器心跳") && !empty.includes("<svg"), "Empty online chart has an honest empty state");
const online = renderToStaticMarkup(createElement(charts.OnlineChart, { data }));
check(online.includes('role="img"') && (online.match(/<circle/g) ?? []).length === 6, "Isolated measurements remain visible and chart has accessible label");
data.daily = [{ day: "2026-10-12", registered: 1, guest_installs: 2, guest_active: 3, matches: 4 },
  { day: "2026-10-13", registered: 0, guest_installs: 0, guest_active: 0, matches: 0 }];
const daily = renderToStaticMarkup(createElement(charts.DailyChart, { data }));
check(daily.includes("每日數據") && daily.includes("2026-10-12") && !daily.includes("NaN"), "Daily chart includes exact values in an accessible table");
const body = daily.match(/<tbody>([\s\S]*?)<\/tbody>/)[1];
check(body.indexOf("2026-10-13") < body.indexOf("2026-10-12") && daily.includes('aria-sort="descending"'), "Daily table defaults to newest first with sort semantics");
const original = JSON.stringify(data.daily);
check(helpers.dailyRows([...data.daily].reverse())[0].day === "2026-10-12" && helpers.dailyRows(data.daily, true)[0].day === "2026-10-13", "Chart and table sort independently even for unordered input");
check(JSON.stringify(data.daily) === original, "Sorting never mutates cached dashboard data");
for (const kind of ["bar", "line"]) {
  const plot = renderToStaticMarkup(createElement(charts.DailyPlot, { data: { ...data, daily: [...data.daily].reverse() }, kind }));
  check(plot.includes(kind === "bar" ? "<rect" : "<polyline") && !plot.includes("NaN") && plot.indexOf("2026-10-12") < plot.lastIndexOf("2026-10-13"), `${kind} plot runs oldest to newest with exact-value titles`);
}
check(renderToStaticMarkup(createElement(charts.DailyPlot, { data: { ...data, daily: [] }, kind: "bar" })).includes("尚無每日統計"), "No fake chart for missing daily data");
const oneDay = renderToStaticMarkup(createElement(charts.DailyPlot, { data: { ...data, daily: [data.daily[0]] }, kind: "line" }));
check(oneDay.includes("<circle") && !oneDay.includes("NaN"), "A single-day line still has visible data points");
check(!renderToStaticMarkup(createElement(charts.ModeChart, { data })).includes("<svg"), "Empty mode distribution is not shown as a zero-player pie");
data.guest_modes = [{ mode: "pve", started: 3 }, { mode: "pvp", started: 1 }, { mode: "lan", started: 0 }];
const pie = renderToStaticMarkup(createElement(charts.ModeChart, { data }));
check(pie.includes("75.0%") && pie.includes("25.0%") && pie.includes("共 4 次開始") && !pie.includes("NaN"), "Pie denominator is mode starts, with exact accessible counts and shares");
check((pie.match(/<circle/g) ?? []).length === 2 && !pie.includes("區網"), "Zero samples do not create slices or misleading mode shares");
const oneMode = renderToStaticMarkup(createElement(charts.ModeChart, { data: { ...data, guest_modes: [data.guest_modes[0]] } }));
check(oneMode.includes("100.0%") && !oneMode.includes("NaN"), "A single mode renders a full ring");
console.log(`Play charts: ${checks} checks PASS`);

for (const maximum of [0, 1, 3, 99, 1500]) {
  const axis = helpers.countAxis([maximum, null, NaN, undefined]);
  check(axis.max >= Math.max(1, maximum) && axis.ticks.length === new Set(axis.ticks).size && axis.ticks.every(Number.isInteger), `Readable integer axis at maximum ${maximum}`);
}
check(JSON.stringify(helpers.tickIndices(28)) === "[0,7,14,20,27]", "Timeline includes three middle date ticks");
check(JSON.stringify(helpers.tickIndices(1)) === "[0]", "Single sample has one non-overlapping tick");
const missingRows = [{ t: 0, n: 1 }, { t: 1, n: null }, { t: 2, n: 0 }, { t: 5, n: 3 }];
check(helpers.measuredSegments(missingRows, r => r.n, r => r.t, 2).length === 3, "Null and time gaps split lines; measured zero remains");
const nullData = { ...data, daily: [{ ...data.daily[0], registered: null, guest_active: 0, matches: null }] };
const nullable = renderToStaticMarkup(createElement(charts.DailyChart, { data: nullData }));
check(nullable.includes("無資料") && nullable.includes("0 台") && !nullable.includes("NaN"), "Missing daily measurements differ from zero in readout and table");
check(nullable.includes('tabindex="0"') && nullable.includes('aria-live="polite"') && nullable.includes('aria-pressed="true"'), "Charts expose keyboard focus, live exact values and series toggles");
console.log("Extended chart checks PASS");
