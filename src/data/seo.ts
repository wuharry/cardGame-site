import type { Metadata } from "next";
import { ARENAS, GAME_FACTS } from "./game";
import { BUILDS, downloadUrl } from "./releases";
import { mediaUrl } from "./media";

// Deployment aliases must not become canonical URLs. SITE_URL may change when
// the site moves to its own domain; previews still refer to production.
export const SITE_ORIGIN = new URL(process.env.SITE_URL ?? "https://twilight-codex.vercel.app").origin;
export const SITE_NAME = `${GAME_FACTS.nameZh} ${GAME_FACTS.nameEn}`;
export const HOME_TITLE = `${SITE_NAME} — 四路前後排的回合制卡牌對戰`;
const platforms = BUILDS.filter((build) => downloadUrl(build)).map((build) => build.platform);
export const HOME_DESCRIPTION = `${SITE_NAME}：2DHD 回合制卡牌對戰遊戲，結合四路前後排站位與六種卡牌類型，收錄 ${GAME_FACTS.cards} 種可收藏卡牌。自由編組 45 張牌組，單人挑戰電腦或與好友連線對戰。${platforms.length ? `提供 ${platforms.join("／")} 免費試玩下載。` : "目前下載暫停，請查看各平台狀態與更新進度。"}`;

const SHARE_IMAGE = "/og/home.jpg?v=b0b895c37f26";

export const PUBLIC_PATHS = ["/", "/guide", "/news", "/credits", "/install/android", "/privacy", "/account/register", "/account/delete"] as const;
export const siteUrl = (path: string) => new URL(path, `${SITE_ORIGIN}/`).href;

export function pageMetadata(path: string, title: string, description: string): Metadata {
  const fullTitle = path === "/" ? title : `${title} — ${SITE_NAME}`;
  // 1200×630 JPG：部分聊天與論壇的連結預覽不讀 WebP。換圖時一併更新 v（檔案 SHA-256 前 12 碼）。
  const image = siteUrl(SHARE_IMAGE);
  return {
    title: path === "/" ? { absolute: title } : title,
    description,
    alternates: { canonical: siteUrl(path) },
    openGraph: {
      title: fullTitle, description, url: siteUrl(path), siteName: SITE_NAME,
      type: "website", locale: "zh_TW",
      images: [{ url: image, width: 1200, height: 630, type: "image/jpeg", alt: "紙鴉牌遊戲畫面" }],
    },
    twitter: { card: "summary_large_image", title: fullTitle, description, images: [image] },
  };
}

export function homeStructuredData() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "WebSite", "@id": siteUrl("/#website"), name: SITE_NAME,
        alternateName: [GAME_FACTS.nameEn, GAME_FACTS.nameZh], url: siteUrl("/"), inLanguage: "zh-Hant-TW" },
      { "@type": "VideoGame", "@id": siteUrl("/#game"), name: GAME_FACTS.nameZh,
        alternateName: GAME_FACTS.nameEn, url: siteUrl("/"), description: HOME_DESCRIPTION,
        image: siteUrl(mediaUrl("/media/screens/hero-battlefield.webp")),
        genre: ["回合制策略", "卡牌對戰"], gamePlatform: platforms, inLanguage: ["zh-Hant", "en"],
        // Only facts already stated on the page; no price, rating or review markup.
        applicationCategory: "Game", softwareVersion: BUILDS.filter((build) => downloadUrl(build)).map((build) => `${build.platform} ${build.version}`).join(", "),
        playMode: ["SinglePlayer", "MultiPlayer"],
        ...(platforms.length ? { operatingSystem: platforms.join(", ") } : {}),
        screenshot: ARENAS.map((arena) => siteUrl(mediaUrl(arena.image))),
      },
    ],
  };
}
