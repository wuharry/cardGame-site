import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { mediaUrl } from "@/data/media";

export const metadata: Metadata = { title: "找不到這一頁" };

/** 打錯或過期的網址：沿用子頁標題區版型，給回到首頁、指南、消息與下載的入口。卡背是遊戲實機算圖。 */
export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main id="main-content">
        <header className="subpage-heading content-width not-found">
          <p className="overline">404 · PAGE NOT FOUND</p>
          <h1>找不到這一頁</h1>
          <p>網址可能打錯了，或這一頁已經不在了。</p>
          <nav aria-label="回到官網">
            <Link href="/">回到首頁</Link>
            <Link href="/guide">新手指南</Link>
            <Link href="/news">最新消息</Link>
            <Link href="/#download">下載試玩</Link>
          </nav>
          <Image className="not-found-card" src={mediaUrl("/media/guide/card-back.webp")} alt=""
            width={480} height={746} sizes="(max-width: 700px) 96px, 180px" />
        </header>
      </main>
      <SiteFooter />
    </>
  );
}
