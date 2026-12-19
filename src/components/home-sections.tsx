import Image from "next/image";
import Link from "next/link";
import { GAME_MODES } from "@/data/game";
import { STARTER_KIT } from "@/data/install-help";
import { mediaUrl } from "@/data/media";
import { BUILDS, RELEASE_NOTES, buildStatusText, newsSummary } from "@/data/releases";
import { FEEDBACK_URL } from "@/data/site";
import { ContactEmail } from "@/components/contact-email";
import { ScreenshotViewer } from "@/components/screenshot-viewer";
import { ArrowRelay } from "@/components/arrow-relay";

const NEWS_SCREENS = [
  "/media/screens/arena-caverns.webp",
  "/media/screens/arena-forest.webp",
  "/media/screens/arena-frostlands.webp",
] as const;

export function LatestNews() {
  const paused = BUILDS.find((build) => build.status === "suspended");
  const updates = RELEASE_NOTES.slice(0, paused ? 2 : 3).map((note, index) => ({
    tag: "版本更新",
    date: note.date,
    title: `${note.version} 版本更新`,
    text: newsSummary(note),
    href: index === 0 ? "/news" : "/news#changelog",
    image: NEWS_SCREENS[index % NEWS_SCREENS.length],
  }));
  const items = paused
    ? [
        updates[0],
        {
          tag: "重要公告",
          date: paused.hotfix?.since ?? paused.updated,
          title: buildStatusText(paused),
          text: paused.hotfix?.note ?? `${paused.platform} 暫停下載，修正完成後再開放。`,
          textEn: paused.hotfix?.noteEn ?? buildStatusText(paused, "en"),
          href: "#download",
          image: "/media/screens/arena-frostlands.webp",
        },
        ...updates.slice(1),
      ]
    : updates;
  return (
    <section id="news" className="news-section section-space">
      <div className="content-width">
        <header id="changelog" className="section-heading"><div><p className="overline">NEWS</p><h2>最新消息</h2></div><Link className="text-link arrow-relay-link" href="/news" prefetch={false}>所有更新 <ArrowRelay arrow="↗" /></Link></header>
        <div className="news-grid">{items.map((item) => <Link href={item.href} prefetch={false} className="news-item" key={`${item.date}-${item.title}`}>
          <div className="news-image"><Image src={mediaUrl(item.image)} alt="" fill sizes="(max-width: 700px) calc(100vw - 40px), (max-width: 1000px) calc((100vw - 124px) / 3), (max-width: 1296px) calc((100vw - 156px) / 3), 380px" /><span className="news-arrow" aria-hidden="true">↗</span></div>
          <div className="news-meta"><span>{item.tag}</span>{item.date && <time dateTime={item.date}>{item.date.replaceAll("-", ".")}</time>}</div>
          <h3>{item.title}</h3><p>{item.text}</p>{"textEn" in item && <p lang="en">{item.textEn}</p>}
        </Link>)}</div>
      </div>
    </section>
  );
}

export function GameIntroduction() {
  return (
    <section id="about" className="intro-section section-space">
      <div className="content-width">
        <header id="flow" className="section-heading centered">
          <p className="overline">GAMEPLAY</p>
          <h2><span className="inline-block">蓋一張牌，</span><span className="inline-block">等對手自己打過來</span></h2>
          <p>想做出經典卡牌對決那種先佈局騙招、等對手打過來再翻牌反殺的過癮感。</p>
        </header>
        <div id="lanes" className="battle-feature">
          <figure className="battle-image"><div className="battle-screenshot"><ScreenshotViewer source="/media/screens/hero-battlefield.webp" alt="紙鴉牌對戰畫面：森林場景，雙方從者分前後排站位，下方是六張手牌"
            caption="遊戲畫面" sizes="(max-width: 1000px) calc(100vw - 40px), 650px" /></div></figure>
          <div className="battle-copy">
            <span className="chapter-number" aria-hidden="true">01</span>
            <p className="overline">POSITIONING</p>
            <h3>站位會影響布局，<br />跟出哪張牌一樣重要</h3>
            <p>前排還在，同一路的後排就不會被普攻點到。攻擊也不用打正前方，第 1 路的騎士可以直接去打第 3 路的石像鬼哨兵。</p>
            <Link className="text-link arrow-relay-link" href="/guide#lanes" prefetch={false}>查看盤面圖解 <ArrowRelay /></Link>
          </div>
        </div>
        <div className="tactics-grid">
          <article id="systems">
            <span className="tactic-index">02 / COUNTERPLAY</span>
            <h3>即便是對手的回合，<br />也可以陰他一手</h3>
            <p>保留魔力到對手回合，當他施放秘術時就能用「瞬咒」快速反擊；對攻擊、召喚等事件的瞬咒，則會在第一次符合卡牌條件且魔力足夠時自動發動，也能先在從者底下蓋好「伏印」陷阱。</p>
            <Link className="text-link arrow-relay-link" href="/guide#cards" prefetch={false}>查看卡型圖解 <ArrowRelay /></Link>
          </article>
          <article>
            <span className="tactic-index">03 / CLASSES &amp; ARCHETYPES</span>
            <h3>不同職業與流派，<br />打法完全不一樣</h3>
            <p>死靈靠堆墓復活與骨盾續戰，鍊金能架設鍋爐把材料煮成藥瓶，還有預測牌頂的占星、留替身隱身的幻術，以及靠重擲拼六點爆擊的骰術。</p>
          </article>
          <article>
            <span className="tactic-index">04 / FIELD &amp; TERRAIN</span>
            <h3>展開場地結界，<br />改變場上的環境效果</h3>
            <p>打出「結界」會讓場上多出持續生效的地形與環境規則，像是同伴進場時自動在前排生出樹精幫忙擋下攻擊，或是讓攻擊附帶灼燒、換排時抽牌補盾。</p>
          </article>
          <article id="collection">
            <span className="tactic-index">05 / EQUIP &amp; DECK</span>
            <h3>幫從者穿上裝備，<br />組出順手的 45 張牌</h3>
            <p>把「靈裝」裝在主力從者身上，除了加攻血還能觸發額外能力。{STARTER_KIT.reward}之後再慢慢換成自己的牌。</p>
            <Link className="text-link arrow-relay-link" href="/guide#collection" prefetch={false}>查看組牌說明 <ArrowRelay /></Link>
          </article>
        </div>
      </div>
    </section>
  );
}

export function ModesOverview() {
  return (
    <section id="modes" className="modes-section section-space">
      <div className="content-width">
        <header className="section-heading"><div><p className="overline">GAME MODES</p><h2>遊玩模式</h2></div><Link className="text-link arrow-relay-link" href="/guide#modes" prefetch={false}>連線說明 <ArrowRelay arrow="↗" /></Link></header>
        <div className="modes-grid">{GAME_MODES.map((mode, index) => <article key={mode.en}>
          <span className="mode-number" aria-hidden="true">0{index + 1}</span><p className="overline">{mode.en}</p><h3>{mode.zh}</h3><p>{mode.body}</p><small>{mode.meta}</small>
        </article>)}</div>
      </div>
    </section>
  );
}

export function PlayerSupport() {
  return (
    <section id="support" className="support-section section-space">
      <div className="content-width support-layout">
        <div>
          <h2>問題回報與聯絡</h2>
          <p>遇到遊戲問題，或想分享試玩心得？歡迎匿名填寫 Google 表單。需要回覆時，請留下聯絡方式或直接寄信給我。</p>
          <a href={FEEDBACK_URL} className="codex-button" target="_blank" rel="noopener noreferrer">填寫回報表單 <span aria-hidden="true">↗</span></a>
          <ContactEmail />
        </div>
        <div className="feedback-topics">
          <article><span aria-hidden="true">01</span><div><h3>無法啟動、閃退或卡住</h3><p>麻煩附上作業系統、遊戲版本，以及出問題前做了什麼操作；有錯誤訊息或日誌的話更好抓原因。</p></div></article>
          <article><span aria-hidden="true">02</span><div><h3>卡片效果 Bug 與平衡建議</h3><p>可以直接勾選覺得有問題的牌，簡單寫一下當時場上的情況或哪套組合太誇張。</p></div></article>
          <article><span aria-hidden="true">03</span><div><h3>操作與介面建議</h3><p>不用寫得很正式，哪個按鈕不好按、哪段說明看不懂，直接留一句話就可以。</p></div></article>
        </div>
      </div>
    </section>
  );
}
