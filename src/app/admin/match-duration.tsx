"use client";

import { useEffect, useRef, useState } from "react";
import { AdminError, type AdminAPI } from "./admin-api";
import { durationLabel, hasMeasurement, matchCompletion, matchFilterParams, matchModes, matchPeriods, matchReasons,
  matchSourceLabel, readMatchAnalytics, type MatchAnalytics, type MatchFilters, type MatchSource } from "./play-analytics-types";
import styles from "./admin.module.css";
import DurationSpectrum from "./duration-spectrum";
import { GAME_FACTS } from "@/data/game";
import { TurnsPanel } from "./growth-visuals";

const date = (value: string | null) => value ? new Date(value).toLocaleString("zh-TW", { timeZone: "Asia/Taipei" }) : "未記錄";
const mode = (value: string) => matchModes[value as keyof typeof matchModes] ?? value;
const reason = (value: string) => matchReasons[value as keyof typeof matchReasons] ?? value;
export const missingMatchRPC = (error: unknown) => error instanceof AdminError && error.status === 404 &&
  /尚未安裝|PGRST202|tcg_admin_match_analytics/.test(error.message);

const versionLabel = (v: string) => v.replace(/^(\d{4}\.\d{2}\.\d{2})-(R\d+)$/, "$2 · $1");
const defaults: MatchFilters = { period: "today", mode: "", version: "", reason: "" };

export function MatchDurationView({ data, query }: { data: MatchAnalytics; query: MatchFilters }) {
  const period = query.period === "all" ? "歷史累計" : matchPeriods[query.period];
  return <>
    <section className={styles.durationSource} aria-label="各版本開局與完賽">
      <h4>各版本開局與完賽 · {period}</h4>
      {data.activity.length ? <table className={styles.matchActivity}>
        <thead><tr><th scope="col">遊戲版本</th><th scope="col">開局數</th><th scope="col">完賽數</th></tr></thead>
        <tbody>{data.activity.map(row => <tr key={row.version}>
          <td>{row.version ? versionLabel(row.version) : "版本未記錄"}</td>
          <td>{row.started.toLocaleString("zh-TW")}</td><td>{row.completed.toLocaleString("zh-TW")}</td>
        </tr>)}</tbody>
      </table> : <p className={styles.empty}>目前篩選下尚無對局回報。</p>}
      <p className={styles.note}>{query.reason
        ? "已指定結束原因，開局只計符合條件的已結束對局。"
        : "遊客開局按回報日計，登入與正式對戰在結束後計入。"}完賽只計正常結束，跨日對局可能分屬兩天。</p>
    </section>
    <details className={styles.helpDetails}><summary>指標說明</summary>
      <p>依台北時間統計。遊客開局採累計回報的增量，逐場紀錄可補足漏報。舊資料無法確定日期的開局不補算。投降、斷線與中退不計完賽。</p>
      <p>依篩選期間彙總耗時，包含管理者對局。自行回報含登入與匿名玩家，不作正式戰績證明。未記錄耗時不補 0。</p>
      <p>中位數與 P90 分別是一半、九成樣本低於的耗時；正式伺服器每局計一次。時長分布只涵蓋最近 100 場耗時紀錄，含中途結束，不代表全歷史分布。</p>
      <p>長局超過 15 分鐘；至少 20 場有效樣本且占比超過 5% 才顯示提示，並不代表死鎖或惡意拖延。</p>
      <p>帳號累計排除管理者，合計可能混合伺服器與自行回報。匿名裝置不推算成帳號；同一局會分別計入各參與帳號，不可用帳號合計推算每局平均。</p>
    </details>
    <DurationSpectrum data={data} />
    <section className={styles.durationSource} aria-label="正式對戰回合數">
      <h4>正式對戰每場幾回合 · {period}（雙方回合合計）</h4>
      <TurnsPanel growth={data} />
    </section>
    {(["server", "self_reported"] as MatchSource[]).map(source => {
      const groups = data.groups.filter(group => group.source === source);
      return <section key={source} className={styles.durationSource} aria-label={`${matchSourceLabel(source)}耗時`}>
        <h4>{matchSourceLabel(source)} · {period}</h4>
        <div className={styles.tableScroll} tabIndex={0} role="region" aria-label={`${matchSourceLabel(source)}耗時表`}><table><thead><tr><th scope="col">模式／版本</th><th scope="col">結束分類／原因</th><th scope="col">耗時樣本（場）</th><th scope="col">平均（秒）</th><th scope="col">中位數（秒）</th><th scope="col">P90（秒）</th><th scope="col">累計（秒）</th></tr></thead>
          <tbody>{groups.map((g, i) => <tr key={`${g.mode}-${g.version}-${g.reason}-${i}`}>
            <td>{mode(g.mode)}<small>{g.version || "版本未記錄"}</small></td>
            <td>{matchCompletion(g.source, g.reason)}<small>{reason(g.reason)}</small></td><td>{g.samples.toLocaleString("zh-TW")}</td>
            {[g.avg_seconds, g.median_seconds, g.p90_seconds, g.total_seconds].map((value, i) => <td key={i}>{g.samples > 0 ? durationLabel(value) : "無樣本"}</td>)}
          </tr>)}</tbody></table></div>
        {!groups.length && <p className={styles.empty}>目前篩選下尚無{matchSourceLabel(source)}耗時樣本。</p>}
      </section>;
    })}
    <h4>近期對局</h4>
    <div className={styles.tableScroll} tabIndex={0} role="region" aria-label="近期對局耗時表"><table><thead><tr><th scope="col">結束時間／對局 ID</th><th scope="col">來源</th><th scope="col">模式／版本</th><th scope="col">結束分類／原因</th><th scope="col">耗時（秒）</th></tr></thead><tbody>
      {[...data.matches].sort((a, b) => (b.completed_at ?? "").localeCompare(a.completed_at ?? "")).map((m, i) => <tr key={`${m.source}-${m.match_id}-${i}`}>
        <td>{date(m.completed_at)}<small>{m.match_id}</small></td><td>{matchSourceLabel(m.source)}</td><td>{mode(m.mode)}<small>{m.version || "版本未記錄"}</small></td>
        <td>{matchCompletion(m.source, m.reason)}<small>{reason(m.reason)}</small></td><td>{durationLabel(m.duration_seconds)}</td>
      </tr>)}
    </tbody></table></div>
    {!data.matches.length && <p className={styles.empty}>目前篩選下尚無近期對局。</p>}
    <h4>帳號累積對戰時間</h4>
    <div className={styles.tableScroll} tabIndex={0} role="region" aria-label="帳號累積時間表"><table><thead><tr><th scope="col">帳號 ID</th><th scope="col">總耗時（秒／小時）</th><th scope="col">伺服器（秒）</th><th scope="col">自行回報（秒）</th><th scope="col">對局數</th></tr></thead><tbody>
      {data.accounts.map(a => <tr key={a.account_id}><td>{a.account_id}</td><td>{durationLabel(a.total_seconds)}
        {hasMeasurement(a.total_seconds) && <small>{(a.total_seconds / 3600).toLocaleString("zh-TW", { maximumFractionDigits: 2 })} 小時</small>}</td>
        <td>{hasMeasurement(a.server_seconds) ? durationLabel(a.server_seconds) : "未提供來源拆分"}</td>
        <td>{hasMeasurement(a.self_reported_seconds) ? durationLabel(a.self_reported_seconds) : "未提供來源拆分"}</td><td>{a.matches.toLocaleString("zh-TW")}</td></tr>)}
    </tbody></table></div>
    {!data.accounts.length && <p className={styles.empty}>目前篩選下尚無帳號累積時間。</p>}
  </>;
}

export default function MatchDuration({ api, disabled, onExpired }: {
  api: Pick<AdminAPI, "rpc">; disabled: boolean; onExpired: () => void;
}) {
  const [draft, setDraft] = useState<MatchFilters>(defaults);
  const [query, setQuery] = useState(draft);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ query: MatchFilters; data: MatchAnalytics } | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable" | "error" | "expired">("loading");
  const [error, setError] = useState("");
  const expired = useRef(onExpired);
  useEffect(() => { expired.current = onExpired; }, [onExpired]);
  useEffect(() => {
    let active = true;
    let loading = false;
    const load = async () => {
      if (disabled || document.hidden || loading) return;
      loading = true; setStatus("loading");
      try {
        const data = readMatchAnalytics(await api.rpc<unknown>("tcg_admin_match_analytics_v2", matchFilterParams(query)));
        if (!active) return;
        setResult({ query, data }); setStatus("ready"); setError("");
      } catch (e) {
        if (!active) return;
        setResult(null);
        if (e instanceof AdminError && [401, 403].includes(e.status)) {
          setStatus("expired"); expired.current();
        } else if (missingMatchRPC(e)) setStatus("unavailable");
        else { setStatus("error"); setError(e instanceof Error ? e.message : "對局耗時查詢失敗。"); }
      } finally { loading = false; }
    };
    void load();
    const poll = window.setInterval(() => void load(), 30000);
    return () => { active = false; window.clearInterval(poll); };
  }, [api, disabled, query, revision]);
  const data = result?.query === query && status !== "expired" ? result.data : null;
  const versions = Array.from(new Set([GAME_FACTS.version, ...(result?.data.versions ?? []), draft.version].filter(Boolean)))
    .sort((a, b) => b.localeCompare(a, "en", { numeric: true }));
  return <section className={styles.panel} aria-label="對局耗時分析">
    {data && <div className={styles.toolbar}><small>更新於 {date(data.generated_at)}</small></div>}
    <form className={`${styles.durationFilters} ${styles.matchFilters}`} onSubmit={event => {
      event.preventDefault(); setQuery(draft); setRevision(v => v + 1);
    }}>
      <label>日期（台北時間）<select aria-label="耗時日期" value={draft.period} disabled={disabled}
        onChange={e => setDraft({ ...draft, period: e.target.value as MatchFilters["period"] })}>
        {Object.entries(matchPeriods).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <label>遊戲版本<select aria-label="耗時版本" value={draft.version} disabled={disabled} onChange={e => setDraft({ ...draft, version: e.target.value })}>
        <option value="">全部版本</option>{versions.map(v => <option key={v} value={v}>{versionLabel(v)}</option>)}</select></label>
      <label>對局模式<select aria-label="耗時模式" value={draft.mode} disabled={disabled} onChange={e => setDraft({ ...draft, mode: e.target.value })}>
        <option value="">全部模式</option>{Object.entries(matchModes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <label>結束原因<select aria-label="耗時原因" value={draft.reason} disabled={disabled} onChange={e => setDraft({ ...draft, reason: e.target.value })}>
        <option value="">全部原因</option>{Object.entries(matchReasons).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <button type="submit" className={styles.primary} disabled={disabled}>查詢</button>
    </form>
    <p className={styles.note}>已套用：{matchPeriods[query.period]} · {query.version || "全部版本"} · {query.mode ? mode(query.mode) : "全部模式"} · {query.reason ? reason(query.reason) : "全部原因"}</p>
    {status === "loading" && <p role="status" className={styles.note}>耗時資料載入中…</p>}
    {status === "unavailable" && <p role="status" className={styles.message}>對局耗時分析尚未啟用，請聯絡維護人員。</p>}
    {status === "error" && <p role="status" className={styles.message}>{error}</p>}
    {status === "expired" && <p role="status">登入或管理權限已失效，耗時資料已清除。</p>}
    {data && <MatchDurationView data={data} query={query} />}
  </section>;
}
