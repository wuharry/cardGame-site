"use client";

import { useState } from "react";
import { cardType, type CardType } from "@/data/game";
import { CardNote, GameCard } from "./game-card";

/**
 * Section 03 — 六種卡型。卡面全部是遊戲 Card 場景實際算繪的圖。
 *
 * 包含：
 * 1. 同一格的三層：伏印蓋在底下、從者在中間、靈裝裝在從者身上；伏印可翻開
 * 2. 秘術與瞬咒的反制時機
 * 3. 種族領域結界
 */
export function CardTypeShowcase() {
  const [wardRevealed, setWardRevealed] = useState(false);

  const minion = cardType("minion");
  const equip = cardType("equip");
  const ward = cardType("ward");
  const arcana = cardType("arcana");
  const quick = cardType("quick");
  const domain = cardType("domain");

  return (
    <section id="cards" className="grain relative border-t border-rule-soft bg-ink py-20 md:py-28">
      <div className="mx-auto max-w-6xl px-5">
        <header className="max-w-2xl">
          <p className="eyebrow">III — Card Types</p>
          <h2 className="section-title mt-4 text-3xl sm:text-4xl">
            六種卡牌類型
          </h2>
        </header>

        <div className="mt-14 grid gap-16 lg:grid-cols-2 lg:gap-12 xl:gap-20">
          {/* ============ A: 從者與附加卡牌 ============ */}
          <div>
            <SubHead mark="A" title="從者、靈裝與伏印" tag="同格疊加" />

            <CardStack
              minion={minion}
              equip={equip}
              ward={ward}
              wardRevealed={wardRevealed}
              onToggleWard={() => setWardRevealed((v) => !v)}
            />

            <div className="mt-10 space-y-4">
              <CardRule card={minion} layer="中層" frame="border-l-brass" timingTone="text-brass-hi" />
              <CardRule card={equip} layer="頂層" frame="border-l-brass-dim" timingTone="text-quill" />
              <CardRule card={ward} layer="底層" frame="border-l-crimson" tone="text-crimson-hi" timingTone="text-crimson-hi" />
            </div>
          </div>

          {/* ============ B: 秘術與瞬咒 ============ */}
          <div>
            <SubHead mark="B" title="秘術與瞬咒" tag="主動與反制" />

            <div className="relative mx-auto mt-8 aspect-[20/19] w-[min(20rem,86vw)] lg:mx-0">
              <div className="absolute top-0 left-0 z-10 w-[52%]">
                <GameCard face={arcana.face} alt={arcana.artAlt} sizes="(max-width: 1024px) 46vw, 175px" />
              </div>

              <div className="absolute top-[12%] left-[46%] z-20 w-[48%] rotate-[8deg]">
                <GameCard face={quick.face} alt={quick.artAlt} sizes="(max-width: 1024px) 42vw, 160px" />
              </div>

              <span
                className="absolute bottom-[2%] left-0 border border-steel bg-ink px-2.5 py-1 text-[0.68rem] tracking-[0.16em] text-steel font-bold uppercase shadow-sm font-hud"
              >
                守方反制時機
              </span>
            </div>

            <div className="plate mt-8 p-4 border-l-2 border-l-steel">
              <div className="flex items-center justify-between text-xs text-parchment/80">
                <span className="rounded bg-panel px-2 py-1">對手施法或行動</span>
                <span>→</span>
                <span className="rounded border border-steel bg-steel/20 px-2 py-1 font-bold text-steel">檢查留存魔力</span>
                <span>→</span>
                <span className="rounded bg-panel px-2 py-1">手動反制／自動發動</span>
              </div>
            </div>

            <div className="mt-6 space-y-4">
              <CardRule card={arcana} frame="border-l-brass-dim" timingTone="text-brass-hi" />
              <CardRule card={quick} frame="border-l-steel" tone="text-steel" timingTone="text-steel" />
            </div>
          </div>
        </div>

        {/* ============ C: 結界 ============ */}
        <div className="mt-16 grid gap-8 border-t border-rule-soft pt-10 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-10">
          <div className="mx-auto w-40 sm:mx-0">
            <GameCard face={domain.face} alt={domain.artAlt} sizes="160px" />
          </div>
          <div className="self-center">
            <SubHead mark="C" title="場地結界" tag="每側一張" />
            <div className="mt-4 max-w-2xl">
              <CardNote zh={domain.zh} en={domain.en} rule={domain.rule} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * 同一格的三層，位置照 CardRule 的「底層／中層／頂層」排。
 * 伏印預設蓋著（遊戲預設卡背），翻開後移到最上面讓人看得到卡面。
 */
function CardStack({
  minion,
  equip,
  ward,
  wardRevealed,
  onToggleWard,
}: {
  minion: CardType;
  equip: CardType;
  ward: CardType;
  wardRevealed: boolean;
  onToggleWard: () => void;
}) {
  return (
    <div className="mt-8">
      <div className="flex justify-end border-b border-rule-soft pb-2.5">
        <button
          type="button"
          onClick={onToggleWard}
          aria-pressed={wardRevealed}
          className="press-button border border-crimson-dim bg-ink px-2.5 py-1 text-[0.7rem] text-crimson-hi hover:border-crimson hover:bg-crimson/10 cursor-pointer transition-colors font-hud"
        >
          {wardRevealed ? "蓋回伏印" : "翻開伏印"}
        </button>
      </div>

      <div className="relative mx-auto mt-6 aspect-[20/22] w-[min(20rem,86vw)] lg:mx-0">
        {/* 底層：伏印 */}
        <div className={`absolute top-[38%] left-[2%] w-[42%] -rotate-6 ${wardRevealed ? "z-30" : "z-0"}`}>
          <GameCard
            face={ward.face}
            alt={ward.artAlt}
            faceDown={!wardRevealed}
            sizes="(max-width: 1024px) 34vw, 130px"
          />
        </div>

        {/* 中層：從者 */}
        <div className="absolute top-0 left-[20%] z-10 w-[50%]">
          <GameCard face={minion.face} alt={minion.artAlt} sizes="(max-width: 1024px) 46vw, 175px" />
        </div>

        {/* 頂層：靈裝 */}
        <div className="absolute top-0 left-[60%] z-20 w-[40%] rotate-3">
          <GameCard face={equip.face} alt={equip.artAlt} sizes="(max-width: 1024px) 34vw, 130px" />
        </div>
      </div>
    </div>
  );
}

function SubHead({
  mark,
  title,
  tag,
}: {
  mark: string;
  title: string;
  tag?: string;
}) {
  return (
    <h3 className="flex items-baseline justify-between border-b border-rule-soft pb-3">
      <span className="flex items-baseline gap-3">
        <span className="text-sm font-bold text-brass font-display">{mark}</span>
        <span className="text-lg font-bold text-parchment font-serif">{title}</span>
      </span>
      {tag && (
        <span
          className="border border-rule px-2 py-0.5 text-[0.62rem] text-faint font-hud"
        >
          {tag}
        </span>
      )}
    </h3>
  );
}

/** 卡型規則條：卡型名、出牌時機與一句規則。 */
function CardRule({
  card,
  layer,
  frame,
  tone = "text-parchment",
  timingTone,
}: {
  card: CardType;
  /** 從者三層堆疊中的位置。 */
  layer?: string;
  frame: string;
  tone?: string;
  timingTone: string;
}) {
  return (
    <div className={`plate p-3.5 border-l-2 ${frame}`}>
      <div className="flex items-center justify-between">
        <span className={`text-sm font-bold ${tone}`}>
          {card.zh} ({card.en}){layer && ` · ${layer}`}
        </span>
        <span className={`hud-label ${timingTone}`}>{card.timing}</span>
      </div>
      <p className="body-cjk mt-2 text-[0.84rem]">{card.rule}</p>
    </div>
  );
}
