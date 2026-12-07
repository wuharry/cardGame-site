"use client";

import Image from "next/image";
import { useState } from "react";
import { ARENAS } from "@/data/game";
import { mediaUrl } from "@/data/media";
import { ScreenshotViewer } from "@/components/screenshot-viewer";

export function ArenaGallery() {
  const [selected, setSelected] = useState(0);
  const arena = ARENAS[selected];
  return (
    <section id="arenas" className="arena-gallery section-space" aria-labelledby="arenas-title">
      <div className="content-width">
        <header className="section-heading"><div><p className="overline">SCENES</p><h2 id="arenas-title">遊戲畫面與對戰場景</h2></div><p>2D 像素角色與 3D 立體地形</p></header>
        <div className="arena-selectors" role="group" aria-label="選擇對戰場景">{ARENAS.map((item, index) => (
          <button key={item.en} type="button" aria-pressed={selected === index} aria-controls="arena-preview" onClick={() => setSelected(index)}>
            <span className="arena-thumbnail"><Image src={mediaUrl(item.image)} alt="" fill sizes="(max-width: 700px) 30vw, 380px" /></span>
            <span className="arena-selector-label"><span>0{index + 1}</span><strong>{item.zh}</strong><small>{item.en}</small></span>
          </button>
        ))}</div>
        <figure id="arena-preview"><div className="arena-preview-image"><ScreenshotViewer key={arena.en} source={arena.image}
          alt={`${arena.zh}場景的對戰畫面`} caption={`${arena.zh}場景。實際顯示效果可能因平台與畫質設定而異。`}
          sizes="(max-width: 700px) calc(100vw - 40px), (max-width: 1000px) calc(100vw - 64px), (max-width: 1296px) calc(100vw - 96px), 1200px" /></div>
          <figcaption aria-live="polite"><div><strong>{arena.zh}</strong><span>{arena.note}</span></div><small>實際顯示效果可能因平台與畫質設定而異。</small></figcaption></figure>
      </div>
    </section>
  );
}
