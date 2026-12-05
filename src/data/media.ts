import manifest from "../../public/media/import-manifest.json";

/** 圖片內容改變時換網址，讓 Next/image 與瀏覽器取得新版素材。 */
export function mediaUrl(source: string): string {
  const asset = manifest.find((entry) => entry.output === source);
  return asset ? `${source}?v=${asset.outputSha256.slice(0, 12)}` : source;
}

export function mediaDimensions(source: string): { width: number; height: number } {
  const asset = manifest.find((entry) => entry.output === source);
  return { width: asset?.width ?? 1280, height: asset?.height ?? 720 };
}

/** 遊戲畫面統一說明；對外頁面不顯示內部擷取版號與日期。 */
export function mediaCaptureCaption(_source?: string): string {
  void _source;
  return "遊戲開發中畫面；實際顯示效果可能因平台與畫質設定而異";
}
