/** 遊戲規則與介紹；各平台實際下載成品及驗證範圍另見 releases.ts。 */
export const GAME_FACTS = {
  nameZh: "紙鴉牌",
  nameEn: "Deckmarch",
  version: "2026.12.30-R46",
  engine: "Godot 4.7.2",
  lanes: 4,
  heroHp: 20,
  handLimit: 8,
  manaCap: 10,
  cards: 244,
  tokens: 23,
  aiPresets: 19,
  protocol: 43,
} as const;

export interface LaneUnit {
  name: string;
  atk: number;
  hp: number;
  art: string;
  taunt?: boolean;
  flying?: boolean;
}

export interface LanePosition {
  side: "player" | "enemy";
  row: "front" | "back";
  /** 0–3 對應路線 1–4。 */
  lane: number;
}

export interface LaneStep {
  id: string;
  index: string;
  tag: string;
  heading: string;
  summary: string;
  playerFront: (LaneUnit | null)[];
  playerBack: (LaneUnit | null)[];
  enemyFront: (LaneUnit | null)[];
  enemyBack: (LaneUnit | null)[];
  attacker: LanePosition | null;
  target: LanePosition | "hero" | null;
  guardian: LanePosition | null;
  blocked: boolean;
  hitHero: boolean;
  notice: string;
  enemyHp: number;
}

// 基礎數值取自 data/cards/*.tres；每一步是獨立情境，不接續計算傷害。
const KNIGHT: LaneUnit = { name: "騎士", atk: 3, hp: 5, art: "/media/cards/knight.webp" };
const TREANT: LaneUnit = { name: "樹靈守衛", atk: 3, hp: 7, art: "/media/cards/treant_guardian.webp" };
const ROGUE: LaneUnit = { name: "貓族盜賊", atk: 4, hp: 3, art: "/media/cards/catfolk_rogue.webp" };
const GARGOYLE: LaneUnit = { name: "石像鬼哨兵", atk: 3, hp: 5, flying: true, art: "/media/cards/gargoyle_sentinel.webp" };
const MUSHROOM: LaneUnit = { name: "蘑菇術士", atk: 3, hp: 3, art: "/media/cards/mushroom_mage.webp" };
const AXEMAN: LaneUnit = { name: "重甲斧兵", atk: 5, hp: 8, taunt: true, art: "/media/cards/armored_axeman.webp" };
const EMPTY: (LaneUnit | null)[] = [null, null, null, null];
const PLAYER_FRONT = [KNIGHT, null, null, ROGUE];
const KNIGHT_POSITION: LanePosition = { side: "player", row: "front", lane: 0 };

export const LANE_STEPS: LaneStep[] = [
  {
    id: "field", index: "01", tag: "場地配置", heading: "四條路線，每路分前後兩排",
    summary: "雙方各有 4 條路線 × 前後 2 排（每側 8 格）。前排負責阻擋攻擊，後排躲在後面放遠程技能。",
    playerFront: EMPTY, playerBack: EMPTY, enemyFront: EMPTY, enemyBack: EMPTY,
    attacker: null, target: null, guardian: null, blocked: false, hitHero: false,
    notice: "雙方場地各有四條路線、前後兩排。", enemyHp: 20,
  },
  {
    id: "cross-lane", index: "02", tag: "跨路攻擊", heading: "攻擊敵方前排不受路線限制",
    summary: "指定敵方前排時不必對準正前方，第 1 路的騎士可以直接攻擊第 3 路的石像鬼哨兵。",
    playerFront: PLAYER_FRONT, playerBack: EMPTY,
    enemyFront: [null, null, GARGOYLE, null], enemyBack: [null, null, MUSHROOM, null],
    attacker: KNIGHT_POSITION, target: { side: "enemy", row: "front", lane: 2 },
    guardian: null, blocked: false, hitHero: false,
    notice: "第 1 路騎士攻擊第 3 路石像鬼哨兵，雙方互相造成傷害。", enemyHp: 20,
  },
  {
    id: "back-guard", index: "03", tag: "前排掩護", heading: "同路前排會保護後排單位",
    summary: "只要敵方同路前排仍在場上，後排的蘑菇術士就不會被普通攻擊指定。",
    playerFront: PLAYER_FRONT, playerBack: EMPTY,
    enemyFront: [null, null, GARGOYLE, null], enemyBack: [null, null, MUSHROOM, null],
    attacker: KNIGHT_POSITION, target: { side: "enemy", row: "back", lane: 2 },
    guardian: { side: "enemy", row: "front", lane: 2 }, blocked: true, hitHero: false,
    notice: "同路前排仍在場上，需先擊破石像鬼哨兵才能攻擊後排。", enemyHp: 20,
  },
  {
    id: "hero-blocked", index: "04", tag: "英雄防線", heading: "直擊英雄前，先看正面與鄰路",
    summary: "前排能擋住正前方的地面攻擊。3 費以上的前排近戰還能擋住左右鄰路較低費從者直擊英雄。",
    playerFront: PLAYER_FRONT, playerBack: EMPTY,
    enemyFront: [null, null, TREANT, null], enemyBack: EMPTY,
    attacker: { side: "player", row: "front", lane: 3 }, target: "hero",
    guardian: { side: "enemy", row: "front", lane: 2 }, blocked: true, hitHero: false,
    notice: "第 3 路的 4 費樹靈守衛擋住了第 4 路的 3 費貓族盜賊。盜賊仍可攻擊從者。", enemyHp: 20,
  },
  {
    id: "open-lane", index: "05", tag: "突破防線", heading: "前排清空後，後排不會替英雄擋下攻擊",
    summary: "敵方第 1 路前排沒有單位時，即使後排仍有蘑菇術士，第 1 路的騎士也能直接攻擊敵方英雄。",
    playerFront: PLAYER_FRONT, playerBack: EMPTY,
    enemyFront: EMPTY, enemyBack: [MUSHROOM, null, null, null],
    attacker: KNIGHT_POSITION, target: "hero", guardian: null, blocked: false, hitHero: true,
    notice: "正前方無前排阻擋，騎士直接攻擊敵方英雄（20 → 17 HP），且不受反擊。", enemyHp: 17,
  },
  {
    id: "taunt", index: "06", tag: "嘲諷範圍", heading: "前排【嘲諷】可一併保護相鄰路線",
    summary: "位於第 2 路前排的重甲斧兵具有【嘲諷】，保護範圍涵蓋第 1、2、3 路，該範圍內的攻擊者必須優先攻擊它。",
    playerFront: PLAYER_FRONT, playerBack: EMPTY,
    enemyFront: [null, AXEMAN, null, null], enemyBack: EMPTY,
    attacker: KNIGHT_POSITION, target: "hero", guardian: { side: "enemy", row: "front", lane: 1 },
    blocked: true, hitHero: false,
    notice: "受第 2 路【嘲諷】影響，第 1 路騎士必須優先攻擊重甲斧兵。", enemyHp: 20,
  },
  {
    id: "flying", index: "07", tag: "飛行單位", heading: "【飛行】攻擊英雄時可越過地面阻擋",
    summary: "具有【飛行】的石像鬼哨兵在直接攻擊敵方英雄時，可無視地面前排阻擋與【嘲諷】。",
    playerFront: [GARGOYLE, null, null, ROGUE], playerBack: EMPTY,
    enemyFront: [TREANT, AXEMAN, null, null], enemyBack: EMPTY,
    attacker: KNIGHT_POSITION, target: "hero", guardian: null, blocked: false, hitHero: true,
    notice: "【飛行】越過地面前排與【嘲諷】，直接對敵方英雄造成傷害（20 → 17 HP）。", enemyHp: 17,
  },
];

/* ------------------------------------------------------------------ */

export type CardTypeId = "minion" | "arcana" | "quick" | "equip" | "ward" | "domain";

export interface CardType {
  id: CardTypeId;
  zh: string;
  en: string;
  rule: string;
  timing: string;
  art: string;
  artAlt: string;
  /** 遊戲 Card 場景實際算繪的完整卡面（scripts/capture-guide-media.gd）。 */
  face: string;
}

export const CARD_TYPES: CardType[] = [
  {
    id: "minion", zh: "從者", en: "Minion",
    rule: "派上場戰鬥的單位，有攻擊力與生命值，能放前排阻擋或放後排輸出。",
    timing: "主要階段召喚", art: "/media/cards/knight.webp", artAlt: "騎士",
    face: "/media/guide/face-knight.webp",
  },
  {
    id: "arcana", zh: "秘術", en: "Arcana",
    rule: "在自己回合施放的主動法術，結算完效果後送入墓地。",
    timing: "自己的主要階段", art: "/media/cards/arcana_fireblast.webp", artAlt: "火焰爆裂",
    face: "/media/guide/face-arcana_fireblast.webp",
  },
  {
    id: "quick", zh: "瞬咒", en: "Quick",
    rule: "留魔力在對手回合用的反應法術。對手施放秘術時可手動選擇是否反制；對應攻擊、召喚等事件的瞬咒則會在首次符合條件時自動發動。",
    timing: "守方 · 符合條件的反制時機", art: "/media/cards/quick_void_rebuke.webp", artAlt: "虛空反噬",
    face: "/media/guide/face-quick_void_rebuke.webp",
  },
  {
    id: "equip", zh: "靈裝", en: "Equip",
    rule: "裝在我方從者身上的武器或防具，持續提升攻血或賦予額外能力。",
    timing: "主要階段裝備", art: "/media/cards/equip_mithril_plate.webp", artAlt: "秘銀胸鎧",
    face: "/media/guide/face-equip_mithril_plate.webp",
  },
  {
    id: "ward", zh: "陷阱", en: "Trap",
    rule: "蓋在我方從者底下的陷阱牌，不額外佔格子，對手看不見內容，踩到條件才觸發。",
    timing: "主要階段覆蓋 · 符合條件時觸發", art: "/media/cards/ward_thorn_sigil.webp", artAlt: "荊棘陷阱",
    face: "/media/guide/face-ward_thorn_sigil.webp",
  },
  {
    id: "domain", zh: "結界", en: "Domain",
    rule: "放在場上的環境卡，依職業種族與牌面效果持續提供場地支援。",
    timing: "主要階段配置 · 持續生效", art: "/media/cards/domain_fairy_forest.webp", artAlt: "妖精之森",
    face: "/media/guide/face-domain_fairy_forest.webp",
  },
];

/** 依卡型 id 取資料；id 由型別限定，查不到代表資料表漏列，直接報錯。 */
export function cardType(id: CardTypeId): CardType {
  const card = CARD_TYPES.find((item) => item.id === id);
  if (!card) throw new Error(`Unknown card type: ${id}`);
  return card;
}

export interface SystemRule {
  label: string;
  value: string;
  note: string;
}

export const ACTION_RULES: SystemRule[] = [
  { label: "Attack", value: "1 / turn", note: "每個從者每回合一次普攻，免費。" },
  { label: "Active skill", value: "1 / turn", note: "技能要花魔力；強化攻擊和遠程法術與普攻擇一。" },
  { label: "Ranged spell", value: "普攻擇一", note: "指定遠程法術技能不受目標反擊，需耗魔力並與普攻擇一；屬從者技能，不計入秘術。" },
  { label: "Summoning sickness", value: "1 turn", note: "召喚當回合不能普攻或使用攻擊型技能，【衝鋒】除外。" },
  { label: "Hero HP", value: "20", note: "歸零落敗。打英雄不受反擊。" },
  { label: "PvE turn", value: "不限時", note: "對 AI 沒有倒數，可以慢慢讀卡。" },
  { label: "PvP turn", value: "100 秒", note: "最後 15 秒倒數，逾時自動結束回合。" },
];

export const RESOURCE_RULES: SystemRule[] = [
  { label: "Mana", value: "+1 / turn", note: "每回合上限 +1 並回滿，最高 10。" },
  { label: "Carry over", value: "refill", note: "剩下的魔力可在對手回合反制，但不累加。" },
  { label: "Discard for mana", value: "Cost ÷ 2 ↑", note: "棄一張手牌，獲得費用一半向上取整的暫時魔力；下一個自己的回合不能再用。" },
  { label: "Deck", value: "45", note: "同名卡最多 3 張。抽到最後一張不會落敗；牌庫空了，再要抽牌時落敗。" },
  { label: "Hand limit", value: "8", note: "滿手再抽直接入墓，雙方都看得到。" },
  { label: "Natural draw", value: "空手抽 2", note: "通常抽一張；手牌空了抽兩張。" },
  { label: "Opening order", value: "隨機先手", note: "後手拿到一次性後援。" },
];

/** 玩家只使用持有卡自組牌組；內部 AI 預組不可選作玩家牌組。 */
export const COLLECTION_FEATURES: SystemRule[] = [
  { label: "Card pool", value: "244 + 23", note: "244 種可收藏，23 種是效果打出來的衍生物。" },
  { label: "Tutorial starter", value: "60 張起始卡", note: "完成新手教學後取得，系統會配好 45 張對戰牌組，可以直接對戰；不扣新手抽卡額度。" },
  { label: "Starter packs", value: "30 包 · 150 張", note: "免費新手卡包，不吃每日券；可分批開，不必開完才對戰。" },
  { label: "Your deck", value: "45 張 · 每卡最多 3", note: "用持有卡自組，存檔後選用即可。" },
  { label: "Daily pack ticket", value: "1 券／登入日", note: "登入日領一券，可累積。" },
  { label: "Online account", value: "帳號登入", note: "外網要登入並同步收藏；訪客收藏只留在這台電腦。" },
];

export const SPOILS_RULES: SystemRule[] = [
  { label: "Ante availability", value: "新局暫停", note: "暫停奪牌配對與約戰房；舊版客戶端即使仍顯示入口，更新後的伺服器也會拒絕。" },
  { label: "Casual and ranked", value: "一般對戰不掉卡", note: "輕鬆、天梯、AI、訪客與區網練習不移轉卡牌收藏。" },
  { label: "Existing receipts", value: "既有戰利品保留", note: "已完成奪牌局的領取與重送紀錄不因新局暫停而刪除。" },
  { label: "Previous ante matches", value: "斷線／投降也算敗北", note: "先前已開賽的奪牌局依當局同意規則結算；不是所有 PvP 敗北都會失卡。" },
];

export interface GameMode {
  zh: string;
  en: string;
  body: string;
  meta: string;
}

export const GAME_MODES: GameMode[] = [
  {
    zh: "單人練習", en: "AI Practice",
    body: "用教學送的起始牌組或自組的 45 張牌跟電腦對戰，沒有回合時間限制，方便慢慢試牌。",
    meta: "離線 · 訪客可玩 · 19 副 AI 預組",
  },
  {
    zh: "區網對戰", en: "Local Network",
    body: "在同一個網路下由一人開房，另一人輸入房主位址就能直接連進來對打。",
    meta: "同網路 · 玩家開房 · 不列正式戰績",
  },
  {
    zh: "外網配對與房間", en: "Online Lobby",
    body: "登入帳號後進入線上大廳，可以開公開房等對手，或用房碼跟朋友私下約戰。",
    meta: "兩人一房 · 每回合 100 秒",
  },
];

export const NETWORK_NOTES = [
  { label: "Protocol", value: `${GAME_FACTS.protocol} · 雙方需相容版本` },
  { label: "Online", value: "專用伺服器主持" },
  { label: "On disconnect", value: "斷線結束該局" },
];

export interface Arena {
  zh: string;
  en: string;
  note: string;
  image: string;
}

export const ARENAS: Arena[] = [
  { zh: "森林", en: "Forest", note: "一條溪從中間流過。", image: "/media/screens/arena-forest.webp" },
  { zh: "洞窟", en: "Caverns", note: "鐘乳石和會發光的蕈菇。", image: "/media/screens/arena-caverns.webp" },
  { zh: "冰原", en: "Frostlands", note: "河面結冰，兩岸是積雪的松林。", image: "/media/screens/arena-frostlands.webp" },
];

export const ROSTER = [
  { art: "/media/cards/frost_witch.webp", name: "冰霜女巫" },
  { art: "/media/cards/treant_guardian.webp", name: "樹靈守衛" },
  { art: "/media/cards/necromancer.webp", name: "死靈法師" },
  { art: "/media/cards/harpy_hunter.webp", name: "鷹身人獵手" },
  { art: "/media/cards/pirate_captain.webp", name: "海盜船長" },
  { art: "/media/cards/dwarf_smith.webp", name: "矮人鍛造師" },
  { art: "/media/cards/ratfolk_plague_doctor.webp", name: "鼠人疫醫" },
  { art: "/media/cards/lizard_warrior.webp", name: "蜥蜴人戰士" },
  { art: "/media/cards/wandering_bard.webp", name: "流浪吟遊詩人" },
  { art: "/media/cards/gargoyle_sentinel.webp", name: "石像鬼哨兵" },
  { art: "/media/cards/catfolk_rogue.webp", name: "貓族盜賊" },
  { art: "/media/cards/mushroom_mage.webp", name: "蘑菇術士" },
];
