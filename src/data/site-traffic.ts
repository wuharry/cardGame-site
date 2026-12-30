export const sourceLabels = {
  baha: "巴哈姆特", discord: "Discord", line: "LINE", facebook: "Facebook", google: "Google",
  youtube: "YouTube", itch: "itch.io", jp_group: "日本社團", game_dev: "Game Dev", indie_games: "Indie Games",
  direct: "直接或未知", other: "其他來源",
} as const;
export const platforms = { windows: "Windows", macos: "macOS", linux: "Linux", android: "Android" } as const;
export type Source = keyof typeof sourceLabels;
export type SiteEvent = "visit" | "view" | "mirror" | keyof typeof platforms;

const domains: [string, Source][] = [
  ["gamer.com.tw", "baha"], ["discord.com", "discord"], ["discord.gg", "discord"],
  ["line.me", "line"], ["lin.ee", "line"],
  ["facebook.com", "facebook"], ["fb.com", "facebook"], ["google.com", "google"],
  ["google.com.tw", "google"], ["youtube.com", "youtube"], ["youtu.be", "youtube"], ["itch.io", "itch"],
];

// Only fixed categories leave the browser. Never pass through raw tracking parameters or hostnames.
export function sourceFor(url: URL, referrer: string): Source {
  const tag = url.searchParams.get("utm_source")?.trim().toLowerCase();
  if (tag) {
    if (tag === "bahamut" || tag === "gamer") return "baha";
    if (tag === "dc") return "discord";
    if (tag === "fb") return "facebook";
    return Object.hasOwn(sourceLabels, tag) ? tag as Source : "other";
  }
  if (!referrer) return "direct";
  try {
    const from = new URL(referrer);
    if (from.origin === url.origin) return "direct";
    return domains.find(([domain]) => from.hostname === domain || from.hostname.endsWith("." + domain))?.[1] ?? "other";
  } catch { return "direct"; }
}
