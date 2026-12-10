import Image from "next/image";
import { mediaDimensions, mediaUrl } from "@/data/media";

const CARD_BACK = "/media/guide/card-back.webp";

/**
 * 一張實體卡：遊戲 Card 場景實際算繪的卡面（scripts/capture-guide-media.gd 擷取）。
 * 卡名、費用、攻血、卡型章都在圖裡，網站不再用 CSS 另畫一份。
 * 這是全站唯一的「卡片」元件——其他區塊不准長成卡片的樣子。
 */
export function GameCard({
  face,
  alt,
  faceDown = false,
  className = "",
  sizes = "(max-width: 1024px) 60vw, 320px",
}: {
  /** /media/guide/ 底下的卡面；faceDown 時改用遊戲預設卡背。 */
  face?: string;
  alt?: string;
  faceDown?: boolean;
  className?: string;
  sizes?: string;
}) {
  const source = faceDown || !face ? CARD_BACK : face;
  const { width, height } = mediaDimensions(source);
  return (
    <Image
      src={mediaUrl(source)}
      alt={faceDown ? "" : (alt ?? "")}
      width={width}
      height={height}
      sizes={sizes}
      className={`block h-auto w-full drop-shadow-[5px_8px_0_rgb(0_0_0/0.45)] ${className}`}
    />
  );
}

/** 卡片旁邊的引線標註：一條髮絲線 + 卡型名 + 一句規則。 */
export function CardNote({
  zh,
  en,
  rule,
  tone = "brass",
  children,
}: {
  zh: string;
  en: string;
  rule: string;
  tone?: "brass" | "crimson" | "steel";
  children?: React.ReactNode;
}) {
  const line =
    tone === "crimson"
      ? "bg-crimson"
      : tone === "steel"
        ? "bg-steel"
        : "bg-brass-dim";
  const accent =
    tone === "crimson"
      ? "text-crimson-hi"
      : tone === "steel"
        ? "text-steel"
        : "text-brass";

  return (
    <div className="mt-3">
      <span className={`block h-px w-10 ${line}`} />
      <p className="mt-2 flex items-baseline gap-2">
        <span
          className="text-sm text-parchment font-serif"
        >
          {zh}
        </span>
        <span
          className={`text-[0.62rem] tracking-[0.24em] uppercase ${accent} font-hud`}
        >
          {en}
        </span>
      </p>
      <p className="body-cjk mt-1 max-w-xs text-[0.85rem] leading-relaxed">{rule}</p>
      {children}
    </div>
  );
}
