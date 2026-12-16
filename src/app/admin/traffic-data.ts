import { platforms, sourceLabels, type SiteEvent, type Source } from "@/data/site-traffic";
import type { PlayDashboard } from "./play-analytics-types";

type Bucket = { day: string; source: Source; event: SiteEvent; hits: number };
export type Traffic = {
  schema_version: 1; today: string; generated_at: string; first_day: string | null;
  site_at: string | null; guest_at: string | null; session_at: string | null;
  events: Bucket[];
};

export const periods = { today: "今天", yesterday: "昨天", week: "近 7 天" } as const;
export type Period = keyof typeof periods;

const maxBuckets = 7 * Object.keys(sourceLabels).length * (Object.keys(platforms).length + 3);
const validDate = (value: string) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().startsWith(value);
const validTime = (value: string | null) => typeof value === "string" && Number.isFinite(Date.parse(value));
const daysAgo = (day: string, n: number) => new Date(Date.parse(day) - n * 86400000).toISOString().slice(0, 10);

export function readTraffic(input: unknown): Traffic {
  const data = input as Traffic;
  if (data?.schema_version !== 1 || !validDate(data.today) || !validTime(data.generated_at)
      || ![data.site_at, data.guest_at, data.session_at].every(time => time === null || validTime(time))
      || (data.first_day !== null && (!validDate(data.first_day) || data.first_day > data.today))
      || (data.first_day === null) !== (data.site_at === null)
      || !Array.isArray(data.events) || data.events.length > maxBuckets) throw new Error("Invalid traffic response");
  const keys = new Set<string>();
  for (const row of data.events) {
    if (!data.first_day || !validDate(row?.day) || row.day < data.first_day || row.day < daysAgo(data.today, 6)
        || row.day > data.today || typeof row.source !== "string" || !Object.hasOwn(sourceLabels, row.source)
        || typeof row.event !== "string" || (!Object.hasOwn(platforms, row.event) && !["visit", "view", "mirror"].includes(row.event))
        || !Number.isSafeInteger(row.hits) || row.hits <= 0) throw new Error("Invalid site event");
    const key = [row.day, row.source, row.event].join("/");
    if (keys.has(key)) throw new Error("Duplicate site event");
    keys.add(key);
  }
  return data;
}

// A visit already includes the landing page. Further page views and mirror links are separate events.
export function trafficSummary(traffic: Traffic, daily: PlayDashboard["daily"], period: Period) {
  const end = daysAgo(traffic.today, period === "yesterday" ? 1 : 0);
  const days = Array.from({ length: period === "week" ? 7 : 1 }, (_, i) => daysAgo(end, i));
  const rows = traffic.events.filter(row => days.includes(row.day));
  const count = (events: Bucket[], key: SiteEvent) => events.reduce((n, row) => n + (row.event === key ? row.hits : 0), 0);
  const downloads = (events: Bucket[]) => events.reduce((n, row) => n + (Object.hasOwn(platforms, row.event) ? row.hits : 0), 0);
  const totals = (events: Bucket[]) => {
    const visits = count(events, "visit");
    return { visits, clicks: downloads(events), views: visits + count(events, "view") };
  };
  const sources = Object.entries(sourceLabels).map(([id, label]) => {
    const from = rows.filter(row => row.source === id);
    return { label, ...totals(from) };
  }).filter(row => row.views || row.clicks).sort((a, b) => b.visits - a.visits || b.clicks - a.clicks);
  const measured = (day: string) => traffic.first_day !== null && traffic.first_day <= day;
  const missing = { clicks: null, views: null, visits: null };
  const guests = days.map(day => daily.find(item => item.day === day)?.guest_installs);
  return {
    ...(measured(end) ? totals(rows) : missing),
    days: days.map((day, i) => ({ day, guests: guests[i] ?? null,
      ...(measured(day) ? totals(rows.filter(row => row.day === day)) : missing) })),
    guests: guests.every((v): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0)
      ? guests.reduce((sum, v) => sum + v, 0) : null,
    mirror: count(rows, "mirror"), sources,
    platforms: Object.entries(platforms).map(([id, label]) => ({ label, value: count(rows, id as keyof typeof platforms) })),
    partial: traffic.first_day !== null && traffic.first_day <= end && traffic.first_day >= days.at(-1)!,
  };
}
