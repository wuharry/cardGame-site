"use client";

import Link from "next/link";
import Image from "next/image";
import { useRef, useState } from "react";
import { DownloadLink } from "@/components/download-link";

const NAV = [
  { href: "/#about", label: "遊戲介紹" },
  { href: "/#cards", label: "卡牌種類" },
  { href: "/#arenas", label: "遊戲畫面" },
  { href: "/news", label: "最新消息" },
  { href: "/guide", label: "新手指南" },
  { href: "/#support", label: "回報與聯絡" },
];

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  return (
    <header className="site-header" onBlur={(event) => {
      if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }} onKeyDown={(event) => {
      if (event.key === "Escape" && open) {
        setOpen(false);
        toggle.current?.focus();
      }
    }}>
      <a className="skip-link" href="#main-content">跳到主要內容</a>
      <div className="header-inner">
        <Link href="/#main-content" prefetch={false} className="site-brand" aria-label="紙鴉牌首頁" onClick={() => setOpen(false)}>
          <Image className="brand-mark" src="/apple-icon.png" alt="" width={40} height={40} sizes="40px" />
          <span>紙鴉牌<small>DECKMARCH</small></span>
        </Link>
        <nav className="desktop-nav" aria-label="主要導覽">
          {NAV.map((item) => <Link key={item.href} href={item.href} prefetch={false}>{item.label}</Link>)}
        </nav>
        <Link className="header-register" href="/account/register" prefetch={false} onClick={() => setOpen(false)}>註冊帳號</Link>
        <DownloadLink className="header-download" onClick={() => setOpen(false)}>下載試玩 <span aria-hidden="true">↓</span></DownloadLink>
        <button ref={toggle} type="button" className="menu-toggle" aria-expanded={open} aria-controls="mobile-nav" aria-label={open ? "關閉導覽選單" : "開啟導覽選單"} onClick={() => setOpen(!open)}>
          <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <path d={open ? "M6 6l12 12M18 6L6 18" : "M4 6h16M4 12h16M4 18h16"} />
          </svg>
        </button>
      </div>
      <nav id="mobile-nav" className="mobile-nav" aria-label="手機導覽" hidden={!open}>
        {NAV.map((item) => <Link key={item.href} href={item.href} prefetch={false} onClick={() => setOpen(false)}>{item.label}<span aria-hidden="true">↗</span></Link>)}
      </nav>
    </header>
  );
}
