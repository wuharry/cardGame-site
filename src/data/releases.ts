/**
 * 下載成品與程式開發紀錄分開維護。
 * 公開附件的檔名、大小與檢查碼核對後才部署；各平台驗證範圍另載於版本說明。
 * RELEASE_BASE 可指向公開 GitHub Release 的 /releases/download/<tag>。
 */
export const RELEASE_BASE: string = "https://github.com/wuharry/twilight-codex-downloads/releases/download/v2026.12.30-r46";

/**
 * R37 與更早的遊戲不會自己發現「更新後接不回未完的對局」，更新視窗只會顯示這裡的說明。
 * R37 之後第一次出版時，四個平台的 note／noteEn 都要帶這句（scripts/test-game-version.mjs 會擋）。
 */
export const UNFINISHED_RUN_NOTICE = {
  zh: "更新前請先打完進行中的單人對局與爬塔這一層：更新後無法接續，已領到的獎勵會保留。",
  en: "Before updating, finish any solo match or tower floor in progress: it cannot continue afterwards. Rewards already earned are kept.",
} as const;

/** suspended：附件仍在，但已知嚴重問題，官網與版本 API 暫停提供下載。 */
export type BuildStatus = "available" | "suspended" | "preparing" | "planned";

export interface Build {
  id: string;
  platform: string;
  en: string;
  /** Published package's actual display name; separate from the site's current brand. */
  displayName?: string;
  status: BuildStatus;
  /** 目前的熱修公告獨立於歷史成品資訊；恢復下載須逐平台填入已驗收的新成品。 */
  hotfix?: { since: string; note: string; noteEn: string };
  file: string | null;
  version: string | null;
  size: string | null;
  /** 版本化 ZIP 的實際位元組數，用於核對附件。 */
  bytes?: number;
  updated: string | null;
  requirement: string;
  note?: string;
  /** Brief platform limitation shown before download, outside the detailed release notes. */
  downloadNotice?: { zh: string; en: string };
  /** 版本化 ZIP 的實際 SHA-256；未產生成品時不填假值。 */
  sha256?: string;
  /** Monotonic client build and minimum build permitted for official online play. */
  build?: number;
  minimumBuild?: number;
  protocol?: number;
  noteEn?: string;
  /** 先下載遊戲程式，素材由遊戲按本版本固定資訊下載並保留快取。 */
  delivery?: "streamed";
  content?: { filename: string; bytes: number; sha256: string; url: string };
  /** 可讓單一平台更新，不把其他平台連到不存在的新附件。 */
  releaseBase?: string;
  /** 僅供官網的已驗收下載鏡像；逐平台、逐版本啟用，不改遊戲更新 API。 */
  mirrorProvider?: "itch.io";
  /** itch.io 公開專案頁；不保存會過期的 CDN 簽名網址。 */
  mirrorPageUrl?: string;
  /** 官網建置時校驗並附帶同一份 APK；遊戲更新 API 仍使用 GitHub。 */
  websiteDelivery?: "static-apk";
  /** Offline previews keep the compatible online build in the legacy update channel. */
  onlineUpdate?: Build;
}

const R15_SUMMARY = {
  zh: "R15 先下載較小的遊戲程式，開啟後按「開始」，再下載美術與音效。等待時可讀內建說明書；同版本素材下載完成後，下次不用重載。新版也更新新手教學、收藏與組牌操作，並加入英雄表情。",
  en: "R15 starts with a smaller game download. Open the game and press Start to download art and audio. Read the built-in rulebook while it downloads; content for the same version stays cached. This update also revises the tutorial, collection and deck-building controls, and adds hero emotes.",
};

const R15_VALIDATION = {
  zh: "三平台已完成下載與開啟驗收；退出時仍有 ObjectDB 清理警告，嚴格檢查未通過（strict FAIL）。完整真人對局與朋友電腦尚未驗收。",
  en: "All three desktop versions passed download and startup checks. ObjectDB cleanup warnings on exit still fail strict checks (strict FAIL). Full human matches and friend-computer tests have not been run.",
};

const R17_MACOS_SUMMARY = {
  zh: "macOS R17 修正 Metal 圖片與退出清理警告。先下載並完整解壓遊戲程式，開啟後按「開始」下載本版美術與音效；等待時可讀內建說明書，同版本素材會保留快取。正式專服已同步 protocol 28；本版 BUILD 2026102201，最低線上 BUILD 2026102101。Windows、Linux 與 Android 仍在熱修，暫停下載，不提供舊版或 APK。",
  en: "macOS R17 fixes Metal image and exit cleanup warnings. Download and fully extract the game ZIP, then press Start to download this version's art and audio. Read the built-in rulebook while it downloads; content for the same version stays cached. Production now uses protocol 28; this release is BUILD 2026102201, with minimum online BUILD 2026102101. Windows, Linux and Android downloads remain suspended during the hotfix, with no older packages or APK offered.",
};

const R17_MACOS_VALIDATION = {
  zh: "首次素材下載、掛載、主選單與正常退出已通過 macOS 無視窗及 Metal 視窗實測，零錯誤／警告；正式連線驗證亦通過。真人對戰、實機爬塔整局及長時間效能仍待驗收。",
  en: "Fresh content download, mounting, main-menu startup and normal exit passed native macOS headless and Metal-window checks with zero errors or warnings. Production connectivity also passed. Human matches, full tower runs on a real device and sustained performance remain unverified.",
};

const R13_SUMMARY = {
  zh: "紙鴉牌 · Deckmarch R13：加入起手換牌，煉金鍋爐移至獨立支援區，棄牌回魔改為向上取整並保留冷卻。修正連線未就緒時，開局換牌過早判斷主機身分造成的載入錯誤。保留原有帳號、收藏、牌組、存檔、資源加密、授權附件及可關閉的匿名統計。正式多人需 R13（BUILD 2026101701），protocol 19；雙方玩家與伺服器須同步更新。",
  en: "Deckmarch R13 adds an opening-hand mulligan, moves alchemy cauldrons into dedicated support zones, and rounds half the discarded card's Cost up for Mana recycling while preserving its cooldown. It fixes loading errors caused by opening-hand logic checking server identity before the multiplayer connection is ready. Existing accounts, collections, decks, saves, resource encryption, legal notices and optional anonymous statistics are retained. Official multiplayer requires R13 (BUILD 2026101701), protocol 19; both players and the server must use the updated version.",
};

export const BUILDS: Build[] = [
  {
    "id": "windows",
    "mirrorProvider": "itch.io",
    "mirrorPageUrl": "https://wuharry.itch.io/deckmarch",
    "displayName": "紙鴉牌",
    "platform": "Windows",
    "en": "ZIP · x86_64",
    "status": "available",
    "file": "TwilightCodex-Windows-20261230-R46.zip",
    "version": "2026.12.30-R46",
    "size": "204.5 MiB",
    "bytes": 214457241,
    "updated": "2026-12-30",
    "sha256": "842edf3788b557906ba6b4f3554fe97ee4c312a0e3eec203e1e4a92f5ba6fda9",
    "build": 2026123001,
    "minimumBuild": 2026122902,
    "protocol": 43,
    "note": UNFINISHED_RUN_NOTICE.zh,
    "noteEn": UNFINISHED_RUN_NOTICE.en,
    "delivery": "streamed",
    "content": {
      "filename": "TwilightCodex-Content-Windows-20261230-R46.pck",
      "bytes": 261542716,
      "sha256": "d0ede58bbf033e44cf9522d5002046abb1148544e38096c7cce49387d4267b80",
      "url": "https://github.com/wuharry/twilight-codex-downloads/releases/download/v2026.12.30-r46/TwilightCodex-Content-Windows-20261230-R46.pck"
    },
    "releaseBase": "https://github.com/wuharry/twilight-codex-downloads/releases/download/v2026.12.30-r46",
    "requirement": "Windows 10／11 · x86_64 · 滑鼠與鍵盤"
  },
  {
    "id": "macos",
    "mirrorProvider": "itch.io",
    "mirrorPageUrl": "https://wuharry.itch.io/deckmarch",
    "displayName": "紙鴉牌",
    "platform": "macOS",
    "en": "ZIP · Universal",
    "status": "available",
    "file": "TwilightCodex-macOS-20261229-R45.zip",
    "version": "2026.12.29-R45",
    "size": "225.4 MiB",
    "bytes": 236334303,
    "updated": "2026-12-30",
    "sha256": "88e661e32171f243700e97962a9f7f2e2cdd06e97cd136540c1a497720a2e6f6",
    "build": 2026122902,
    "minimumBuild": 2026122902,
    "protocol": 43,
    "note": UNFINISHED_RUN_NOTICE.zh,
    "noteEn": UNFINISHED_RUN_NOTICE.en,
    "delivery": "streamed",
    "content": {
      "filename": "TwilightCodex-Content-macOS-20261229-R45.pck",
      "bytes": 261542716,
      "sha256": "d0ede58bbf033e44cf9522d5002046abb1148544e38096c7cce49387d4267b80",
      "url": "https://github.com/wuharry/twilight-codex-downloads/releases/download/v2026.12.29-r45/TwilightCodex-Content-macOS-20261229-R45.pck"
    },
    "releaseBase": "https://github.com/wuharry/twilight-codex-downloads/releases/download/v2026.12.29-r45",
    "requirement": "macOS 13.0+ · Apple Silicon／Intel · 滑鼠與鍵盤",
    "downloadNotice": {
      "zh": "本版尚未完成 macOS 原生驗收；啟動、操作與完整對局待驗。",
      "en": "Native macOS testing has not been run for this release; startup, input and full matches remain untested."
    }
  },
  {
    "id": "linux",
    "mirrorProvider": "itch.io",
    "mirrorPageUrl": "https://wuharry.itch.io/deckmarch",
    "displayName": "紙鴉牌",
    "platform": "Linux",
    "en": "ZIP · x86_64",
    "status": "available",
    "file": "TwilightCodex-Linux-20261229-R45.zip",
    "version": "2026.12.29-R45",
    "size": "206.9 MiB",
    "bytes": 216911505,
    "updated": "2026-12-30",
    "sha256": "83e79897a3f10410bd437a4a4702a59720c57a4f138e30bd2b04943dbf269c8e",
    "build": 2026122902,
    "minimumBuild": 2026122902,
    "protocol": 43,
    "note": UNFINISHED_RUN_NOTICE.zh,
    "noteEn": UNFINISHED_RUN_NOTICE.en,
    "delivery": "streamed",
    "content": {
      "filename": "TwilightCodex-Content-Linux-20261229-R45.pck",
      "bytes": 261542716,
      "sha256": "d0ede58bbf033e44cf9522d5002046abb1148544e38096c7cce49387d4267b80",
      "url": "https://github.com/wuharry/twilight-codex-downloads/releases/download/v2026.12.29-r45/TwilightCodex-Content-Linux-20261229-R45.pck"
    },
    "releaseBase": "https://github.com/wuharry/twilight-codex-downloads/releases/download/v2026.12.29-r45",
    "requirement": "Linux x86_64 · glibc 2.39+（Ubuntu 24.04+）· Vulkan 或 OpenGL 3.3",
    "downloadNotice": {
      "zh": "Linux 實體顯示卡、操作與完整對局仍待驗。",
      "en": "Linux physical GPU, input and full-match testing remain pending."
    }
  },
  {
    "id": "android",
    "mirrorProvider": "itch.io",
    "mirrorPageUrl": "https://wuharry.itch.io/deckmarch",
    "displayName": "紙鴉牌",
    "platform": "Android",
    "en": "APK · arm64",
    "status": "available",
    "file": "TwilightCodex-Android-20261229-R45.apk",
    "version": "2026.12.29-R45",
    "size": "186.2 MiB",
    "bytes": 195221105,
    "updated": "2026-12-30",
    "sha256": "cff9fc09b610d8754204d9121236445a139554ac9c19c260e40790201b71c85f",
    "build": 2026122902,
    "minimumBuild": 2026122902,
    "protocol": 43,
    "note": UNFINISHED_RUN_NOTICE.zh,
    "noteEn": UNFINISHED_RUN_NOTICE.en,
    "delivery": "streamed",
    "content": {
      "filename": "TwilightCodex-Content-Android-20261229-R45.pck",
      "bytes": 46870408,
      "sha256": "c6614601a5abe045854943f8522d30448e129446e59ed0f61282f3d271491954",
      "url": "https://github.com/wuharry/twilight-codex-downloads/releases/download/v2026.12.29-r45/TwilightCodex-Content-Android-20261229-R45.pck"
    },
    "releaseBase": "https://github.com/wuharry/twilight-codex-downloads/releases/download/v2026.12.29-r45",
    "requirement": "Android 7.0+ · arm64-v8a · Vulkan 相容裝置",
    "downloadNotice": {
      "zh": "這是新 App，需要另外安裝。確認新版正常後，舊版可以移除。遊客與本機進度不會自動轉移；使用原本的帳號登入，可恢復雲端收藏與錢包。本版尚未完成 Android 實機驗證；安裝、觸控與持續效能待驗。",
      "en": "This is a new app and must be installed separately. You can remove the old app after confirming the new one works. Guest and local progress do not transfer automatically. Sign in with your existing account to restore your cloud collection and wallet. Native Android testing has not been run for this APK; installation, touch and sustained performance remain untested."
    }
  }
];

/** 沒有實際 HTTPS 下載位置時不產生可點擊的連結。 */
export function downloadUrl(build: Build): string | null {
  if (build.status !== "available" || !build.file || !RELEASE_BASE) return null;
  try {
    const url = new URL(`${(build.releaseBase ?? RELEASE_BASE).replace(/\/+$/, "")}/${encodeURIComponent(build.file)}`);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

/** 檔名與內容雜湊共同固定網址，換版不會命中另一份 APK 的快取。 */
export function staticApkPath(build: Build): string | null {
  if (!downloadUrl(build) || build.websiteDelivery !== "static-apk") return null;
  if (build.id !== "android" || !build.file || !/^[A-Za-z0-9][A-Za-z0-9._-]*\.apk$/.test(build.file)
    || !build.sha256 || !/^[a-f0-9]{64}$/.test(build.sha256)
    || !Number.isSafeInteger(build.bytes) || !build.bytes || build.bytes < 1 || build.bytes > 100_000_000) {
    throw new Error(`Invalid static APK metadata: ${build.id}`);
  }
  return `/downloads/android/${build.sha256}/${build.file}`;
}

/** Android 在本站直接傳檔，其他平台沿用 GitHub；不在玩家點擊時代理上游。 */
export function websiteDownloadUrl(build: Build): string | null {
  return staticApkPath(build) ?? downloadUrl(build);
}

/** 備用入口只接受官方公開專案頁，不保存會過期的 CDN 或私人下載網址。 */
export function downloadMirrorPageUrl(build: Build): string | null {
  if (!downloadUrl(build) || build.mirrorProvider !== "itch.io" || !build.mirrorPageUrl) return null;
  try {
    const url = new URL(build.mirrorPageUrl);
    if (url.origin !== "https://wuharry.itch.io" || url.username || url.password || url.search || url.hash
      || !/^\/[a-zA-Z0-9_-]+\/?$/.test(url.pathname)) return null;
    return url.href;
  } catch {
    return null;
  }
}

/** 版本頁沿用同一份 GitHub 附件資訊，不另外維護版本網址。 */
export function releasePageUrl(build: Build): string | null {
  const href = downloadUrl(build);
  if (!href) return null;
  const url = new URL(href);
  if (url.origin !== "https://github.com") return null;
  const match = url.pathname.match(/^\/([^/]+)\/([^/]+)\/releases\/download\/(.+)\/[^/]+$/);
  if (!match) return null;
  return `${url.origin}/${match[1]}/${match[2]}/releases/tag/${match[3]}`;
}

export function buildStatusText(build: Build, language: "zh" | "en" = "zh"): string {
  if (downloadUrl(build)) return language === "en" ? "Available" : "可下載";
  if (build.status === "suspended") {
    if (build.hotfix) return language === "en" ? "Hotfix in progress, update coming soon" : "熱修中，近期發布";
    return language === "en" ? "Downloads suspended" : "暫停下載";
  }
  if (build.status === "planned") return language === "en" ? "Not yet available" : "尚未提供";
  return language === "en" ? "Update in preparation" : "新版準備中";
}

export interface ReleaseNote {
  version: string;
  date: string;
  title: string;
  changes: string[];
}

/**
 * 首頁消息卡的一句摘要：跳過前兩行（平台版本、能否互連），也不拿「還沒在…實機上…」
 * 這類驗收說明當重點；全文照樣留在 /news。字型子集（scripts/prepare-site-font.mjs）用同一個函式取字。
 */
export function newsSummary(note: ReleaseNote): string {
  return note.changes.slice(2).find((line) => !line.includes("實機"))
    ?? note.changes[0] ?? "查看各平台下載與本次更新內容。";
}

/** 依目前程式與版本化驗收整理；歷史開發更新不代表另有可下載的執行檔。 */
export const RELEASE_NOTES: ReleaseNote[] = [
{
  "version": "2026.12.30-R46",
  "date": "2026-12-30",
  "title": "R46",
  "changes": [
    "Windows：2026.12.30-R46。macOS／Linux／Android：2026.12.29-R45。",
    "R45 和 R46 可以一起連線對戰。更新前請先關閉舊版遊戲。",
    "修正登入帳號後，在主選單儲存設定或離開遊戲會當掉的問題。",
    "153 隻從者有了各自的待機動作，同名從者也會依站位錯開動作。",
    "結算後選「換一套流派再戰」，會直接開啟對戰準備頁。",
    "新版成功載入素材後，會自動留下目前這份和最近修改的另一份素材包，清掉更舊的版本。下載中斷或驗證失敗時，舊素材會保留。",
    "更新前請先打完進行中的單人對局與爬塔這一層：更新後無法接續，已領到的獎勵會保留。",
    "還沒在 Mac、Linux、Android 實機上完整打過一局，遇到問題請回報。"
  ]
},
{
  "version": "2026.12.29-R45",
  "date": "2026-12-30",
  "title": "R45",
  "changes": [
    "Windows／macOS／Linux／Android：2026.12.29-R45。",
    "連線對戰需要更新至 R45。",
    "單人直接進入經典對戰，先選牌組和對手。多人保留標準快速配對，其他玩法暫時隱藏。",
    "骰子牌組的擲骰傷害提高，加點調整為 +2。",
    "更新時可沿用部分已下載的素材。",
    "更新前請先打完進行中的單人對局與爬塔這一層：更新後無法接續，已領到的獎勵會保留。",
    "還沒在 Mac、Linux、Android 實機上完整打過一局，遇到問題請回報。"
  ]
},
{
  "version": "2026.12.28-R43",
  "date": "2026-12-29",
  "title": "R43",
  "changes": [
    "Windows／macOS／Linux／Android：2026.12.28-R43。",
    "R42 還能繼續連線對戰，不用急著更新。",
    "回主選單、翻圖鑑與編牌、開包、爬塔換樓層和對戰中的短暫卡頓變少了。",
    "九名角色的待機動作重新畫過，例如爆鳴指揮官會拋骰子、終局占星師會點亮星星、燼冠龍裔王會噴煙。",
    "森林、雪原、洞窟和瀑布峽谷的戰場更新了地面、水面與遠景。",
    "更新前請先打完進行中的單人對局與爬塔這一層：更新後無法接續，已領到的獎勵會保留。",
    "還沒在 Mac、Linux、Android 實機上完整打過一局，遇到問題請回報。"
  ]
},
{
  "version": "2026.12.26-R42",
  "date": "2026-12-26",
  "title": "R42",
  "changes": [
    "Windows／macOS／Linux／Android：2026.12.26-R42。",
    "這版必須更新：R40、R41 與更早的版本須更新到 R42 才能連線對戰，區網對戰也請雙方使用 R42。",
    "從者的【鍛強】回合已滿時，戰地鍛造會在施放前提示，避免浪費魔力。",
    "開包統計會計入新手贈包，已開包數與剩餘機會會一起更新。",
    "改善森林首次顯示、圖鑑編牌和滿場對戰時的效能。部分滿場情境仍可能低於 60 FPS。",
    "更新前請先打完進行中的單人對局與爬塔這一層：更新後無法接續，已領到的獎勵會保留。",
    "還沒在 Mac、Linux、Android 實機上完整打過一局，遇到問題請回報。"
  ]
},
{
  "version": "2026.12.25-R41",
  "date": "2026-12-25",
  "title": "R41",
  "changes": [
    "Windows／macOS／Linux／Android：2026.12.25-R41。",
    "R40 還能繼續連線對戰，不用急著更新。",
    "開包結果頁：卡片下方的持有張數加了深色底，不會再被背景插圖蓋到看不清。",
    "對戰時英雄頭上不再顯示名字，不會再蓋住旁邊從者的攻擊力與生命數字；雙方的名字看畫面左側的資訊框。",
    "更新前請先打完進行中的單人對局與爬塔這一層：更新後無法接續，已領到的獎勵會保留。",
    "還沒在 Mac、Linux、Android 實機上完整打過一局，遇到問題請回報。"
  ]
},
{
  "version": "2026.12.24-R40",
  "date": "2026-12-25",
  "title": "R40",
  "changes": [
    "Windows／macOS／Linux／Android：2026.12.24-R40。",
    "這版必須更新：對戰規則與牌表有改，R39 與更早的版本無法再連線對戰。",
    "第一次開始遊戲會直接進新手教學；完成後可以從戰陣、妖精、鍊金、分身四副起始牌組選一副，再直接去首抽。",
    "多人對戰改成公開房間大廳：可以瀏覽房間，開房時從七種規則裡選。借牌對戰改名為休閒對戰，全部預組都能借用。",
    "平衡調整：30 張卡補強（14 張降費、15 隻從者加三圍、鐵鑄意志多抽 1 張）；箭雨改為 3 費並補進 12 副預組；後手的後援從 1 點改為 2 點暫時魔力；墓火汲取擊殺不再召白骨雜兵，奪咒師生命 5 → 4。多副預組與七個主題卡包的內容跟著調整。",
    "手牌上有多個技能的卡，卡面會印效果短摘要，滑鼠停留或點選會跳出完整說明；換牌畫面會建議換掉高費牌。",
    "組牌可以復原與重做、可以用效果字搜尋，並多了「最近獲得」篩選；戰鬥紀錄裡的卡名可以點開看卡牌說明。",
    "勝利、落敗、開包、暗影與奧術出手換了新音效；玩家戰績與設定頁重新排版，介面縮放選了就能先預覽。",
    "macOS 換了繪圖模式，1080p 戰場更順。",
    "更新前請先打完進行中的單人對局與爬塔這一層：更新後無法接續，已領到的獎勵會保留。",
    "還沒在 Mac、Linux、Android 實機上完整打過一局，遇到問題請回報。"
  ]
},
{
  "version": "2026.12.16-R39",
  "date": "2026-12-17",
  "title": "R39",
  "changes": [
    "Windows／macOS／Linux／Android：2026.12.16-R39。",
    "R33、R34、R35、R36、R37、R38 還能繼續連線對戰，不用急著更新。",
    "用手指長按查看卡牌時，不會再被游標干擾。",
    "牧師普攻改成帶魔法特效的施法攻擊。",
    "重甲獸人攻擊改成鈍器重擊：命中處碎石震起、閃出重擊光，不再畫刀光。",
    "爆裂符印、焚魂伏印、爆鳴伏印造成傷害時，受擊者身上會冒出火焰。",
    "打出結界時，自己的英雄身上會出現對應特效；打掉對手的結界時，對手英雄身上會出現護盾碎裂並有音效。",
    "更新前請先打完進行中的單人對局與爬塔這一層：更新後無法接續，已領到的獎勵會保留。",
    "還沒在 Mac、Linux、Android 實機上完整打過一局，遇到問題請回報。"
  ]
},
{
  "version": "2026.12.14-R38",
  "date": "2026-12-16",
  "title": "R38",
  "changes": [
    "Windows／macOS／Linux／Android：2026.12.14-R38。",
    "R33、R34、R35、R36、R37 還能繼續連線對戰，不用急著更新。",
    "第一次開遊戲時，不必等素材下載完，就能先玩「逆轉練習」或「新手教學」；下載會在背景繼續。",
    "新手教學改成：回收騎士拿到暫時魔力，再讓狼人衝鋒拿下勝利；選完起始牌組先打一場單人對戰，打完才開贈包。",
    "魔力水晶重新做過；選牌時，這張牌要用的魔力會閃爍。",
    "場上滿了時，數值和狀態標記縮小、不擋到英雄；戰場格線和回合文字更清楚。",
    "下載確認視窗把實際要下載的大小寫得更清楚。",
    "更新前請先打完進行中的單人對局與爬塔這一層：更新後無法接續，已領到的獎勵會保留。",
    "還沒在 Mac、Linux、Android 實機上完整打過一局，遇到問題請回報。"
  ]
},
{
  "version": "2026.12.13-R37",
  "date": "2026-12-13",
  "title": "R37",
  "changes": [
    "Windows／macOS／Linux／Android：2026.12.13-R37。",
    "R33、R34、R35、R36 還能繼續連線對戰，不用急著更新。",
    "遠程從者射出的東西照動畫分成火焰、冰、毒、暗影、聖光、自然與雷電；噴火、拉弓的從者改射火焰和箭，不再是藍色光球。",
    "新增雷電、暗影、地面震波、箭雨的像素特效，雷系、暗系的技能和秘術打中時看得出屬性。",
    "吐息、咆哮類技能改在原地施放；衝上前的技能不再在空格留下光圈；牧師普攻改成舉杖施法。",
    "還沒在 Mac、Linux、Android 實機上完整打過一局，遇到問題請回報。"
  ]
},
{
  "version": "2026.12.11-R36",
  "date": "2026-12-11",
  "title": "R36",
  "changes": [
    "Windows／macOS／Linux／Android：2026.12.11-R36。",
    "R33、R34、R35 還能繼續連線對戰，不用急著更新。",
    "拖手牌時，提示改到「拖回此處取消」框的上方，不再被框蓋住。",
    "電腦版放開在「拖回此處取消」框上，現在也會取消；拖從者攻擊經過這個框時，不再顯示紅色禁止記號。",
    "伏印翻開時，卡面改成和秘術宣告一樣的小卡，看得清楚、比例也正確。",
    "還沒在 Mac、Linux、Android 實機上完整打過一局，遇到問題請回報。"
  ]
},
{
  "version": "2026.12.10-R35",
  "date": "2026-12-10",
  "title": "R35",
  "changes": [
    "Windows／macOS／Linux／Android：2026.12.10-R35。",
    "R33、R34 還能繼續連線對戰，不用急著更新。",
    "戰鬥畫面的結束回合鈕，還有選單、紀錄、聊天、靜音四顆按鈕，換成和主選單一樣的金框。",
    "開啟高對比時，這些按鈕維持原本的黑底亮邊。",
    "還沒在 Mac、Linux、Android 實機上完整打過一局，遇到問題請回報。"
  ]
},
{
  "version": "2026.12.09-R34",
  "date": "2026-12-10",
  "title": "R34",
  "changes": [
    "Windows／macOS／Linux／Android：2026.12.09-R34。",
    "R33 還能繼續連線對戰，不用急著更新。",
    "新手贈送的 150 抽可以用在所有常駐卡池，不再只限新手卡包。",
    "伏印卡標出什麼時候觸發，秘術卡標出效果類型，卡片詳情裡也看得到。",
    "六個種族的領域卡改用各自的卡框顏色。",
    "修好手機選出牌方式時，兩張示範圖是空白的問題。",
    "還沒在 Mac、Linux、Android 實機上完整打過一局，遇到問題請回報。"
  ]
},
{
  "version": "2026.12.03-R33",
  "date": "2026-12-08",
  "title": "R33",
  "changes": [
    "Windows／macOS／Linux／Android：2026.12.03-R33。",
    "R32 不能跟 R33 連線，兩邊都要更新。",
    "33 張秘術、迅咒、伏印與泰坦星核換了新卡圖，畫的是施法當下的場面。",
    "電腦上拖牌會先顯示落點和掩護關係；手機可以在教學前先選出牌方式。",
    "連線對戰施放秘術多了 1 秒宣告，反制時看得到對方的牌、目標和倒數。",
    "修好教學後「更多」頁面空白、死靈系從者缺動畫、中文標點跑到行首，以及幾處隱藏從者被看穿的問題。",
    "還沒在 Mac、Linux、Android 實機上完整打過一局，遇到問題請回報。"
  ]
},
{
  "version": "2026.12.02-R32",
  "date": "2026-12-02",
  "title": "R32",
  "changes": [
    "Windows／macOS／Linux／Android：2026.12.02-R32。",
    "R31 不能跟 R32 連線，兩邊都要更新。",
    "調整 85 張卡的數值與效果；不滅改為留下 0/1 骷髏堆，下回合復活；後期補牌改為自己第 7 回合起、手牌少時才抽 2 張。",
    "重建三個戰場場景並加入新的卡牌音效；可用密碼登入及設定密碼；AI 會把遠程從者放在後排。",
    "還沒在 Mac、Linux、Android 實機上完整打過一局，遇到問題請回報。"
  ]
},
{
  "version": "2026.11.29-R31",
  "date": "2026-11-29",
  "title": "R31",
  "changes": [
    "Windows／macOS／Linux／Android：2026.11.29-R31。",
    "BUILD：2026112901；最低線上 BUILD：2026112701；protocol：38；Godot：4.7.2。",
    "更新反制卡片衝突演出、場景光影、介面閱讀與攻擊回饋。",
    "修正召喚初期行動後角色縮小、清場波紋透明度，以及探索連線入口的翻譯和長文字排版。",
    "已知限制：部分卡牌文案的多語系翻譯檢查仍未通過；macOS／Linux 原生、Android 真機、真人完整外網對局及持續效能尚未驗收。"
  ]
},
{
  "version": "2026.11.27-R30",
  "date": "2026-11-27",
  "title": "R30",
  "changes": [
    "Windows／macOS／Linux／Android：2026.11.27-R30。",
    "BUILD／最低線上 BUILD：2026112701；protocol：38；Godot：4.7.2。",
    "正式 45 張預組補回反制與拆結界選擇，更新系列卡圖與死靈對戰牌表。",
    "Windows 成品出牌、攻擊、回合切換與返回主選單已驗；首次下載、說明書圖片與留白、四平台封裝及資源檢查通過。",
    "macOS 原生、Android 實機、Linux 玩家原生、真人完整對局與持續效能尚未完成實機驗收。"
  ]
},
{
  "version": "2026.11.17-R28",
  "date": "2026-11-17",
  "title": "R28",
  "changes": [
    "Windows／macOS／Linux／Android：2026.11.17-R28。",
    "BUILD／最低線上 BUILD：2026111701；protocol：36；Godot：4.7.2。",
    "macOS 版已確認可啟動，完整對局操作仍待後續實測。",
    "已知問題：進階教學目前缺少 8 組圖示與繁中說明圖片（共 16 項資源），將於後續版本補齊。",
    "Android 實機、Linux 玩家原生、真人完整對局與持續效能尚未完成實機驗收。"
  ]
},
{
  "version": "2026.11.15-R27",
  "date": "2026-11-15",
  "title": "R27",
  "changes": [
    "Windows／macOS／Linux／Android：2026.11.15-R27。",
    "BUILD／最低線上 BUILD：2026111501；protocol：34；Godot：4.7.2。",
    "macOS 原生、Android 實機、真人完整對局與持續效能尚未完成實機驗收。"
  ]
},
{
  "version": "2026.11.13-R26",
  "date": "2026-11-12",
  "title": "R26",
  "changes": [
    "Windows／macOS／Linux／Android：2026.11.13-R26。",
    "BUILD／最低線上 BUILD：2026111301；protocol：33；Godot：4.7.2。",
    "macOS 原生、Android 實機、真人完整對局與持續效能尚未完成實機驗收。"
  ]
},
{
  "version": "2026.11.11-R25",
  "date": "2026-11-12",
  "title": "R25",
  "changes": [
    "Windows／macOS／Linux／Android：2026.11.11-R25。",
    "BUILD／最低線上 BUILD：2026111101；protocol：33；Godot：4.7.2。",
    "macOS 原生、Android 實機、真人完整對局與持續效能尚未完成實機驗收。"
  ]
},
{
  "version": "2026.11.03-R24",
  "date": "2026-11-03",
  "title": "R24 Android：旅途離線單人版",
  "changes": [
    "本次先提供 R24 Android APK；僅供離線單人遊玩，正式連線對戰與伺服器爬塔暫不開放。Windows／macOS／Linux 與正式專服維持 R23，舊版連線更新資訊保留。",
    "收錄最新單人玩法、技能提示、戰鬥排版與已採用音效；狗頭人礦工普攻前自動磨刃。",
    "出發前先安裝 APK，連網按「開始」下載完本版素材並進入主選單，再確認離線練習能開始。同版本素材保留快取；首次下載仍需網路。沿用原安裝身分與更新簽章，無需先解除安裝。",
    "本版成品資源、核心／素材完整性、簽章及對齊檢查通過；Android 實機安裝／更新、首次遊戲內下載、觸控、GPU、音訊與持續效能尚未完成實機驗收，由下載後的手機實測確認。"
  ]
},
{
  "version": "2026.10.30-R23",
  "date": "2026-10-31",
  "title": "R23：六區試煉之塔與從者指令",
  "changes": [
    "Windows／macOS／Linux／Android 均提供 R23；Linux 已補齊，連線版本對齊正式專服。既有帳號、收藏、牌組與存檔保留。連線對戰請更新至 R23。",
    "試煉之塔三十層分成六區，每五層換一組場景：舊城石廊、盤根花園、熔火鍛爐、霜封聖所、星象書庫與雲頂王廳，各區有不同造景與遠景。",
    "塔內可點地面行走、走向守關者查看樓層詳情；改善障礙碰撞、角色遮擋與樓梯提示，減少動態設定會保留靜態場景。",
    "從者操作改為直式指令清單，攻擊、技能與取消更容易分辨；同步統一常用按鈕的視覺與操作回饋。",
    "修正新手教學提示與暗幕蓋住攻擊清單，取消後會恢復引導；改善小視窗魔力說明位置，教學勝利後可確認返回主選單。",
    "Windows 實際成品已驗證教學出牌、攻擊、換回合、勝利退出，以及第一層爬塔行走與入口操作。macOS 本版尚未實機驗證；Android 沿用原更新簽章，本版手機安裝、觸控與持續效能尚未驗證。真人完整連線、其餘五區成品爬塔與持續效能仍待驗。",
    "English: R23 introduces six tower environments, clearer servant commands and tutorial fixes. Windows tutorial play and floor-one controls were tested. Android now uses R23 with its original update signer; this APK's installation, touch and sustained performance remain untested, and native macOS testing remains pending. Online matches require R23. Linux now also uses R23 and passed fresh-download headless/virtual-window startup; physical GPU, input and full-match testing remain pending."
  ]
},
{
  "version": "2026.10.29-R22",
  "date": "2026-10-30",
  "title": "R22：技能冷卻與卡牌平衡",
  "changes": [
    "Windows／macOS 更新 R22；Linux／Android 保留原 R19 附件。既有帳號、收藏、牌組與存檔保留。",
    "連線對戰需要 R22：正式專服更新後，R21 以前與 Linux／Android 的 R19 只能離線遊玩。",
    "技能冷卻與「每次召喚限一次」：19 張低費／免費技能降費並改用冷卻或限一次；場上能力列顯示剩餘冷卻回合。",
    "卡牌平衡：多張小技能降費、獸人生命 3→4、蝙蝠移除技能、熔岩史萊姆改為分裂成 1/1 小熔岩史萊姆。",
    "命中音效依傷害分四級、從者登場音依費用分級；嘲諷巨盾與柔光狀態環重作，持續狀態與手機選單更易讀；手機預設拖曳出牌，教學後可選擇出牌方式。",
    "設定新增「覺醒（測試，離線新局）」，預設關閉，只在新開的本機熱座與內建 AI 對局啟用；已開啟匿名統計的遊客會匿名回報逐卡使用次數，用於調整平衡。",
    "兩平台完成嚴格核心／素材聯集與實際包資源檢查；macOS 實際成品完成 Metal 視窗啟動到主選單。Windows 原生啟動、完整真人對局與持續效能尚未驗收；macOS 為 ad-hoc 簽章，未 Apple 公證。",
    "English: R22 adds skill cooldowns and once-per-summon limits, rebalances several cards, tiers hit and summon sounds, refreshes status icons and improves mobile card play. Online matches require R22; Linux/Android stay on R19 for offline play."
  ]
},
{
  "version": "2026.10.29-R21",
  "date": "2026-10-29",
  "title": "R21：無名之境探索地圖與匿名旅者",
  "changes": [
    "Windows／macOS 更新 R21；Linux／Android 保留原 R19 附件。既有帳號、收藏、牌組與存檔保留。",
    "加入可本機走動的密林、地牢與迷宮；探索採較低的透視視角，前景遮住本機角色時會逐漸淡出。斗篷角色具四方向行走動畫，所有旅者匿名呈現。",
    "探索相遇接入既有卡牌決鬥，使用固定借用牌組；本模式不寫正式收藏、排位或獎勵。正式探索專服仍待部署，公共探索房間尚未開放；一般卡牌對戰服務維持原狀。",
    "修正多人探索同步封包大小，舊版會明確提示更新並釋放連線；結算期冠軍離開後，觀戰者仍能看到最後勝負。",
    "兩平台完成嚴格核心／素材聯集與實際包資源檢查。Windows 公開實際 ZIP 已通過空快取素材下載、雜湊驗證、掛載、ANGLE 主選單與正常退出，零錯誤／警告。",
    "本版 macOS 原生啟動、完整真人對局、聽感與持續效能尚未驗收；macOS 為 ad-hoc 簽章，未 Apple 公證。",
    "English: R21 adds local forest, dungeon and labyrinth exploration previews, four-direction cloaked travelers and card-duel encounters. The official exploration server is still pending deployment, so public exploration rooms are not open. Exploration uses borrowed decks without collection, ranking or reward updates. The public Windows build passed fresh content download, verification, mounting, ANGLE startup and clean exit; native macOS, human matches and sustained performance remain untested. Linux/Android stay on R19."
  ]
},
{
  "version": "2026.10.28-R20",
  "date": "2026-10-28",
  "title": "R20：柔和教學、戰鬥可讀性與新音效",
  "changes": [
    "Windows／macOS 更新 R20；Linux／Android 保留 R19 下載。",
    "新手教學改用柔和聚焦細框，改善拖曳提示；新增獨立震動強度與可複製的問題回報。",
    "補齊英文卡名、技能名與規則文字，減少攻血排版的重複計算，微調部分角色的出手規律。",
    "更新森林、洞窟、雪原等戰場的材質及光影，整合已審查的戰鬥與魔法音效。",
    "帳號、收藏、牌組與存檔保留；帳號牌組可供離線單人練習，雲端獎勵仍由正式服務判定。",
    "兩平台包內資源通過檢查；macOS 成品啟動、主選單與退出通過。Windows 原生、完整真人對局與持續效能未驗；macOS 未 Apple 公證。",
    "English: R20 improves guided practice, battle readability, English card wording, selected animation timing, arena presentation and reviewed audio. Windows/macOS are updated; Linux/Android remain on R19. Existing saves are retained. Native Windows and full human matches remain untested."
  ]
},
{
  "version": "2026.10.25-R19",
  "date": "2026-10-25",
  "title": "R19：NPC／爬塔、戰場遠景與戰鬥介面更新",
  "changes": [
    "爬塔新關卡依樓層配置不同階段的 AI 難度與出牌策略；單人難度同步接入新版配置。",
    "更新森林、洞窟與雪原遠景，修正戰鬥數值配色、三位數護盾與 Zzz 重疊。本輪完成的音效接線與圖鑑一併收錄；進一步音色優化留待下一版。",
    "收錄 17 類獨立攻擊／3D 特效與比較場景，保留原有效果及正式技能綁定；尚未綁定的比較效果不宣稱已全面啟用。",
    "Windows、macOS、Linux 與 Android 使用同版來源。既有帳號、收藏、牌組與存檔保留。",
    "先下載遊戲程式，再於遊戲內下載本版素材。同版本會保留快取，不需要每次重載。",
    "Android 沿用原簽章。上一版由開發者實機測過，本次 APK 尚未重跑手機安裝、觸控與持續效能；macOS／Linux 原生完整對局尚未驗收。",
    "既有帳號、收藏、牌組與已獲得的通關獎勵保留；版本綁定中的舊爬塔關卡可能需要放棄後重開。協定維持 28。",
    "English: R19 updates NPC/tower progression, arena vistas, battle UI and audio wiring. New optional VFX retain existing skill bindings. Further timbre tuning is deferred. Native macOS/Linux player and this APK device tests have not been repeated."
  ]
},
{
  "version": "2026.10.23-R18",
  "date": "2026-10-23",
  "title": "R18：發牌與戰鬥提示更新，Android 同步提供",
  "changes": [
    "改善發牌與回合切換的卡頓；桌面可選自動、60 或 120 FPS 上限，實際幀率依硬體與場景而定。",
    "加強嘲諷、後排保護光壁與法術目標亮邊；減少動態設定保留必要靜態提示。",
    "Windows、macOS、Linux 與 Android 使用同版來源。既有帳號、收藏、牌組與存檔保留。",
    "先下載遊戲程式，再於遊戲內下載本版素材。同版本會保留快取，不需要每次重載。",
    "Android 沿用原簽章。上一版由開發者實機測過，本次 APK 尚未重跑手機安裝、觸控與持續效能；macOS／Linux 原生完整對局尚未驗收。",
    "English: R18 improves hand presentation and battle feedback across desktop and Android. Frame-rate options are caps, not performance guarantees. Existing saves are retained. Native macOS/Linux and this APK device tests have not been repeated."
  ]
},
  {
    version: "2026.10.22-R17",
    date: "2026-10-22",
    title: "紙鴉牌 Deckmarch R17：macOS 熱修，其他平台暫停下載",
    changes: [
      R17_MACOS_SUMMARY.zh,
      "成品來源 47b1509d。macOS 採 ad-hoc 簽章，尚未 Apple 公證；R17 已另做原生啟動與首次下載驗收。",
      R17_MACOS_VALIDATION.zh,
      `English: ${R17_MACOS_SUMMARY.en} Artifact source: 47b1509d. macOS is ad-hoc signed, not Apple-notarized. R17 has its own native startup and first-download verification. ${R17_MACOS_VALIDATION.en}`,
    ],
  },
  {
    version: "2026.10.19-R15",
    date: "2026-10-20",
    title: "紙鴉牌 Deckmarch R15：進遊戲後下載素材，新手教學更新",
    changes: [
      "下載檔改成較小的遊戲程式。開啟後按「開始」下載美術與音效，等候時可閱讀內建說明書；下載完成的同版本素材會保留快取。",
      "新手教學分段帶你練習換牌、看牌、站位與攻擊，完成後提供起始 60 張牌組。進階規則可稍後再看。",
      "整理收藏與組牌列表的載入及捲動操作，修正抽卡切換下一包或關閉時的問題；加入英雄表情。",
      "多人伺服器已同步本版，請更新後再進入正式大廳；既有帳號、收藏、牌組與存檔保留。",
      `${R15_VALIDATION.zh} macOS 尚未 Apple 公證；Android 仍等待實機驗收，暫不提供下載。`,
      `English: ${R15_SUMMARY.en} Completing the tutorial provides a starter 60-card deck. The multiplayer server is updated; update your game before joining the official lobby. Existing accounts, collections, decks and saves are retained. ${R15_VALIDATION.en} macOS is not Apple-notarized. Android remains unavailable pending device testing.`,
    ],
  },
  {
    "version": "2026.10.19-R14",
    "date": "2026-10-19",
    "title": "紙鴉牌 · Deckmarch R14：主題撕包、玩家成長與三種對戰",
    "changes": [
      "紙鴉牌 · Deckmarch R14：加入輕鬆、天梯與奪牌模式、玩家成長與免費金幣獎勵；更新卡包商店、滑動撕包、九款主題包美術與逐張機率，第五張至少稀有（卡池耗盡時依三張保護回退）。加入投降提示，改善戰場光影及角色接地，修正退出時的音訊資源回收。保留既有帳號、收藏、牌組、存檔、資源加密與授權附件。正式多人最低 BUILD 2026101901、protocol 25，雙方需同步更新。",
      "九款主題包使用各自封面，切換與撕包沿用同一素材；光線隨包內最高稀有度由白光漸變。逐張機率與第五張保底規則可在詳情查看；三張持有保護與舊收據保留。",
      "新增免費金幣、每週獎勵、起始牌組與賽季稱號。正式對戰的獎勵與排名由伺服器結算；本版沒有開放真實付款。",
      "正式資料庫與遊戲主機已更新；protocol 25 與最低 BUILD 2026101901 同步生效，舊版需更新後進入正式大廳。",
      "三平台各通過 347 項封裝資源檢查，資源與授權稽核通過；測試包含實際音效播放與正常清理，沒有引擎錯誤或退出警告。已更新正式資料庫與專用伺服器，公開大廳連線檢查通過。各平台原生桌面完整試玩、朋友電腦與兩位真人完整外網對局仍待驗收。",
      "Android APK 維持停用，等待 Samsung Galaxy S24 FE 實機驗收；本版不發布 APK，也不提供舊 R9 備援。",
      "English summary: Deckmarch R14 adds Casual, Ranked and Ante modes, progression and free Gold rewards; refreshes the pack storefront, swipe-to-tear effects, nine themed wrappers and per-card odds. Every fifth card is Rare or better, with a three-copy-protection fallback when that pool is exhausted. It adds surrender feedback, improves arena lighting and character grounding, and fixes audio-resource shutdown. Existing accounts, collections, decks, saves, encryption and legal notices are retained. Official multiplayer requires BUILD 2026101901 and protocol 25; both players must update.",
      "Validation scope: Each platform passed 347 packed-resource checks and resource/legal audits, including audible playback and clean shutdown with no engine errors or exit warnings. Production database and dedicated-server updates and public-lobby connectivity checks passed. Full native desktop playthroughs, friend PCs and complete two-human Internet matches remain untested."
    ]
  },
  {
    version: "2026.10.17-R13",
    date: "2026-10-17",
    title: "紙鴉牌 · Deckmarch R13：起手換牌、煉金支援區與連線修正",
    changes: [
      "雙方可在第一回合前換掉 0–5 張起手牌一次，或全部保留；先從剩餘牌庫補牌，再把換出的牌洗回。PvE 不限時，PvP 有獨立 30 秒選牌時間，逾時保留未確認者的手牌；雙方確認後才開始第一回合。引導練習保留固定手牌。",
      "煉金鍋爐改放在獨立支援區，每側最多一個，不占前後排從者格，也不替英雄或後排擋路。滿場仍可設置；鍋爐不會被當作從者攻擊、傷害、消滅或召還，原有材料配方保留。",
      "棄牌回魔改為費用的一半向上取整：1／3／5 費牌分別獲得 1／2／3 點暫時魔力，偶數費收益不變；仍保留下一個自己的回合不能再用的冷卻。",
      "修正多人對局載入時，起手換牌在連線未就緒前查詢主機身分造成的引擎錯誤。現在會先確認連線已建立；未就緒時略過主機判定與區網換牌同步。",
      "修正部分 3D 素材失效的材質引用與匯入警告，保留模型幾何與貼圖內容。正式多人最低 BUILD 提升至 2026101701，protocol 更新為 19；雙方玩家與伺服器須同步更新，不重設既有玩家資料。",
      "三個桌面 ZIP 通過封裝資源與授權檢查。完整解壓後的實際 Windows EXE 通過無畫面與一般視窗啟動，正常結束且沒有引擎錯誤或警告，另記錄主選單第一幀。Windows 版面以相同資源的驗收工具通過不同視窗尺寸檢查並目視確認，未另擷取實際 EXE 畫面。macOS／Linux 原生啟動、朋友電腦與完整真人外網對局仍待驗收。macOS 13+ 採 ad-hoc 簽章，尚未 Apple 公證；Linux 需 glibc 2.39+。",
      "Android 公開下載維持停用，等待 Samsung Galaxy S24 FE 實機驗收；不提供舊 R9 APK 備援。",
      `English summary: ${R13_SUMMARY.en}`,
      "Validation scope: the three desktop ZIPs passed packed-resource and legal-notice checks. The fully extracted Windows EXE passed headless and normal-window startup, exited normally with no engine errors or warnings, and recorded the first main-menu frame. Its menu layout was visually checked using a QA runtime with matching packed resources, which also passed viewport checks; no actual EXE screenshot was captured. Native macOS/Linux startup, friend PCs and full two-human Internet matches remain untested. macOS 13+ is ad-hoc signed, not Apple-notarized; Linux requires glibc 2.39+. Android downloads remain disabled pending Samsung Galaxy S24 FE device testing, with no older R9 APK fallback.",
    ],
  },
  {
    "version": "2026.10.16-R12",
    "date": "2026-10-16",
    "title": "紙鴉牌：介面更新與卡圖記憶體優化",
    "changes": [
      "正式採用「紙鴉牌 Deckmarch」名稱與紙鴉圖示；既有帳號、收藏、牌組與存檔位置保留。",
      "卡圖改為顯示時載入，圖鑑與組牌頁捲出畫面或關閉時釋放；原始卡圖解析度與品質不變。",
      "Apple M4／macOS／Metal 本機量測：首次載入全卡目錄由 5.85–6.06 秒降至 0.15–0.22 秒；同階段 GPU 貼圖記憶體由 1,585.1 MiB 降至 53.6 MiB。這是特定載入階段的量測，Linux／Android 實機效能仍待驗證。",
      "整理戰鬥指令、卡牌選取、合法目標提示、詳情閱讀與不同螢幕比例的版面。教學加入柔和金色呼吸光環、水波紋與指針，支援減少動態。",
      "整合離線 AI 連招判斷與明確遠程射擊規則；弓箭手「多重射擊」與青林獵手「淬毒箭」的技能說明、目標規則及費用同步更新。",
      "正式多人最低 BUILD 提升為 R12（2026101601），舊桌面版需更新；本次成品協定維持 16，不重設玩家資料。",
      "公開 Windows／macOS／Linux 桌面玩家 ZIP；保留資源加密、原作者署名與完整素材授權，補齊新版中文字型授權。Windows／Linux 桌面原生啟動、朋友電腦與完整真人外網對局仍待驗收。",
      "macOS 13+ 通用版採 ad-hoc 簽章，尚未 Apple 公證；Linux x86_64 需要 glibc 2.39+，例如 Ubuntu 24.04。Android APK 下載維持停用，等待 Samsung Galaxy S24 FE 實機驗收，不提供舊 R9 APK 備援。"
    ]
  },
  {
    version: "2026.10.15-R11",
    date: "2026-10-16",
    title: "像素傷害浮字、遠程技能與地形貼圖修補",
    changes: [
      "傷害改為原創像素數字、暖黃色與深色外框，依序短暫放大、停留閱讀與淡出（pop／read／fade）；治療、護盾保留各自顏色。擁擠時局部縮短移動，避免遮住生命數值與 HUD 操作按鈕。",
      "巫師「火球術」、術士「靈魂吸取」、邪眼魔「精神衝擊」、蛙人薩滿「寒潭水彈」、暮色術士「暮焰」標示為遠程法術，不受目標反擊；傷害與費用不變，仍需魔力、與普攻共用一次行動，並遵守召喚暈眩、原有目標限制與反制規則。",
      "上述遠程法術仍是從者技能，不算打出秘術（Arcana），也不計入連奏（Spell Combo）；普通攻擊與其他強化攻擊維持原有反擊規則。卡文、詞典、牌組詳情與雙語教學同步更新。",
      "印衛守望者「補築結界」的 UI 費用說明由 1 改為 2 魔力，與實際扣費一致。",
      "補齊洞窟與冰原場景漏打包的六張法線貼圖，修正進入對局時的資源載入錯誤。",
      "正式多人最低 BUILD 提升為 R11（2026101502），舊桌面版需先更新；協定維持 16，保留原有帳號、收藏、牌組與玩家資料。",
      "本輪公開 Windows／macOS／Linux 三個桌面玩家 ZIP。Windows 最終 ZIP 解壓 EXE 已在本機通過一般視窗與無畫面啟動檢查，主選單已目視確認；macOS／Linux 原生啟動、朋友電腦與完整真人外網對局仍未驗收。",
      "macOS 13.0 以上通用版採 ad-hoc 簽章，尚未 Apple 公證；Linux x86_64 需要 glibc 2.39 以上，例如 Ubuntu 24.04。Android 等待 Samsung Galaxy S24 FE 真人實機驗收，本版不公開 APK，也不提供舊 R9 APK 備援。",
      "保留 R10 的卡牌更新、手牌與技能提示、Windows 相容模式及診斷工具、可關閉的匿名統計；桌面版保留選擇性資源加密與授權附件，玩家包不包含專用伺服器程式。",
    ],
  },
  {
    version: "2026.10.15-R10",
    date: "2026-10-15",
    title: "王牌戰線 Deckmarch：新版介面與引導練習",
    changes: [
      "正式更名為「王牌戰線 Deckmarch」。顯示名稱更新；既有帳號、收藏、牌組、玩家資料位置、官方網址與 TwilightCodex 附件前綴保留相容性。",
      "重新整理主選單與對戰 HUD，使用新的像素風介面插畫與統一卡背；保留原有 HD-2D 英雄，讓魔力資訊與主要操作更清楚。",
      "新增引導練習，先練召喚、結束回合與攻擊，再進入開包和組牌。練習借牌不寫入收藏，也不計正式勝利；一般對局仍要求合法持有的六十張牌組。",
      "新手 150 張額度以每包五張顯示為 30 包，保留舊玩家零散剩額；新增玩家信箱與卡包券禮物領取流程，重試不重複入帳。",
      "開包揭曉與閱讀分開；批次聚焦整份結果的最高稀有度一次，可略過並尊重減少動態。同步調整卡牌費用、數值、技能描述與稀有度。",
      "本輪公開 Windows／macOS／Linux 三個桌面玩家包。三平台各通過 1183 項封裝資源檢查與完整 ZIP 解壓核對；macOS／Linux 原生啟動、朋友電腦與完整真人外網對局未驗收。",
      "Android 先保留測試包，等待 Samsung Galaxy S24 FE 實機安裝、啟動與對戰驗收，不提供舊 R9 APK 備援。",
      "保留選擇性資源加密、25 份完整授權與著作權附件、匿名遊玩統計（可關閉）；協定維持 16、線上最低 BUILD 維持 2026101402。",
    ],
  },
  {
    version: "2026.10.14-R9",
    date: "2026-10-15",
    title: "四平台玩家包與啟動相容性",
    changes: [
      "Windows／macOS 同步更新，新增 Linux 桌面玩家 ZIP 與 Android arm64 預覽 APK。四平台共用 R9，iPhone 尚未提供安裝版本。",
      "Windows 預設使用 Compatibility＋ANGLE。最終 ZIP 解壓後的 EXE 已在本機通過一般視窗與無畫面啟動檢查，記錄主選單第一幀；朋友電腦與完整真人外網對局仍未驗收。",
      "Linux 版需要 x86_64、glibc 2.39 以上（例如 Ubuntu 24.04 以上）；macOS 版需要 13.0 以上，Universal、ad-hoc 簽章且未 Apple 公證。兩者本輪均未做原生啟動驗收。",
      "Android 預覽版提供已簽署 arm64 APK，支援基準為 Android 9 以上；manifest 最低 API 24、target API 36。長按卡牌 0.5 秒可查看說明，實機安裝、啟動與觸控仍未驗收，本次不承諾支援 Android 7／8。",
      "Android 已知匯出圖示資源警告保留，profile 初始化可能略過，實際影響尚待實機驗證；不把靜態封裝與簽章檢查當作實機驗收。",
      "四平台各通過 332 項封裝資源檢查；保留選擇性資源加密、原作者署名、25 份授權與著作權附件及匿名遊玩統計（可關閉），排除伺服器程式與開發來源。加密提高直接解包門檻，不能保證無法逆向。",
      "協定維持 16、正式連線最低版號維持 R7（2026101402），不重設收藏、牌組或正式玩家資料。",
    ],
  },
  {
    version: "2026.10.14-R8",
    date: "2026-10-14",
    title: "玩家包保護與連線安全",
    changes: [
      "Windows／macOS 玩家包加入選擇性 PCK 加密，保護專案程式、卡牌資料與核對過的生成素材；第三方、開放授權與待釐清素材保留可讀。加密提高直接解包門檻，不能保證無法逆向。",
      "保留原作者署名、第三方授權與著作權聲明；排除伺服器程式、開發原稿、製作紀錄與金鑰。舊 R6／R7 未加密公開附件暫時收回並保留為草稿；更新檔只提供玩家包。",
      "伺服器增加行動限速、受限快照回覆與未握手連線回收；修正極大非法序號阻斷後續正常操作。協定維持 16、正式連線最低版號維持 R7，舊玩家可取得 R8 更新提醒。",
      "兩平台各通過 327 項加密成品資源與主選單背景檢查；macOS 實際執行檔無畫面啟動及簽章核對通過。Windows 原生系統與有畫面的真人對局仍待實測。macOS 需 13.0 以上，尚未 Apple 公證。",
    ],
  },
  {
    version: "2026.10.14-R7",
    date: "2026-10-14",
    title: "線上對戰統一玩家版本",
    changes: [
      "正式伺服器在大廳及對局入座檢查最低玩家版號，現在連線需 R7（BUILD 2026101402）以上；過舊或沒有版號的玩家會收到更新提示。連線協定維持 16。",
      "R6 主選單會取得新版通知；更早版本請從官網重新下載。完整解壓縮後啟動，既有帳號、本機收藏及牌組保留。",
      "Windows／macOS 玩家包各通過 326 項成品資源檢查；已使用兩平台成品驗證新版允許、舊 R6 拒絕的連線流程。macOS 簽章驗證通過；Windows 原生系統與新版真人完整對局仍待實測。",
      "延用玩家包資源白名單，排除專用伺服器腳本、未採用卡圖與開發原稿；伺服器封裝僅經私人管道部署。本輪尚未加入 PCK 加密。",
    ],
  },
  {
    version: "2026.10.14-R6",
    date: "2026-10-14",
    title: "更新提醒與玩家包隔離",
    changes: [
      "Windows／macOS 玩家包同步更新。移除專用伺服器程式、未採用卡圖、開發原稿與製作紀錄；公開版本附件不再提供伺服器部署包。",
      "主選單會背景檢查新版，並提供官方下載入口；最低版號或協定要求更新時，先更新再進行正式連線。離線練習與本機收藏、牌組保留。舊版需要先手動更新這一次。",
      "兩平台成品各通過 325 項資源與主選單檢查；macOS 簽章驗證通過。Windows 原生系統啟動及新版真人對局仍待測試。",
      "下載包加入著作權聲明、第三方授權與 Windows 相容啟動／診斷工具。連線協定保持 16；本輪尚未加入 PCK 加密。",
    ],
  },
  {
    version: "2026.10.13-R5",
    date: "2026-10-13",
    title: "Windows／macOS 同步，替身隱藏不洩漏",
    changes: [
      "Windows 與 macOS 試玩 ZIP 同步提供；macOS 同一份包支援 Intel 與 Apple Silicon。正式線上伺服器已更新為協定 16，舊 R5 包無法連線，雙方請一起下載本輪新包。",
      "112 張遊戲卡圖以冰霜女巫統一像素表現，並對照原 sprite 保留角色辨識。官網卡圖預覽同步更新，既有場景截圖保留原擷取版本。",
      "霧幕替身被擊破後，原宿主隱藏回位；擁有者看見半透明宿主，對手看不見。揭示／保留詢問、防守伏印提示與私密紀錄只給擁有者。",
      "先手改為隨機決定，後手取得一次性後援；自然抽牌時若空手則抽兩張。雙方可見的像素 3D 骰子與 PvP 回合倒數保留。",
      "遊戲內版本標籤沿用 2026.10.11-R5，請以下載檔名中的 20261013 識別新版。成品資源、封裝 ENet 與正式外網大廳測試通過；兩個正式帳號的真人完整對局仍待實測。",
    ],
  },
  {
    version: "2026.10.11-R5",
    date: "2026-10-11",
    title: "先組自己的六十張，選牌就看效果",
    changes: [
      "150 次免費新手抽卡可分批領取；保存並選用合法持有的六十張牌組即可對戰，每卡最多三張，不必抽完額度。一般卡包仍於新手額度歸零後開放。",
      "組牌畫面加入固定效果區，懸停、聚焦或選取即可閱讀完整卡牌效果。選取牌組卡牌先查看效果，另用「移除一張」或 Delete 移除。",
      "本機訪客可瀏覽正式大廳；需要登入時會顯示原因與電子郵件登入入口。登入、收藏同步、待確認抽卡與合法牌組分別提示，不用猜開房按鈕為何停用。",
      "擲骰改用六面像素風 3D 骰子，演出翻滾、彈跳與停穩，呈現原始與最終點數及最終六點爆擊；減少動態時直接顯示停穩結果。",
      "下載包收錄 109 張重繪卡圖，更新從者、種族與法術場景；網站既有卡圖與截圖仍標示原匯入版本。",
      "PvE 回合不限時；連線真人 PvP 每回合 100 秒，最後 15 秒倒數。逾時停止接受新操作，現有效果結算完成後自動結束回合；選擇視窗自開啟起有 20 秒，逾時採用預設選項。",
      "連線協定更新為 14，兩位玩家與伺服器都需使用相容版本。下載包與正式部署狀態以下載區為準。",
    ],
  },
  {
    version: "2026.10.11-R4",
    date: "2026-10-11",
    title: "雙人大廳：看見玩家，也看見房間",
    changes: [
      "線上大廳顯示目前連線玩家數，包含大廳與對戰中的玩家；同一玩家不重複計算。",
      "公開等待房會隨建立、加入與離開更新，列出房間名稱及 1／2、2／2 人數，滿房不能加入。",
      "建立房間後仍可看見其他公開房；先離開自己的房間，才能加入另一房。私人房只透過房碼加入，不出現在公開列表。",
      "優先完成兩人對戰流程，雙方準備完成才開局；本版未新增觀戰功能。",
      "連線協定更新為 13，請兩位玩家都更新 Windows 版，再連線至新版伺服器。",
    ],
  },
  {
    version: "2026.10.11-R3",
    date: "2026-10-11",
    title: "暮色秘典：種族結界與自己的六十張",
    changes: [
      "正式名稱更新為《暮色秘典 Twilight Codex》，卡池擴充為 244 種正式卡與 21 種衍生物或形態。",
      "加入第六種卡型「結界 / Domain」；每側最多一張，依種族與卡文持續支援戰場。",
      "R3 當時的新玩家需先完成 150 次新手抽卡，再用持有卡自組合法六十張並選用；此門檻已於 R5 移除，19 副內部預組仍只供 AI 使用。",
      "正式真人 PvP 正常勝出後可選敗者起始牌組一張，勝者 +1、敗者 −1；滿三張不可領，有待領戰利品需先處理。",
      "連線協定更新為 12；Windows ZIP 已公開下載並確認解壓啟動，線上版本與兩人實測另行驗收。",
    ],
  },
  {
    version: "開發更新",
    date: "2026-10-09",
    title: "四路戰場與戰鬥操作",
    changes: [
      "戰場改為四條路線，每側前後排各四格；普通攻擊可跨路指定敵方前排。",
      "同欄活前排保護後排；前排離場後，後排立即恢復可被攻擊。",
      "更新攻擊與生命圖示、種族標示、合法目標提示及召喚暈眩顯示。",
      "自然魔力上限維持十點，回收手牌取得的暫時魔力可以超過上限。",
    ],
  },
  {
    version: "開發更新",
    date: "2026-10-09",
    title: "收藏與自組牌組的基礎功能",
    changes: [
      "訪客練習收藏、卡牌篩選、費用曲線、牌組草稿與保存，支援每副六十張、同名最多三張。",
      "開包支援一包與批次揭曉；本機訪客進度與帳號收藏分開處理。",
      "此為當時的開發紀錄；現行新手抽卡、玩家組牌與卡池內容，以本頁最新版本說明為準。",
    ],
  },
  {
    version: "開發更新",
    date: "2026-10-08",
    title: "死靈卡池與試玩體驗",
    changes: [
      "擴充死靈流派，涵蓋復活、送墓、放逐與骨盾。",
      "提供遊戲內圖解教學、召喚物與效果說明、墓地及戰鬥紀錄。",
      "支援繁體中文與英文、音量與畫質設定、UI 比例及減少動態。",
    ],
  },
];
