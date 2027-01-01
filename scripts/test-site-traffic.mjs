import { strict as assert } from "node:assert";
import { loadTsModule } from "./lib/load-ts-module.mjs";

const shared = await loadTsModule(new URL("../src/data/site-traffic.ts", import.meta.url));
const { readTraffic, trafficSummary } = await loadTsModule(new URL("../src/app/admin/traffic-data.ts", import.meta.url),
  { "@/data/site-traffic": shared });
const classify = (tag, from) => shared.sourceFor(new URL("https://example.org/" + tag), from);
assert.equal(classify("?utm_source=Bahamut", "https://discord.com/"), "baha");
assert.equal(classify("?utm_source=fb", ""), "facebook");
assert.equal(classify("?utm_source=jp_group", "https://www.facebook.com/groups/"), "jp_group");
assert.equal(classify("?utm_source=jp_group", ""), "jp_group");
assert.equal(classify("", "https://www.facebook.com/groups/"), "facebook");
assert.equal(classify("?utm_source=jp_group_other", ""), "other");
for (const tag of ["game_dev", "indie_games"]) {
  assert.equal(classify("?utm_source=" + tag, "https://l.threads.com/"), tag);
  assert.equal(classify("?utm_source=" + tag, ""), tag);
}
assert.equal(classify("?utm_source=game_dev_test", "https://l.threads.com/"), "other");
assert.equal(classify("?utm_source=dc", ""), "discord");
assert.equal(classify("?utm_source=LINE", ""), "line");
assert.equal(classify("", "https://liff.line.me/test"), "line");
assert.equal(classify("", "https://notline.me"), "other");
assert.equal(classify("?utm_source=toString", ""), "other");
assert.equal(classify("?utm_source=name%40example.org", ""), "other");
assert.equal(classify("", "https://forum.gamer.com.tw/post?token=private"), "baha");
assert.equal(classify("", "https://notgamer.com.tw"), "other");
assert.equal(classify("", "https://discord.com.evil.invalid"), "other");
assert.equal(classify("", "https://example.org/guide"), "direct");
assert.equal(classify("", ""), "direct");
const now = "2027-01-01T00:05:00+08:00";
const traffic = readTraffic({
  schema_version: 1, today: "2027-01-01", first_day: "2026-12-31", generated_at: now,
  site_at: now, guest_at: null, session_at: null, events: [
    { day: "2026-12-31", source: "baha", event: "visit", hits: 3 },
    { day: "2026-12-31", source: "baha", event: "mirror", hits: 2 },
    { day: "2027-01-01", source: "discord", event: "visit", hits: 10 },
    { day: "2027-01-01", source: "discord", event: "view", hits: 8 },
    { day: "2027-01-01", source: "discord", event: "android", hits: 4 },
  ],
});
const daily = [{ day: traffic.today, guest_installs: 0 }, { day: "2026-12-31", guest_installs: 2 }];
const today = trafficSummary(traffic, daily, "today");
assert.deepEqual(today.sources, [{ label: "Discord", visits: 10, clicks: 4, views: 18 }]);
assert.equal(today.guests, 0);
const group = trafficSummary(readTraffic({ ...traffic, events: [
  ...traffic.events,
  ...["visit", "view", "android", "windows", "mirror"].map(event =>
    ({ day: traffic.today, source: "jp_group", event, hits: 1 })),
  { day: "2026-12-31", source: "jp_group", event: "visit", hits: 4 },
] }), daily, "today");
assert.deepEqual(group.sources.find(row => row.label === "日本社團"),
  { label: "日本社團", visits: 1, views: 2, clicks: 2 });
const communities = trafficSummary(readTraffic({ ...traffic, events: [
  { day: traffic.today, source: "game_dev", event: "visit", hits: 5 },
  { day: traffic.today, source: "game_dev", event: "view", hits: 1 },
  { day: traffic.today, source: "game_dev", event: "windows", hits: 2 },
  { day: traffic.today, source: "indie_games", event: "visit", hits: 4 },
  { day: traffic.today, source: "indie_games", event: "android", hits: 1 },
  { day: traffic.today, source: "jp_group", event: "visit", hits: 3 },
] }), daily, "today");
assert.deepEqual(communities.sources, [
  { label: "Game Dev", visits: 5, views: 6, clicks: 2 },
  { label: "Indie Games", visits: 4, views: 4, clicks: 1 },
  { label: "日本社團", visits: 3, views: 3, clicks: 0 },
]);
assert.equal(today.platforms.find(p => p.label === "Android").value, 4);
const week = trafficSummary(traffic, daily, "week");
assert.equal(week.guests, null);
assert.deepEqual(week.days.map(d => d.clicks), [4, 0, null, null, null, null, null]);
assert.deepEqual(week.days.map(d => d.guests), [0, 2, null, null, null, null, null]);
assert.equal(week.partial, true);
assert.equal(week.visits, 13);
assert.equal(week.clicks, 4);
assert.equal(week.mirror, 2);
assert.equal(trafficSummary(traffic, daily, "yesterday").clicks, 0);
assert.equal(trafficSummary({ ...traffic, first_day: traffic.today }, daily, "yesterday").clicks, null);
const empty = readTraffic({ ...traffic, first_day: null, site_at: null, events: [] });
assert.equal(trafficSummary(empty, daily, "today").views, null);
for (const patch of [{ hits: -1 }, { hits: 0.5 }, { day: "2026-12-25" }, { day: "2027-01-02" },
  { source: "constructor" }, { event: "unknown" }, { source: null }]) {
  assert.throws(() => readTraffic({ ...traffic, events: [{ ...traffic.events[0], ...patch }] }));
}
assert.throws(() => readTraffic({ ...traffic, events: [...traffic.events, traffic.events[0]] }));
assert.throws(() => readTraffic({ ...traffic, guest_at: "unknown" }));
console.log("PASS traffic sources, date boundaries, measured zero vs missing, mirrors, invalid responses");

const tw = { country: "TW", visitors: 2, clicks: 1, launches: 1, ready: 0, tutorials: 1, matches: 2 };
const countries = { since: traffic.today, today: [tw], yesterday: [], week: [tw] };
assert.deepEqual(readTraffic({ ...traffic, countries }).countries.today, [tw]);
for (const today of [[tw, tw], [{ ...tw, country: "tw" }], [{ ...tw, matches: -1 }], [{ ...tw, clicks: 0.2 }]]) {
  assert.throws(() => readTraffic({ ...traffic, countries: { ...countries, today } }));
}
assert.throws(() => readTraffic({ ...traffic, countries: { ...countries, since: null } }));
console.log("PASS distinct country totals, legacy dashboard, missing and invalid country data");
