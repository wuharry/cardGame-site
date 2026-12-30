"use client";

import { useState } from "react";
import { stepLabels, stepsByVersion, type Growth, type TutorialReport } from "./growth-data";
import styles from "./admin.module.css";

const stages = [
  ["launched", "啟動遊戲"], ["content_ready", "素材就緒"], ["menu_reached", "進入主選單"],
  ["tutorial_started", "開始教學"], ["tutorial_completed", "完成教學"], ["first_match", "教學後開局"],
  ["finished", "首次完賽"], ["second_match", "完賽後再開局"],
] as const;
const branchKeys = ["download_ready", "practice_offered", "drill_started", "drill_won", "early_started", "early_completed"] as const;
type Branches = Record<(typeof branchKeys)[number], number>;
export type BootRow = Record<(typeof stages)[number][0] | "download_started" | "cache_hits", number>
  & { version: string; updated_at: string | null } & Partial<Branches>;

function hasBranches(row: BootRow): row is BootRow & Branches {
  return branchKeys.every(k => Number.isSafeInteger(row[k]) && (row[k] ?? -1) >= 0);
}

export function readBoot(input: unknown): BootRow[] {
  if (!Array.isArray(input)) throw new Error("Invalid boot data");
  const versions = new Set<string>();
  for (const row of input as BootRow[]) {
    const validCount = (n: number) => Number.isSafeInteger(n) && n >= 0;
    if (!row || typeof row.version !== "string" || !row.version || versions.has(row.version)
      || (row.updated_at !== null && (typeof row.updated_at !== "string" || !Number.isFinite(Date.parse(row.updated_at))))
      || !validCount(row.download_started) || !validCount(row.cache_hits)
      || row.download_started + row.cache_hits > row.launched
      || stages.some(([k], i) => !validCount(row[k]) || (i > 0 && row[k] > row[stages[i - 1][0]]))) {
      throw new Error("Invalid boot progress");
    }
    if (branchKeys.some(k => k in row) && (!hasBranches(row)
      || row.download_ready > Math.min(row.download_started, row.content_ready)
      || row.practice_offered > row.launched
      || row.drill_won > row.drill_started || row.drill_started > row.practice_offered
      || row.early_completed > row.early_started || row.early_started > row.practice_offered)) {
      throw new Error("Invalid boot branches");
    }
    versions.add(row.version);
  }
  return input;
}

const ratio = (count: number, total: number) => total ? (100 * count / total).toFixed(1) + "%" : "—";

function FirstPlay({ row }: { row: BootRow }) {
  if (!hasBranches(row)) return <small>此資料來源尚未提供啟動頁練習統計。</small>;
  const activities = [
    ["逆轉練習", row.drill_started, row.drill_won],
    ["完整教學", row.early_started, row.early_completed],
  ] as const;
  return <>
    <p>開始下載後素材就緒　{row.download_ready} / {row.download_started} 台（{ratio(row.download_ready, row.download_started)}）</p>
    {row.practice_offered ? <>
      <h4>啟動頁練習 · {row.practice_offered} 台可使用</h4>
      <div className={styles.tableScroll}><table className={styles.practiceTable} aria-label="啟動頁練習">
        <thead><tr><th scope="col">項目</th><th scope="col">開始</th><th scope="col">完成</th><th scope="col">完成率</th></tr></thead>
        <tbody>{activities.map(([label, started, completed]) => <tr key={label}>
          <th scope="row">{label}</th><td>{started}</td><td>{completed}</td><td>{ratio(completed, started)}</td>
        </tr>)}</tbody>
      </table></div>
      <small>含封面與下載中開啟的對局。練習以獲勝計，教學以完成最後一步計。每台裝置每項只算一次，可參加兩項。</small>
    </> : <small>此版本尚未回報啟動頁練習入口。</small>}
  </>;
}

// Where this build's tutorial stops people. Without the per-build data only the all-time furthest
// step exists, which must not be read as this build's drop-off, so no stop counts are shown.
function TutorialStops({ version, growth, tutorial, note }: { version: string; growth: Growth | null; tutorial: TutorialReport[] | null; note: string }) {
  const reports = tutorial?.filter(item => item.version === version);
  if (reports?.length) {
    const installs = reports.reduce((sum, row) => sum + row.installs, 0);
    const completed = reports.reduce((sum, row) => sum + row.completed, 0);
    const missing = reports.find(row => row.step === null);
    const steps = reports.filter(row => row.step !== null).sort((a, b) => a.step - b.step);
    return <details><summary>教學停在哪一步 · 完成 {completed}／{installs} 台（{ratio(completed, installs)}）</summary>
      <p>同一版本每台裝置只計一次。教學或啟動流程有回報完成，就不計入該步的未完成數。</p>
      {missing && <p>{missing.installs} 台未回報步驟，其中 {missing.completed} 台已完成。這些裝置只計入上方統計。</p>}
      {steps.length > 0 && <div className={styles.tableScroll}><table className={styles.practiceTable} aria-label="教學步驟統計">
        <thead><tr><th>最遠回報步驟</th><th>已到達</th><th>停在此步</th><th>停留比例</th></tr></thead><tbody>
        {steps.map(step => {
          const reached = steps.filter(other => other.step >= step.step).reduce((n, item) => n + item.installs, 0);
          const stopped = step.installs - step.completed;
          return <tr key={step.step + step.name + step.steps}><th scope="row">{step.step + 1} · {stepLabels[step.name] ?? step.name}</th>
            <td>{reached}</td><td>{stopped}</td><td>{ratio(stopped, reached)}</td></tr>;
        })}
      </tbody></table></div>}
    </details>;
  }
  const lifetime = growth && stepsByVersion(growth.tutorial_steps).find(item => item.version === version);
  const reason = note || "此版本尚未回報分版本教學進度，無法判斷教學停在哪一步。";
  if (!lifetime) return <small>{reason}</small>;
  return <details><summary>各裝置歷來最遠步驟 · {lifetime.installs} 台在此版本達成</summary>
    <p>{reason}以下依達成時的版本分組，玩過舊版的裝置可能留在舊版，不能用來比較版本流失。</p>
    <div className={styles.tableScroll}><table><thead><tr><th>歷來最遠步驟</th><th>裝置數</th><th>其中已完成</th></tr></thead><tbody>
      {lifetime.steps.map(step => <tr key={step.step + step.name}><th scope="row">{step.step + 1} · {stepLabels[step.name] ?? step.name}</th>
        <td>{step.installs}</td><td>{step.completed}</td></tr>)}
    </tbody></table></div>
  </details>;
}

export function BootFunnel({ rows, note, growth, tutorial, tutorialNote }: { rows: BootRow[] | null; note: string; growth: Growth | null;
  tutorial: TutorialReport[] | null; tutorialNote: string }) {
  const [version, setVersion] = useState("");
  const row = rows?.find(item => item.version === version) ?? rows?.[0];
  return <article className={styles.panel}>
    <h3>首次遊玩 · 各版本累計</h3>
    {!row ? <p role="status" className={styles.empty}>{note || (rows ? "尚無啟動回報。" : "載入中…")}</p> : <>
      <div className={styles.chartControls}><label>遊戲版本 <select value={row.version} onChange={e => setVersion(e.target.value)}>
        {rows?.map(item => <option key={item.version}>{item.version}</option>)}</select></label>
        <small>最後進度更新　{row.updated_at ? new Date(row.updated_at).toLocaleString("zh-TW", { timeZone: "Asia/Taipei" }) + "（台北）" : "尚無時間紀錄"}</small>
      </div>
      <p>首次取得素材　開始下載 {row.download_started} 台　快取命中 {row.cache_hits} 台　其他或未回報 {row.launched - row.download_started - row.cache_hits} 台</p>
      <FirstPlay row={row} />
      <h4>主流程</h4>
      <div className={styles.tableScroll}><table><thead><tr><th scope="col">階段</th><th scope="col">裝置數</th><th scope="col">前一步留存</th>
        <th scope="col">未到此步</th><th scope="col">流失率</th></tr></thead><tbody>
        {stages.map(([k, label], i) => {
          const prev = row[stages[Math.max(0, i - 1)][0]];
          return <tr key={k}><th scope="row">{label}</th><td>{row[k]}</td><td>{ratio(row[k], prev)}</td>
            <td>{i ? prev - row[k] : "—"}</td><td>{i ? ratio(prev - row[k], prev) : "—"}</td></tr>;
        })}
      </tbody></table></div>
      <small>僅計同版本同意統計且成功註冊的遊客裝置。啟動頁教學會在進入主選單後列入主流程。排除內部及隔離測試。對戰含單人、區網與同機，離場未完賽不算完成。尚未到達的玩家日後可能回來。</small>
      <TutorialStops version={row.version} growth={growth} tutorial={tutorial} note={tutorialNote} />
    </>}
  </article>;
}
