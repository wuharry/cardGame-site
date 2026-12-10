import Image from "next/image";
import { ACTION_RULES, RESOURCE_RULES, type SystemRule } from "@/data/game";
import { mediaDimensions, mediaUrl } from "@/data/media";

const HUD = "/media/guide/hud-hand-mana.webp";
const DICE = "/media/guide/dice-six.webp";

/**
 * Section 04 — 規則帳。
 * 上面是實機對戰畫面的手牌與魔力表，中間兩欄是規則書內文，
 * 下面是對戰骰盤停在六點的實機畫面。圖都從遊戲擷取，網站不另畫 HUD。
 */
export function SystemsPanel() {
  const hud = mediaDimensions(HUD);
  const dice = mediaDimensions(DICE);
  return (
    <section id="systems" className="border-t border-rule-soft bg-board">
      <div className="mx-auto max-w-6xl px-5 py-20 md:py-28">
        <header className="max-w-2xl">
          <p className="eyebrow">IV — Action &amp; Mana</p>
          <h2 className="section-title mt-4 text-3xl sm:text-4xl">
            行動與魔力資源
          </h2>
        </header>

        <div className="plate mt-12 md:mt-14">
          {/* --- 實機 HUD：手牌、魔力表與結束回合鈕 -------------------- */}
          <figure className="border-b border-rule">
            <Image
              src={mediaUrl(HUD)}
              alt="對戰畫面：下方六張手牌，右側魔力表與結束回合鈕"
              width={hud.width}
              height={hud.height}
              sizes="(max-width: 1152px) calc(100vw - 42px), 1110px"
              className="block h-auto w-full"
            />
            <figcaption className="flex flex-wrap gap-x-8 gap-y-1 px-5 py-4 text-[0.78rem] text-quill font-serif md:px-8">
              <span>每回合 +1 並回滿，沒用完的不留到下回合。</span>
              <span>滿手時抽到的第 9 張直接入墓。</span>
            </figcaption>
          </figure>

          {/* --- 規則書內文：兩欄帳 ------------------------------------ */}
          <div className="grid md:grid-cols-2">
            <RuleColumn title="行動" en="Action economy" rules={ACTION_RULES} />
            <div className="border-t border-rule md:border-t-0 md:border-l">
              <RuleColumn title="資源" en="Resources" rules={RESOURCE_RULES} />
            </div>
          </div>
        </div>

        {/* --- 骰術：對戰骰盤實機畫面 --------------------------------- */}
        <figure className="plate mt-8 flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:gap-6 sm:p-5">
          <Image
            src={mediaUrl(DICE)}
            alt="對戰骰盤上停在六點的骰子"
            width={dice.width}
            height={dice.height}
            sizes="(max-width: 640px) calc(100vw - 74px), 288px"
            className="block h-auto w-full sm:w-72"
          />
          <figcaption>
            <div className="flex items-center gap-2">
              <span className="hud-label text-[0.62rem] text-brass">六面骰判定</span>
              <span className="border border-brass px-1.5 text-[0.62rem] font-bold text-brass-hi">
                6 點爆擊
              </span>
            </div>
            <p className="mt-1 text-[0.74rem] text-faint">
              骰術流派卡牌可進行擲骰、改骰，擲出 6 點時觸發卡面爆擊效果。
            </p>
          </figcaption>
        </figure>
      </div>
    </section>
  );
}

function RuleColumn({
  title,
  en,
  rules,
}: {
  title: string;
  en: string;
  rules: SystemRule[];
}) {
  return (
    <div className="px-5 py-6 md:px-8 md:py-8">
      <h3 className="flex items-baseline gap-3">
        <span
          className="text-lg text-parchment font-serif"
        >
          {title}
        </span>
        <span className="hud-label">{en}</span>
      </h3>

      <dl className="mt-5">
        {rules.map((rule) => (
          <div
            key={rule.label}
            className="grid grid-cols-[1fr_auto] items-baseline gap-x-4 border-t border-rule-soft py-3"
          >
            <dt className="hud-label text-quill">{rule.label}</dt>
            <dd
              className="hud-value text-right text-base text-brass-hi font-hud"
            >
              {rule.value}
            </dd>
            <p className="body-cjk col-span-2 mt-1 text-[0.84rem] leading-relaxed">
              {rule.note}
            </p>
          </div>
        ))}
      </dl>
    </div>
  );
}
