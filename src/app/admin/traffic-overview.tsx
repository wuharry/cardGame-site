import { useState } from "react";
import { sourceLabels } from "@/data/site-traffic";
import { BarList } from "./growth-visuals";
import { countryName, periods, trafficSummary, type Traffic, type Period } from "./traffic-data";
import type { PlayDashboard } from "./play-analytics-types";
import type { BootRow } from "./boot-funnel";
import styles from "./admin.module.css";

const number = (value: number | null) => value === null ? "—" : value.toLocaleString("zh-TW");
const format = new Intl.DateTimeFormat("zh-TW", {
  timeZone: "Asia/Taipei", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

function Countries({ data, period }: { data: Traffic; period: Period }) {
  const country = data.countries;
  const rows = country?.[period];
  return <section className={styles.countries} aria-label="各國流量與遊玩">
    <h3>各國流量與遊玩 · {periods[period]}</h3>
    {!country ? <small>尚未啟用國家統計。</small> : !country.since ? <small>尚未收到國家回報。</small> :
      period === "yesterday" && country.since === data.today ? <small>昨天尚未開始記錄國家。</small> :
      !rows?.length ? <small>這段期間沒有國家回報。</small> : <>
        <div className={styles.tableScroll} tabIndex={0} role="region" aria-label="按國家統計">
          <table className={styles.practiceTable} aria-label="各國統計">
            <thead><tr>{["國家／地區", "訪客", "下載點擊", "啟動", "素材就緒", "完成教學", "實際對戰"].map(label =>
              <th scope="col" key={label}>{label}</th>)}</tr></thead>
            <tbody>{rows.map(row => <tr key={row.country}>
              <th scope="row">{countryName(row.country)}</th>
              {[row.visitors, row.clicks, row.launches, row.ready, row.tutorials, row.matches].map((n, i) =>
                <td key={i}>{number(n)}</td>)}
            </tr>)}</tbody>
          </table>
        </div>
        <small>自 {country.since} 起記錄。訪客按瀏覽器估算，下載按點擊次數。遊戲四欄按開啟統計的裝置分別去重，僅支援新版。實際對戰不含教學與練習。</small>
        <small>依連線地區估算，VPN 可能影響結果。官網與遊戲分開統計，無法對應個人。</small>
      </>}
  </section>;
}

function PromoLinks({ origin }: { origin: string }) {
  const [source, setSource] = useState("baha");
  const [message, setMessage] = useState("");
  const link = origin + "/?utm_source=" + source;
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setMessage("已複製宣傳連結"); }
    catch { setMessage("請選取上方網址，手動複製。"); }
  };
  return <details>
    <summary>製作宣傳連結</summary>
    <div className={styles.promoLink}>
      <select aria-label="宣傳來源" value={source} onChange={e => { setSource(e.target.value); setMessage(""); }}>
        {Object.entries(sourceLabels).filter(([key]) => !["other", "direct", "google"].includes(key))
          .map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
      <input aria-label="宣傳網址" value={link} readOnly onFocus={e => e.target.select()} />
      <button type="button" onClick={copy}>複製連結</button>
    </div>
    <small role="status">{message}</small>
    <small>貼文請用此連結。未標記的網址依瀏覽器提供的來源分類，無法辨識時列入「直接或未知」。</small>
  </details>;
}

function Signals({ data, boot, now }: { data: Traffic; boot: BootRow[] | null; now: number }) {
  const latest = boot?.filter(row => row.updated_at).sort((a, b) => Date.parse(b.updated_at!) - Date.parse(a.updated_at!))[0];
  const signals = [
    ["官網活動", data.site_at], ["遊客裝置", data.guest_at],
    ["首次遊玩進度", boot ? latest?.updated_at ?? null : undefined], ["本機對局", data.session_at],
  ] as const;
  return <>
    <h3>最近一次回報</h3>
    <dl className={styles.signals}>{signals.map(([label, time]) => {
      const recent = time && now - Date.parse(time) < 86400000;
      return <div key={label} data-recent={!!recent}>
        <dt>{label}</dt>
        <dd>{time ? format.format(Date.parse(time)) : time === null ? "尚無回報" : "未取得資料"}</dd>
        {time && <small>{recent ? "24 小時內" : "已超過 24 小時"}{label === "首次遊玩進度" && latest && " · " + latest.version}</small>}
      </div>;
    })}</dl>
    {now - Date.parse(data.generated_at) > 90000 && <p className={styles.observation}>這份統計已超過 90 秒未更新，請重新整理數據。</p>}
  </>;
}

export function TrafficOverview({ traffic, note, data, boot, now, origin }: {
  traffic: Traffic | null; note: string; data: PlayDashboard | null; boot: BootRow[] | null; now: number; origin: string;
}) {
  const [period, setPeriod] = useState<Period>("today");
  const summary = traffic && data ? trafficSummary(traffic, data.daily, period) : null;
  const attention = traffic && (summary?.clicks ?? 0) > 0
    && (!traffic.guest_at || now - Date.parse(traffic.guest_at) >= 86400000);
  return <article className={styles.panel} aria-label="Demo 營運快照">
    <div className={styles.trafficHeader}>
      <h2>Demo 營運快照</h2>
      <div role="group" aria-label="快照期間">
        {(Object.keys(periods) as Period[]).map(key => <button key={key} type="button" aria-pressed={period === key}
          onClick={() => setPeriod(key)}>{periods[key]}</button>)}
      </div>
    </div>
    {traffic && summary ? <>
      <dl className={styles.snapshot}>
        <div><dt>官網造訪</dt><dd>{number(summary.visits)}<small>次</small></dd></div>
        <div><dt>網頁瀏覽</dt><dd>{number(summary.views)}<small>次</small></dd></div>
        <div><dt>下載點擊</dt><dd>{number(summary.clicks)}<small>次</small></dd></div>
        <div><dt>遊客首次回報</dt><dd>{number(summary.guests)}<small>台</small></dd></div>
      </dl>
      {summary.visits === null ? <p className={styles.note}>{traffic.first_day
        ? "這段期間尚未開始記錄官網活動。" : "尚未收到官網事件。請確認正式站已啟用統計。"}</p> : <>
        {summary.partial && <small>官網從 {traffic.first_day} 首次收到回報，本期只列已收集的資料。</small>}
        <div className={styles.trafficBreakdown}>
          <div><h3>宣傳來源</h3>
            {summary.sources.length ? <table className={styles.practiceTable} aria-label="宣傳來源">
              <thead><tr><th>來源</th><th>造訪</th><th>瀏覽</th><th>下載點擊</th></tr></thead>
              <tbody>{summary.sources.map(row => <tr key={row.label}><td>{row.label}</td>
                <td>{number(row.visits)}</td><td>{number(row.views)}</td><td>{number(row.clicks)}</td></tr>)}</tbody>
            </table> : <small>這段期間沒有造訪、瀏覽或直接下載點擊。</small>}
          </div>
          <div><h3>各平台下載點擊</h3>
            <BarList unit="次" rows={summary.platforms} />
            <small>另有 {number(summary.mirror)} 次開啟 itch.io 備用頁，未計入下載點擊。</small>
          </div>
        </div>
      </>}
      <small>台北時間 · 同分頁 30 分鐘無活動後另計造訪。下載點擊不代表安裝完成，官網與遊戲分開統計。</small>
      <Countries data={traffic} period={period} />
      {period === "week" && <details>
        <summary>近 7 天每日明細</summary>
        <div className={styles.tableScroll} tabIndex={0} role="region" aria-label="官網與遊戲每日明細">
          <table className={styles.practiceTable}>
            <thead><tr><th>日期</th><th>造訪</th><th>瀏覽</th><th>下載點擊</th><th>新裝置</th></tr></thead>
            <tbody>{summary.days.map(row => <tr key={row.day}><td>{row.day.slice(5)}</td><td>{number(row.visits)}</td>
              <td>{number(row.views)}</td><td>{number(row.clicks)}</td><td>{number(row.guests)}</td></tr>)}</tbody>
          </table>
        </div>
        <small>新裝置依遊客首次回報日計算。破折號表示無資料。</small>
      </details>}
      <div className={styles.health}>
        <Signals data={traffic} boot={boot} now={now} />
        {attention && <p className={styles.observation}>所選期間有下載點擊，近 24 小時卻沒有遊客回報。請用開啟統計的遊客測試一次。登入、離線或關閉統計都可能讓回報減少。</p>}
      </div>
    </> : <p className={styles.note} role="status">{note || "正在讀取官網與遊戲回報…"}</p>}
    <PromoLinks origin={origin} />
  </article>;
}
