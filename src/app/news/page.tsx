import { pageMetadata } from "@/data/seo";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { PatchNotes } from "@/components/patch-notes";
import { BUILDS, buildStatusText } from "@/data/releases";

export const metadata = pageMetadata("/news", "最新消息與更新紀錄", "紙鴉牌的最新玩家版本、平台下載狀態與歷次開發更新。");

export default function NewsPage() {
  const suspended = BUILDS.filter((build) => build.status === "suspended");
  return (
    <>
      <SiteHeader />
      <main id="main-content">
        <header className="subpage-heading content-width">
          <p className="overline">NEWS & UPDATES</p>
          <h1>最新消息與更新紀錄</h1>
          <p>歷史紀錄保留發布當時的版本資訊；目前開放下載的檔案請以首頁下載區為準。</p>
          <Link className="text-link" href="/#download">查看目前下載版本 →</Link>
          {suspended.map((build) => (
            <aside className="platform-notice" key={build.id}>
              <strong>{build.platform} · {buildStatusText(build)}</strong>
              <p lang="en">{buildStatusText(build, "en")}</p>
              <p>{build.hotfix?.note ?? build.note}</p>
              {build.hotfix?.noteEn && <p lang="en">{build.hotfix.noteEn}</p>}
            </aside>
          ))}
        </header>
        <PatchNotes />
      </main>
      <SiteFooter />
    </>
  );
}
