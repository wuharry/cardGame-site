// Growth views from tcg_admin_growth / tcg_admin_guest_search (game repo:
// deploy/account/20261112_growth_analytics.sql). Rates always keep their denominator; a window
// that has not finished yet is null and is never drawn as zero.
import { AdminError } from "./admin-api";
import type { GuestStats } from "./play-analytics-types";

export type GrowthFunnel = { installs: number; onboarding_reported: number; tutorial_started: number;
  tutorial_completed: number; first_match_started: number; first_match_finished: number; second_match_started: number };
export type TutorialStep = { version: string; step: number; name: string; steps: number; installs: number; completed: number };
// A start or completion milestone can arrive even when the client closed before sending any steps.
export type TutorialReport = TutorialStep | { version: string; step: null; name: null; steps: null; installs: number; completed: number };
export type RetentionRow = { day: string; installs: number; d1: number | null; d7: number | null; within7: number | null };
export type Growth = { schema_version: 1; generated_at: string; days: number; today: string; funnel: GrowthFunnel;
  tutorial_steps: TutorialStep[]; retention: RetentionRow[]; platforms: { platform: string; installs: number }[];
  versions: { version: string; installs: number }[];
  turns: { mode: string; samples: number; median: number | null; p90: number | null; max: number | null }[];
  economy: { action: string; receipts: number; gold_in: number; gold_out: number }[] };
export type Onboarding = { tutorial_started: number; tutorial_completed: number; completion_recovered?: boolean } & (
  | { version: string; tutorial_step: number; tutorial_step_name: string; tutorial_steps: number; updated_at: string }
  | { version: null; tutorial_step: null; tutorial_step_name: null; tutorial_steps: null; updated_at: null }
);
export type GuestSearch = { code: string; players: { install_id: string; first_seen: string; last_seen: string; online: boolean;
  stats: GuestStats; onboarding: Onboarding | null }[] };
export type FunnelStep = { label: string; value: number };

const count = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
const nullableCount = (value: unknown) => value === null || (typeof value === "number" && Number.isFinite(value) && value >= 0);

export const missingGrowthRPC = (error: unknown) => error instanceof AdminError && error.status === 404 &&
  /尚未安裝|PGRST202|tcg_admin_growth|tcg_admin_guest_search/.test(error.message);

// Our own test machines (game repo: deploy/account/20261214_internal_installs.sql). Marking one
// erases the statistics it uploaded and rejects its later reports.
export type InternalInstalls = { installs: { install_id: string; code: string; note: string; marked_at: string }[] };
export const missingInternalRPC = (error: unknown) => error instanceof AdminError && error.status === 404 &&
  /尚未安裝|PGRST202|internal_install/.test(error.message);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function readInternalInstalls(value: unknown): InternalInstalls {
  const installs = (value as InternalInstalls)?.installs;
  if (!Array.isArray(installs) || !installs.every(row => row && UUID.test(row.install_id)
    && typeof row.code === "string" && typeof row.note === "string" && typeof row.marked_at === "string")) {
    throw new Error("內部裝置名單格式不正確。");
  }
  return { installs };
}

const validStep = (row: TutorialStep) => typeof row?.name === "string" && typeof row.version === "string"
  && [row.step, row.steps, row.installs, row.completed].every(count)
  && row.steps > 0 && row.step < row.steps && row.completed <= row.installs;

// Furthest step per installation and build (game repo: deploy/account/20261215_tutorial_versions.sql).
// growth.tutorial_steps is each device's all-time furthest step instead; it cannot tell where one
// build loses players. One device counts once in every build, so builds are never added together.
export function readTutorialVersions(value: unknown): TutorialReport[] {
  if (!Array.isArray(value) || !value.every(row => validStep(row) || (
    row?.step === null && row.name === null && row.steps === null && typeof row.version === "string"
    && count(row.installs) && row.installs > 0 && count(row.completed) && row.completed <= row.installs
  ))) throw new Error("分版本教學資料格式不符，請確認資料庫版本。");
  return value;
}
export const missingTutorialRPC = (error: unknown) => error instanceof AdminError && error.status === 404 &&
  /尚未安裝|PGRST202|tcg_admin_tutorial_versions/.test(error.message);

// Reject malformed payloads instead of drawing misleading zeros.
export function readGrowth(value: unknown): Growth {
  const data = value as Growth;
  const funnel = data?.funnel;
  if (!data || typeof data !== "object" || data.schema_version !== 1 || typeof data.generated_at !== "string"
    || typeof data.today !== "string" || !funnel || ![funnel.installs, funnel.onboarding_reported, funnel.tutorial_started,
      funnel.tutorial_completed, funnel.first_match_started, funnel.first_match_finished, funnel.second_match_started].every(count)
    || ![data.tutorial_steps, data.retention, data.platforms, data.versions, data.turns, data.economy].every(Array.isArray)
    || !count(data.days) || data.days < 1
    || !data.platforms.every(row => typeof row?.platform === "string" && count(row.installs))
    || !data.versions.every(row => typeof row?.version === "string" && count(row.installs))
    || !data.turns.every(row => typeof row?.mode === "string" && count(row.samples)
      && [row.median, row.p90, row.max].every(nullableCount))
    || !data.retention.every(row => typeof row?.day === "string" && count(row.installs)
      && [row.d1, row.d7, row.within7].every(nullableCount))
    || !data.tutorial_steps.every(validStep)
    || !data.economy.every(row => typeof row?.action === "string" && [row.receipts, row.gold_in, row.gold_out].every(count)))
    throw new Error("成長統計資料格式不符，請確認資料庫版本。");
  return data;
}

// Steps are not strictly nested (a guest may skip the tutorial and still play), so every step is
// shown as a share of the first step rather than of the step before it.
export function funnelRates(steps: FunnelStep[]) {
  const first = steps[0]?.value ?? 0;
  return steps.map(step => ({ ...step, ofFirst: first > 0 ? step.value / first : null }));
}

export const accountFunnel = (counts: { registered: number; collection_users: number; admitted_users: number; completed_users: number }):
  FunnelStep[] => [
  { label: "註冊", value: counts.registered }, { label: "建立收藏", value: counts.collection_users },
  { label: "進正式對戰", value: counts.admitted_users }, { label: "完成正式對戰", value: counts.completed_users }];

export const guestFunnel = (funnel: GrowthFunnel): FunnelStep[] => [
  { label: "遊客裝置", value: funnel.installs }, { label: "曾開局", value: funnel.first_match_started },
  { label: "曾完賽", value: funnel.first_match_finished }, { label: "開局至少兩次", value: funnel.second_match_started }];

// A retention rate exists only when the window has closed and the cohort is not empty.
export const retentionRate = (returned: number | null, installs: number) =>
  returned === null || installs <= 0 ? null : returned / installs;

export function retentionTotals(rows: RetentionRow[]) {
  const closed = (key: "d1" | "d7" | "within7") => rows.filter(row => row[key] !== null);
  const sum = (items: RetentionRow[], key: "installs" | "d1" | "d7" | "within7") => items.reduce((total, row) => total + (row[key] ?? 0), 0);
  return (["d1", "d7", "within7"] as const).map(key => {
    const rowsWithWindow = closed(key);
    const installs = sum(rowsWithWindow, "installs");
    return { key, installs, returned: sum(rowsWithWindow, key), rate: retentionRate(sum(rowsWithWindow, key), installs) };
  });
}

// Tutorial steps are grouped per client version: the enum may change between builds.
export function stepsByVersion(rows: TutorialStep[]) {
  const groups = new Map<string, TutorialStep[]>();
  for (const row of rows) groups.set(row.version, [...(groups.get(row.version) ?? []), row]);
  return [...groups.entries()].sort(([a], [b]) => b.localeCompare(a))
    .map(([version, steps]) => ({ version, steps: [...steps].sort((a, b) => a.step - b.step),
      installs: steps.reduce((total, row) => total + row.installs, 0) }));
}

// Accepts "Traveler-1A2B3C4D", "1a2b3c4d" or the full installation ID; returns the 8 hex digits or null.
export function guestCode(input: string) {
  const match = input.trim().match(/^(?:traveler-)?([0-9a-f]{8})(?:-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})?$/i);
  return match ? match[1].toLowerCase() : null;
}

export const stepLabels: Record<string, string> = {
  MULLIGAN: "換牌", INSPECT: "看卡", MANA: "魔力", SUMMON: "召喚", SICKNESS: "召喚暈眩", END_TURN: "結束回合",
  ENEMY_SUMMON: "對手召喚", BLOCK: "前排阻擋", ATTACK: "攻擊", DAMAGE: "傷害", SECOND_SUMMON: "第二次召喚",
  SOLDIER_SKILL: "防禦姿態", ENEMY_THREAT: "迫近的威脅", RECYCLE: "回收換魔力", CHARGE: "狼人衝鋒",
  SECOND_END: "第二次結束", ENEMY_PASS: "對手回合", HERO: "攻擊英雄", COMPLETE: "完成", MORE: "延伸說明",
};

// Pool names as the game shows them (game repo: data/packs/*.tres title_zh); unknown pools keep their ID.
const poolLabels: Record<string, string> = {
  starter: "新手全卡池", traveler: "旅者基礎包", dicecraft: "混沌骰術包", necromancy: "亡者歸陣包",
  theme_alchemy: "鍊金鍋爐主題包", theme_dicecraft: "混沌骰術主題包", theme_necromancy: "亡者歸陣主題包",
  theme_tribal_dragon: "燼峰古火主題包", theme_tribal_dwarf: "銅脊鍛裝主題包", theme_tribal_fairy: "翠幕妖精主題包",
  theme_tribal_orc: "赤旌同袍主題包", theme_tribal_storm: "風暴城雷網主題包", theme_tribal_tide: "月汐換排主題包",
};
const CARDS_PER_PACK = 5;
// Early gifts were drawn card by card, so a count that is not whole packs is only ever shown as cards.
export const drawAmount = (cards: number) => cards >= CARDS_PER_PACK && cards % CARDS_PER_PACK === 0
  ? `${cards / CARDS_PER_PACK} 包（${cards} 張）` : `${cards} 張`;
export const receiptLabel = (receipt: { source: string; pack_id: string; draw_count: number }) =>
  ({ source: receipt.source === "starter" ? "新手贈包" : "卡包券", pool: poolLabels[receipt.pack_id] ?? receipt.pack_id,
    amount: drawAmount(receipt.draw_count) });

// Actions accepted by tcg_progression_action and the cosmetic shop; unknown actions show their raw name.
export const economyLabels: Record<string, string> = {
  buy_pack: "買卡包", starter_deck: "新手牌組", weekly: "每週獎勵", choose_core: "選核心卡", equip_title: "換稱號",
  claim_season: "賽季獎勵", buy_emote: "買台詞", equip_emote: "換台詞", unequip_emote: "卸下台詞",
};

export const platformLabels: Record<string, string> = {
  Windows: "Windows", macOS: "macOS", Linux: "Linux", Android: "Android", Web: "網頁", unknown: "未知",
};
