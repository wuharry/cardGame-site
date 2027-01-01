import Image from "next/image";
import Link from "next/link";
import { BUILDS, buildStatusText, downloadUrl } from "@/data/releases";
import { GAME_FACTS } from "@/data/game";
import { mediaDimensions, mediaUrl } from "@/data/media";
import { DownloadLink } from "@/components/download-link";
import { DownloadShine } from "@/components/download-shine";
import { ArrowRelay } from "@/components/arrow-relay";
import { HeroVideo } from "@/components/hero-video";

/** 短片內容描述（scripts/capture-hero-video.gd 的實際動作順序改了要一起改）。 */
const HERO_VIDEO_LABEL = "紙鴉牌實機對戰短片：森林場景，把槍兵從手牌拖上場、衝鋒擊倒對面的弓箭手；劍士接著攻擊，翻開對手蓋著的血棘伏陣而倒下";

export function EntryScreen() {
  const available = BUILDS.filter((build) => downloadUrl(build));
  const paused = BUILDS.find((build) => build.status === "suspended");
  return (
    <section className="codex-hero" aria-labelledby="hero-title">
      <Image src={mediaUrl("/media/screens/town.webp")} alt="" fill quality={35} loading="eager" fetchPriority="high" sizes="100vw" className="hero-backdrop" />
      <div className="hero-shade" />
      <div className="hero-inner">
        <div className="hero-copy">
          <p className="overline"><span className="status-dot" /> 獨立開發・{available.length ? "免費試玩中" : "下載暫停"}</p>
          <p className="hero-english">DECKMARCH</p>
          <h1 id="hero-title">紙鴉牌</h1>
          <div className="hero-rule" aria-hidden="true"><span>✦</span></div>
          <h2>有前後排站位與回合外反制的<br />1 對 1 卡牌對戰遊戲</h2>
          <p className="hero-description">幫從者穿裝備、在牠底下蓋陷阱、放結界改場地。<br className="desktop-break" />先打電腦，再跟朋友連線。</p>
          <div className="hero-actions">
            {available.length ? <DownloadLink className="codex-button download-shine-button">下載試玩 <span aria-hidden="true">↓</span><DownloadShine /></DownloadLink>
              : <button type="button" disabled className="codex-button">{paused ? buildStatusText(paused) : "版本準備中"}</button>}
            <Link href="#about" className="codex-button ghost arrow-relay-link">遊戲介紹 <ArrowRelay arrow="↘" /></Link>
          </div>
          {!available.length && paused && <p lang="en" className="hero-platforms">{buildStatusText(paused, "en")}</p>}
          <p className="hero-platforms">{available.map((build) => build.platform).join(" / ") || "各平台暫停下載"}<span>免費試玩 · 回合制卡牌對戰</span></p>
        </div>
        <div className="hero-showcase">
          <div className="hero-showcase-heading"><span className="overline">2DHD TCG</span></div>
          <div className="hero-game-preview">
            <HeroVideo poster={mediaUrl("/media/video/hero-battle-poster.webp")} {...mediaDimensions("/media/video/hero-battle-poster.webp")}
              webm={mediaUrl("/media/video/hero-battle.webm")} mp4={mediaUrl("/media/video/hero-battle.mp4")}
              label={HERO_VIDEO_LABEL} sizes="(max-width: 700px) calc(100vw - 40px), (max-width: 1400px) 54vw, 720px" />
            <a href="#arenas" aria-label="查看最新遊戲畫面">查看畫面 <span aria-hidden="true">↗</span></a>
          </div>
          <div className="hero-art-strip" aria-label="代表卡牌：樹靈守衛、死靈法師、冰霜女巫">
          {[
            { art: "treant_guardian", name: "樹靈守衛" },
            { art: "necromancer", name: "死靈法師" },
            { art: "frost_witch", name: "冰霜女巫" },
          ].map((card) => (
            <figure key={card.art}>
              <div><Image src={mediaUrl(`/media/cards/${card.art}.webp`)} alt="" fill sizes="(max-width: 700px) 28vw, 220px" loading="lazy" fetchPriority="low" /></div>
              <figcaption>{card.name}</figcaption>
            </figure>
          ))}
          </div>
        </div>
      </div>
      <div className="world-facts">
        <div><span>8 格槽位<small>前後兩排站位配置</small></span></div>
        <div><span>職業流派<small>死靈・鍊金・占星・幻術・骰術</small></span></div>
        <div><span>{GAME_FACTS.cards} 張卡牌<small>構築自己的四十五張</small></span></div>
        <div><span>6 種卡牌類型<small>從者・秘術・瞬咒・靈裝・陷阱・結界</small></span></div>
        <div><span>多種不同場景<small>像素角色與立體地形</small></span></div>
      </div>
    </section>
  );
}
