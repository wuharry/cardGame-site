"use client";

import { useState } from "react";
import { stepLabels, stepsByVersion, type Growth } from "./growth-data";
import styles from "./admin.module.css";

const stages = [
  ["launched", "啟動遊戲"], ["content_ready", "素材就緒"], ["menu_reached", "進入主選單"],
  ["tutorial_started", "開始教學"], ["tutorial_completed", "完成教學"], ["first_match", "教學後開局"],
  ["finished", "首次完賽"], ["second_match", "完賽後再開局"],
] as const;
export type BootRow = Record<(typeof stages)[number][0] | "download_started" | "cache_hits", number>
  & { version: string; updated_at: string | null };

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
    versions.add(row.version);
  }
  return input;
}

const ratio = (count: number, total: number) => total ? (100 * count / total).toFixed(1) + "%" : "—";

export function BootFunnel({ rows, note, growth }: { rows: BootRow[] | null; note: string; growth: Growth | null }) {
  const [version, setVersion] = useState("");
  const row = rows?.find(item => item.version === version) ?? rows?.[0];
  const steps = growth && stepsByVersion(growth.tutorial_steps).find(item => item.version === row?.version);
  return <article className={styles.panel}>
    <h3>首次遊玩 · 各版本累計</h3>
    {!row ? <p role="status" className={styles.empty}>{note || (rows ? "尚無啟動回報。" : "載入中…")}</p> : <>
      <div className={styles.chartControls}><label>遊戲版本 <select value={row.version} onChange={e => setVersion(e.target.value)}>
        {rows?.map(item => <option key={item.version}>{item.version}</option>)}</select></label>
        <small>最後進度更新　{row.updated_at ? new Date(row.updated_at).toLocaleString("zh-TW", { timeZone: "Asia/Taipei" }) + "（台北）" : "尚無時間紀錄"}</small>
      </div>
      <p>首次取得素材　開始下載 {row.download_started} 台　快取命中 {row.cache_hits} 台　其他或未回報 {row.launched - row.download_started - row.cache_hits} 台</p>
      <div className={styles.tableScroll}><table><thead><tr><th scope="col">階段</th><th scope="col">裝置數</th><th scope="col">前一步留存</th>
        <th scope="col">未到此步</th><th scope="col">流失率</th></tr></thead><tbody>
        {stages.map(([k, label], i) => {
          const prev = row[stages[Math.max(0, i - 1)][0]];
          return <tr key={k}><th scope="row">{label}</th><td>{row[k]}</td><td>{ratio(row[k], prev)}</td>
            <td>{i ? prev - row[k] : "—"}</td><td>{i ? ratio(prev - row[k], prev) : "—"}</td></tr>;
        })}
      </tbody></table></div>
      <small>僅計同版本依序到達各步、同意統計且成功註冊的遊客裝置。排除內部及隔離測試。對戰含單人、區網與同機，離場未完賽不算完成。尚未到達的玩家日後可能回來。</small>
      {steps && <details><summary>教學停在哪一步 · {steps.installs} 台有步驟紀錄</summary>
        <p>按每台裝置最近回報的最遠步驟計算，僅列有回報的步驟。此樣本與啟動統計分開。</p>
        <div className={styles.tableScroll}><table><thead><tr><th>最遠步驟</th><th>已到達</th><th>停在此步且未完成</th><th>停留比例</th></tr></thead><tbody>
          {steps.steps.map(step => {
            const reached = steps.steps.filter(other => other.step >= step.step).reduce((n, item) => n + item.installs, 0);
            const stopped = step.installs - step.completed;
            return <tr key={step.step + step.name}><th scope="row">{step.step + 1} · {stepLabels[step.name] ?? step.name}</th>
              <td>{reached}</td><td>{stopped}</td><td>{ratio(stopped, reached)}</td></tr>;
          })}
        </tbody></table></div>
      </details>}
    </>}
  </article>;
}
