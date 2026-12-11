"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

type HeroVideoProps = {
  poster: string;
  webm: string;
  mp4: string;
  label: string;
  width: number;
  height: number;
  sizes: string;
};

type NetworkInformation = { saveData?: boolean };

/**
 * 首頁主視覺的實機短片：靜音循環，附暫停鈕。
 * 伺服器先送出第一格封面圖（跟影片第一格同一張），影片開始播放才疊上去。
 * 系統開「減少動態」或瀏覽器要求省流量時不自動播放，也不下載影片；按播放鈕仍可手動看。
 */
export function HeroVideo({ poster, webm, mp4, label, width, height, sizes }: HeroVideoProps) {
  const video = useRef<HTMLVideoElement>(null);
  const userPaused = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    // React 不會把 muted 寫進伺服器 HTML；自動播放前先在元素上設定，瀏覽器才允許播放。
    element.muted = true;
    element.defaultMuted = true;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const saveData = (navigator as Navigator & { connection?: NetworkInformation }).connection?.saveData === true;
    const onPlaying = () => { setPlaying(true); setShown(true); };
    const onPause = () => setPlaying(false);
    const sync = () => {
      if (motion.matches || saveData || userPaused.current) {
        element.pause();
        return;
      }
      element.preload = "auto";
      element.play().catch(() => setPlaying(false));
    };
    element.addEventListener("playing", onPlaying);
    element.addEventListener("pause", onPause);
    motion.addEventListener("change", sync);
    sync();
    return () => {
      element.removeEventListener("playing", onPlaying);
      element.removeEventListener("pause", onPause);
      motion.removeEventListener("change", sync);
    };
  }, []);

  const toggle = () => {
    const element = video.current;
    if (!element) return;
    if (element.paused) {
      userPaused.current = false;
      element.play().catch(() => setPlaying(false));
    } else {
      userPaused.current = true;
      element.pause();
    }
  };

  return (
    <div className="hero-video">
      <Image src={poster} alt="" width={width} height={height} sizes={sizes} loading="eager" fetchPriority="high" />
      <video ref={video} className={shown ? "is-shown" : undefined} width={width} height={height}
        muted loop playsInline preload="none" aria-label={label}>
        {/* 這段像素畫面 H.264 檔比 VP9 小又清楚（2026-12-11 量測），排前面；沒有 H.264 的瀏覽器才用 WebM。 */}
        <source src={mp4} type="video/mp4" />
        <source src={webm} type="video/webm" />
      </video>
      <button type="button" className="hero-video-toggle" onClick={toggle} aria-label={playing ? "暫停短片" : "播放短片"}>
        {playing ? (
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 3h3v10H4zM9 3h3v10H9z" fill="currentColor" /></svg>
        ) : (
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3l8 5-8 5z" fill="currentColor" /></svg>
        )}
      </button>
    </div>
  );
}
