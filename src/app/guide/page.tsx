import { pageMetadata } from "@/data/seo";
import { STARTER_KIT } from "@/data/install-help";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { TurnFlow } from "@/components/turn-flow";
import { LaneDoctrine } from "@/components/lane-doctrine";
import { CardTypeShowcase } from "@/components/card-types";
import { SystemsPanel } from "@/components/systems-panel";
import { CollectionPanel } from "@/components/collection-panel";
import { GameModes } from "@/components/game-modes";
import { SiteFooter } from "@/components/site-footer";

export const metadata = pageMetadata("/guide", "新手指南", "透過互動圖解快速瀏覽紙鴉牌的前後排站位、六種卡牌類型、回合資源與 45 張牌組規則。");

const CHAPTERS = [
  { href: "flow", label: "回合流程" },
  { href: "lanes", label: "前後排盤面" },
  { href: "cards", label: "卡牌類型" },
  { href: "systems", label: "行動與資源" },
  { href: "collection", label: "組牌與收藏" },
  { href: "modes", label: "遊玩模式" },
];

export default function GuidePage() {
  return (
    <>
      <SiteHeader />
      <main id="main-content">
        <header className="subpage-heading content-width">
          <p className="overline">GAME GUIDE</p>
          <h1>遊戲系統圖解</h1>
          <p>完整操作可直接體驗主選單的「新手教學」（完成後領取 {STARTER_KIT.cards}與配好的 {STARTER_KIT.deck}），或於遊戲下載素材時閱讀內建的八章圖解說明書。</p>
          <nav aria-label="指南章節">
            {CHAPTERS.map((item) => (
              <a key={item.href} href={`#${item.href}`}>{item.label} ↓</a>
            ))}
          </nav>
          <Link className="text-link" href="/#download">前往下載試玩 →</Link>
        </header>
        <TurnFlow />
        <LaneDoctrine />
        <CardTypeShowcase />
        <SystemsPanel />
        <CollectionPanel />
        <GameModes />
      </main>
      <SiteFooter />
    </>
  );
}
