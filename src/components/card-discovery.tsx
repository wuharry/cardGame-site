"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { CARD_TYPES, GAME_FACTS, cardType } from "@/data/game";
import { mediaUrl } from "@/data/media";
import { ArrowRelay } from "@/components/arrow-relay";

export function CardDiscovery() {
  const [selected, setSelected] = useState(CARD_TYPES[0].id);
  const card = cardType(selected);
  return (
    <section id="cards" className="card-discovery section-space" aria-labelledby="cards-title">
      <div className="content-width">
        <header className="section-heading"><div><p className="overline">CARD TYPES</p><h2 id="cards-title">卡牌種類</h2></div><p>{GAME_FACTS.cards} 張可收藏卡牌 · 六種卡型</p></header>
        <div className="card-selectors" role="group" aria-label="選擇卡牌類型">
          {CARD_TYPES.map((item, index) => <button key={item.id} type="button" aria-pressed={selected === item.id} aria-controls="card-description" onClick={() => setSelected(item.id)}><span>0{index + 1}</span>{item.zh}<small>{item.en}</small></button>)}
        </div>
        <div className="card-display" id="card-description">
          <div className="codex-art"><Image key={card.id} src={mediaUrl(card.art)} alt={card.artAlt} fill sizes="(max-width: 700px) 100vw, 55vw" /><span>DECKMARCH / {card.en.toUpperCase()}</span></div>
          <div className="codex-description" aria-live="polite" aria-atomic="true"><span className="codex-symbol" aria-hidden="true">✦</span><p className="overline">{card.en}</p><h3>{card.zh}</h3><p>{card.rule}</p><dl><dt>出牌時機</dt><dd>{card.timing}</dd></dl><Link href="/guide#cards" prefetch={false} className="text-link arrow-relay-link">查看卡型圖解 <ArrowRelay /></Link></div>
        </div>
        <p className="card-discovery-note">實際卡片數值與效果以遊戲內說明為準。</p>
      </div>
    </section>
  );
}
