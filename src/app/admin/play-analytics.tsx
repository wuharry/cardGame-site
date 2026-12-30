"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { readTraffic, type Traffic } from "./traffic-data";
import { TrafficOverview } from "./traffic-overview";
import { PlayerRegionPanel, readPlayerRegions, type PlayerRegions } from "./player-regions";
import { BootFunnel, readBoot, type BootRow } from "./boot-funnel";
import { AdminAPI, AdminError } from "./admin-api";
import { countAxis, dailyRows, hasMeasurement, livePresence, measuredSegments, tickIndices, type PlayDashboard, type GuestList, type PlayerRates } from "./play-analytics-types";
import styles from "./admin.module.css";
import { DashboardOverview, WinLossBar } from "./dashboard-visuals";
import { guestCode, missingGrowthRPC, missingInternalRPC, platformLabels, readGrowth, readInternalInstalls, type Growth, type GuestSearch,
  type InternalInstalls, type Onboarding, type TutorialReport,
  missingTutorialRPC, readTutorialVersions } from "./growth-data";
import { BarList, DeviceModes, EconomyPanel, GuestProgress, PlatformBadge, RetentionPanel, TutorialBadge, TutorialSteps } from "./growth-visuals";

const date = (s: string) => new Date(s).toLocaleString("zh-TW", { timeZone: "Asia/Taipei" });
const modes: Record<string, string> = { pve: "單人 AI", lan: "區網", pvp: "外網", hotseat: "本機雙人" };
const percent = (value: number | null) => value === null ? "尚無勝敗樣本" : `${value}%`;
const colors = ["#dcc58c", "#7cc9bf", "#a9a7df"];

const dailySeries = [
  { key: "registered", label: "新增註冊", unit: "人" },
  { key: "guest_active", label: "活躍遊客", unit: "台" },
  { key: "matches", label: "正式完賽", unit: "場" },
] as const;
const onlineSeries = [
  { key: "online_connections", label: "全部", unit: "條" },
  { key: "lobby_connections", label: "大廳", unit: "條" },
  { key: "playing_connections", label: "對戰中", unit: "條" },
] as const;
const measured = (value: unknown) => hasMeasurement(value) ? value.toLocaleString("zh-TW") : "無資料";

// One keyboard stop per chart; arrows traverse every measurement, including zero/missing values.
function TimePlot({ rows, series, kind, label, unit, gap }: {
  rows: { time: string; values: (number | null)[] }[];
  series: readonly { key: string; label: string; unit: string }[];
  kind: "bar" | "line"; label: string; unit: string; gap: number;
}) {
  const [hidden, setHidden] = useState<string[]>([]);
  const [selected, setSelected] = useState("");
  const infoId = useId();
  const index = Math.max(0, selected ? rows.findIndex(row => row.time === selected) : rows.length - 1);
  const active = rows[index];
  const visible = series.map((s, i) => hidden.includes(s.key) ? -1 : i).filter(i => i >= 0);
  const axis = countAxis(rows.flatMap(row => visible.map(i => row.values[i])));
  const start = Date.parse(rows[0].time);
  const span = Date.parse(rows.at(-1)!.time) - start;
  const x = (row: typeof active) => span ? 80 + (Date.parse(row.time) - start) / span * 600 : 380;
  const y = (n: number) => 218 - n / axis.max * 174;
  const barWidth = Math.max(1, Math.min(14, 600 / rows.length / Math.max(1, visible.length)));
  const choose = (i: number) => setSelected(rows[Math.max(0, Math.min(rows.length - 1, i))].time);
  const pointer = (event: React.PointerEvent<SVGSVGElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const position = (event.clientX - bounds.left) / bounds.width * 720;
    const nearest = rows.reduce((best, row, i) => Math.abs(x(row) - position) < Math.abs(x(rows[best]) - position) ? i : best, 0);
    choose(nearest);
  };
  return <div className={styles.interactiveChart}>
    <div className={styles.seriesControls} aria-label={`${label}系列篩選`}>{series.map((s, i) => <button key={s.key} type="button"
      aria-pressed={!hidden.includes(s.key)} onClick={() => setHidden(old => old.includes(s.key) ? old.filter(k => k !== s.key) : [...old, s.key])}>
      <span style={{ color: colors[i] }} aria-hidden="true">● </span>{s.label}（{s.unit}）</button>)}</div>
    <details className={styles.helpDetails}><summary>圖表操作</summary><p>滑鼠移動或觸控點選可查看數值。鍵盤聚焦後，用 ← → 選擇資料、Home／End 跳到首尾。</p></details>
    {!visible.length && <p role="status" className={styles.note}>請選擇至少一個系列。</p>}
    <div className={styles.chartScroll}><svg viewBox="0 0 720 270" role="img" tabIndex={0} aria-label={label} aria-describedby={infoId}
      onPointerMove={event => { if (event.pointerType === "mouse") pointer(event); }} onPointerDown={pointer}
      onKeyDown={event => {
        const target = event.key === "ArrowLeft" ? index - 1 : event.key === "ArrowRight" ? index + 1 : event.key === "Home" ? 0 : event.key === "End" ? rows.length - 1 : null;
        if (target !== null) { event.preventDefault(); choose(target); }
      }}>
      <text x="58" y="18" fill="#b9cac6" fontSize="12">{unit}</text>
      {axis.ticks.map(n => <g key={n}><line x1="58" x2="704" y1={y(n)} y2={y(n)} stroke="#35484a" />
        <text x="50" y={y(n) + 4} textAnchor="end" fill="#b9cac6" fontSize="12">{n.toLocaleString("zh-TW")}</text></g>)}
      {visible.map((i, order) => <g key={series[i].key}>
        {kind === "line" && measuredSegments(rows, row => row.values[i], row => Date.parse(row.time), gap).map((segment, j) =>
          <polyline key={j} fill="none" stroke={colors[i]} strokeWidth="2.5" points={segment.map(row => `${x(row)},${y(row.values[i]!)}`).join(" ")} />)}
        {rows.map(row => {
          const value = row.values[i];
          if (!hasMeasurement(value)) return null;
          const px = x(row) + (kind === "bar" ? (order - (visible.length - 1) / 2) * barWidth : 0);
          const title = `${row.time} · ${series[i].label}：${value} ${series[i].unit}`;
          return kind === "bar" && value > 0 ? <rect key={row.time} x={px - barWidth / 2} y={y(value)} width={Math.max(.5, barWidth - 1)} height={218 - y(value)} fill={colors[i]}><title>{title}</title></rect>
            : <circle key={row.time} cx={px} cy={y(value)} r={rows.length > 120 ? 1.5 : 3} fill={colors[i]}><title>{title}</title></circle>;
        })}
      </g>)}
      <line x1={x(active)} x2={x(active)} y1="32" y2="220" stroke="#e4e8e5" strokeDasharray="4 4" opacity=".7" />
      {tickIndices(rows.length).map((i, order, ticks) => <g key={rows[i].time}>
        <line x1={x(rows[i])} x2={x(rows[i])} y1="218" y2="224" stroke="#9db0ad" />
        <text x={x(rows[i])} y="242" textAnchor={order === 0 ? "start" : order === ticks.length - 1 ? "end" : "middle"} fill="#b9cac6" fontSize="12">
          {rows[i].time.length === 10 ? rows[i].time.slice(5) : new Date(rows[i].time).toLocaleDateString("zh-TW", { timeZone: "Asia/Taipei", month: "2-digit", day: "2-digit" })}
          {rows[i].time.length > 10 && <tspan x={x(rows[i])} dy="17">{new Date(rows[i].time).toLocaleTimeString("zh-TW", { timeZone: "Asia/Taipei", hour12: false, hour: "2-digit", minute: "2-digit" })}</tspan>}
        </text></g>)}
    </svg></div>
    <div id={infoId} className={styles.chartReadout} aria-live="polite" aria-atomic="true">
      <strong>{active.time.length === 10 ? active.time : date(active.time)} · 台北時間</strong>
      <div>{visible.map(i => <span key={series[i].key}><span style={{ color: colors[i] }} aria-hidden="true">● </span>{series[i].label}：{measured(active.values[i])}{hasMeasurement(active.values[i]) ? ` ${series[i].unit}` : ""}</span>)}</div>
    </div>
  </div>;
}

export function DailyPlot({ data, kind }: { data: PlayDashboard; kind: "bar" | "line" }) {
  const rows = dailyRows(data.daily).map(row => ({ time: row.day, values: dailySeries.map(s => row[s.key]) }));
  if (!rows.length) return <p className={styles.empty}>尚無每日統計資料。</p>;
  return <TimePlot rows={rows} series={dailySeries} kind={kind} label={`每日玩家活動${kind === "bar" ? "柱狀圖" : "折線圖"}，日期由舊到新`} unit="計數（人／台／場；各系列單位見圖例）" gap={129600000} />;
}

export function DailyChart({ data }: { data: PlayDashboard }) {
  const [kind, setKind] = useState<"bar" | "line">("bar");
  return <><div className={styles.chartControls}><label>趨勢呈現<select aria-label="每日趨勢圖類型" value={kind} onChange={e => setKind(e.target.value as "bar" | "line")}>
    <option value="bar">柱狀圖</option><option value="line">折線圖</option></select></label></div>
    <DailyPlot key={kind} data={data} kind={kind} />
    <details><summary>每日數據</summary><div className={styles.tableScroll}><table><thead><tr><th scope="col" aria-sort="descending">台北日期 ↓</th><th>新增註冊（人）</th><th>遊客首次回報（台）</th><th>活躍遊客裝置（台）</th><th>正式完賽（場）</th></tr></thead>
      <tbody>{dailyRows(data.daily, true).map(d => <tr key={d.day}><td>{d.day}</td><td>{measured(d.registered)}</td><td>{measured(d.guest_installs)}</td><td>{measured(d.guest_active)}</td><td>{measured(d.matches)}</td></tr>)}</tbody></table></div></details></>;
}

export function ModeChart({ data }: { data: PlayDashboard }) {
  const rows = data.guest_modes.filter(m => m.started > 0).sort((a, b) => b.started - a.started || a.mode.localeCompare(b.mode));
  const total = rows.reduce((sum, m) => sum + m.started, 0);
  if (!total) return <p className={styles.empty}>尚無遊客對局開始回報，暫不顯示比例。</p>;
  const palette = [...colors, "#de9d98", "#91a3b2"];
  const circumference = 2 * Math.PI * 64;
  return <div className={styles.distribution}><svg viewBox="0 0 200 200" role="img" aria-label={`遊客遊玩模式圓餅圖，共 ${total} 次開始；不是不重複玩家人數`}>
    {rows.map((m, i) => {
      const length = m.started / total * circumference;
      const start = rows.slice(0, i).reduce((sum, row) => sum + row.started, 0) / total * circumference;
      return <circle key={m.mode} cx="100" cy="100" r="64" fill="none" stroke={palette[i % palette.length]} strokeWidth="32"
        strokeDasharray={`${length} ${circumference - length}`} strokeDashoffset={-start} transform="rotate(-90 100 100)">
        <title>{`${modes[m.mode] ?? m.mode}：${m.started} 次（${(m.started / total * 100).toFixed(1)}%）`}</title></circle>;
    })}
    <text x="100" y="99" fill="#e4e8e5" fontSize="24" textAnchor="middle">{total}</text>
    <text x="100" y="120" fill="#9db0ad" fontSize="12" textAnchor="middle">次開始</text>
  </svg><div className={styles.tableScroll}><table><thead><tr><th>模式</th><th>開始次數</th><th>占比</th></tr></thead><tbody>
    {rows.map((m, i) => <tr key={m.mode}><td><span style={{ color: palette[i % palette.length] }} aria-hidden="true">● </span>{modes[m.mode] ?? m.mode}</td><td>{m.started}</td><td>{(m.started / total * 100).toFixed(1)}%</td></tr>)}
  </tbody></table></div></div>;
}

export function OnlineChart({ data }: { data: PlayDashboard }) {
  const rows = [...data.online_samples].sort((a, b) => a.minute.localeCompare(b.minute))
    .map(row => ({ time: row.minute, values: onlineSeries.map(s => row[s.key]) }));
  if (!rows.length) return <p className={styles.empty}>尚無伺服器心跳資料。更新主機後才會開始記錄。</p>;
  return <><TimePlot rows={rows} series={onlineSeries} kind="line" label="最近二十四小時的伺服器連線數，缺少回報時斷線" unit="連線數（條）" gap={90000} />
    <details><summary>連線數據</summary><div className={styles.tableScroll}><table><thead><tr><th>台北時間 ↓</th>{onlineSeries.map(s => <th key={s.key}>{s.label}（條）</th>)}</tr></thead><tbody>
      {[...rows].reverse().map(row => <tr key={row.time}><td>{date(row.time)}</td>{row.values.map((v, i) => <td key={i}>{measured(v)}</td>)}</tr>)}
    </tbody></table></div></details></>;
}

const share = (part: number, whole: number) => whole > 0 ? `${Math.round(part / whole * 100)}% 的裝置` : "—";
const hours = (seconds: number) => (seconds / 3600).toLocaleString("zh-TW", { maximumFractionDigits: seconds < 36000 ? 1 : 0 });

function OutcomeBar({ outcomes }: { outcomes: PlayDashboard["formal_outcomes"] }) {
  const parts = [["擊敗", outcomes.defeat, "#7cc9bf"], ["離開／斷線", outcomes.disconnect, "#de9d98"]] as const;
  if (!outcomes.defeat && !outcomes.disconnect) return <p className={styles.empty}>近 28 日沒有正式對戰。</p>;
  return <><div className={styles.spectrumBar} role="img" aria-label={parts.map(([label, n]) => `${label} ${n} 場`).join("，")}>
    {parts.map(([label, n, color]) => <span key={label} style={{ flexGrow: n, background: color }} />)}</div>
    <div className={styles.legend}>{parts.map(([label, n, color]) => <span key={label}><span style={{ color }} aria-hidden="true">● </span>{label} {n}</span>)}
      <span>其中平手 {outcomes.draws}</span></div></>;
}

type GuestRow = GuestList["players"][number] & { onboarding?: Onboarding | null };

function GuestTable({ rows, fresh, tutorial = false, onMark, marking = false }: {
  rows: GuestRow[]; fresh: boolean; tutorial?: boolean; onMark?: (installId: string) => void; marking?: boolean;
}) {
  if (!rows.length) return null;
  return <div className={styles.tableScroll}><table><thead><tr><th>Traveler 碼</th><th>最近活動</th><th>平台／版本</th><th>遊玩</th>
    {tutorial && <th>教學</th>}<th>各模式結果</th>{onMark && <th>內部裝置</th>}</tr></thead>
    <tbody>{rows.map(g => <tr key={g.install_id}>
      <td title={g.install_id}><strong className={styles.guestCode}>{g.install_id.slice(0, 8).toUpperCase()}</strong>
        {fresh && g.online && <small className={styles.onlineDot}>線上</small>}</td>
      <td>{date(g.last_seen)}<small>首次 {date(g.first_seen)}</small></td>
      <td><PlatformBadge platform={g.stats.platform} /><small>{g.stats.version}</small></td>
      <td>{Math.floor(g.stats.play_seconds / 60)} 分<small>啟動 {g.stats.launches} 次</small></td>
      {tutorial && <td><TutorialBadge onboarding={g.onboarding ?? null} /></td>}
      <td><DeviceModes modes={g.stats.modes} /></td>
      {onMark && <td><button type="button" disabled={marking} onClick={() => onMark(g.install_id)}>這是我的測試機</button></td>}</tr>)}</tbody></table></div>;
}

export default function PlayAnalytics({ api, disabled, onExpired, siteOrigin, view = "analytics" }: {
  siteOrigin: string;
  api: AdminAPI; disabled: boolean; onExpired: () => void; view?: "analytics" | "guests" | "player-rates";
}) {
  const [data, setData] = useState<PlayDashboard | null>(null);
  const [traffic, setTraffic] = useState<Traffic | null>(null);
  const [trafficNote, setTrafficNote] = useState("");
  const [regions, setRegions] = useState<PlayerRegions | null>(null);
  const [regionNote, setRegionNote] = useState("");
  const [guests, setGuests] = useState<GuestList | null>(null);
  const [rates, setRates] = useState<PlayerRates | null>(null);
  const [growth, setGrowth] = useState<Growth | null>(null);
  const [boot, setBoot] = useState<BootRow[] | null>(null);
  const [bootNote, setBootNote] = useState("");
  const [tutorial, setTutorial] = useState<TutorialReport[] | null>(null);
  const [tutorialNote, setTutorialNote] = useState("");
  const [growthNote, setGrowthNote] = useState("");
  const [search, setSearch] = useState("");
  const [found, setFound] = useState<GuestSearch | null>(null);
  const [searchNote, setSearchNote] = useState("");
  const [internal, setInternal] = useState<InternalInstalls | null>(null);
  const [internalNote, setInternalNote] = useState("");
  const [marking, setMarking] = useState(false);
  const [guestPage, setGuestPage] = useState(0);
  const [ratePage, setRatePage] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [clock, setClock] = useState(0);
  const request = useRef(0);
  const searchRequest = useRef(0);
  useEffect(() => () => { searchRequest.current++; }, [api, view]);
  const [revoked, setRevoked] = useState(false);
  const expired = useRef(onExpired);
  const [revision, setRevision] = useState(0);
  useEffect(() => { expired.current = onExpired; }, [onExpired]);
  const clearPrivateData = useCallback(() => {
    request.current++; searchRequest.current++; setRevoked(true);
    setData(null); setTraffic(null); setGuests(null); setRates(null); setGrowth(null); setBoot(null); setTutorial(null);
    setRegions(null); setFound(null); setInternal(null); expired.current();
  }, []);
  useEffect(() => {
    let active = true;
    let loading = false;
    const generation = ++request.current;
    const load = async () => {
      if (disabled || revoked || document.hidden || loading) return;
      loading = true; setBusy(true);
      try {
        const dashboard = await api.rpc<PlayDashboard>("tcg_admin_play_dashboard", { p_days: 28 });
        if (!active || request.current !== generation) return;
        const guestList = view === "guests" ? await api.rpc<GuestList>("tcg_admin_guest_players", { p_page: guestPage }) : null;
        if (!active || request.current !== generation) return;
        const rateList = view === "player-rates" ? await api.rpc<PlayerRates>("tcg_admin_player_rates", { p_page: ratePage }) : null;
        if (!active || request.current !== generation) return;
        setData(dashboard); setGuests(guestList); setRates(rateList); setError(""); setClock(Date.now());
        if (view === "analytics") {
          try {
            const summary = readTraffic(await api.rpc("tcg_admin_site_traffic", {}));
            if (!active || request.current !== generation) return;
            setTraffic(summary); setTrafficNote(""); setClock(Date.now());
          } catch (e) {
            if (!active || request.current !== generation) return;
            if (e instanceof AdminError && (e.status === 401 || e.status === 403)) throw e;
            setTraffic(null);
            setTrafficNote(e instanceof AdminError && e.status === 404 && /尚未安裝|PGRST202|tcg_admin_site_traffic/.test(e.message)
              ? "官網統計尚未啟用，需套用 20261216_site_traffic.sql。"
              : "無法讀取官網與遊戲回報，請稍後再試。");
          }
          try {
            const result = readPlayerRegions(await api.rpc("tcg_admin_player_regions", {}));
            if (!active || request.current !== generation) return;
            setRegions(result); setRegionNote("");
          } catch (e) {
            if (!active || request.current !== generation) return;
            if (e instanceof AdminError && (e.status === 401 || e.status === 403)) throw e;
            setRegions(null);
            setRegionNote(e instanceof AdminError && e.status === 404 && /尚未安裝|PGRST202|tcg_admin_player_regions/.test(e.message)
              ? "玩家地區統計尚未啟用，需套用 20261230_player_regions.sql。"
              : "無法讀取玩家地區，請稍後再試。");
          }
        }
        if (view !== "player-rates") {
          try {
            const rows = readBoot(await api.rpc<unknown>("tcg_admin_boot_progress", {}));
            if (!active || request.current !== generation) return;
            setBoot(rows); setBootNote("");
          } catch (e) {
            if (!active || request.current !== generation) return;
            if (e instanceof AdminError && (e.status === 401 || e.status === 403)) throw e;
            setBoot(null);
            setBootNote(e instanceof Error && /PGRST202|尚未安裝|tcg_admin_boot_progress/.test(e.message)
              ? "首次遊玩統計尚未啟用，需依序套用 20261214_boot_progress.sql 和 20261214_practice_progress.sql。" : "首次遊玩資料讀取失敗，請稍後再試。");
          }
          try {
            const rows = readTutorialVersions(await api.rpc<unknown>("tcg_admin_tutorial_versions", {}));
            if (!active || request.current !== generation) return;
            setTutorial(rows); setTutorialNote("");
          } catch (e) {
            if (!active || request.current !== generation) return;
            if (e instanceof AdminError && (e.status === 401 || e.status === 403)) throw e;
            setTutorial(null);
            setTutorialNote(missingTutorialRPC(e) ? "分版本教學統計尚未啟用：資料庫還沒套用 20261215_tutorial_versions.sql。"
              : "分版本教學資料讀取失敗，請稍後再試。");
          }

          try {
            const next = readGrowth(await api.rpc<unknown>("tcg_admin_growth", { p_days: 28 }));
            if (!active || request.current !== generation) return;
            setGrowth(next); setGrowthNote("");
          } catch (e) {
            if (!active || request.current !== generation) return;
            if (e instanceof AdminError && (e.status === 401 || e.status === 403)) throw e;
            setGrowth(null);
            setGrowthNote(missingGrowthRPC(e) ? "成長統計尚未啟用：資料庫還沒套用 20261112_growth_analytics.sql。" : e instanceof Error ? e.message : "成長統計查詢失敗。");
          }
        }
      } catch (e) {
        if (!active || request.current !== generation) return;
        setError(e instanceof Error ? e.message : "統計查詢失敗。");
        // Revoked permission clears private data immediately, just like an expired session.
        if (e instanceof AdminError && (e.status === 401 || e.status === 403)) {
          clearPrivateData();
        }
      } finally { loading = false; if (active) setBusy(false); }
    };
    void load();
    const poll = window.setInterval(() => void load(), 30000);
    const age = window.setInterval(() => { if (active) setClock(Date.now()); }, 5000);
    return () => { active = false; window.clearInterval(poll); window.clearInterval(age); };
  }, [api, disabled, guestPage, ratePage, revision, revoked, clearPrivateData, view]);

  const runSearch = async (event: React.FormEvent) => {
    event.preventDefault();
    const generation = ++searchRequest.current;
    const code = guestCode(search);
    if (!code) { setFound(null); setSearchNote("請輸入 Traveler- 後面的 8 碼，例如 1A2B3C4D。"); return; }
    setFound(null); setSearchNote("查詢中…");
    try {
      const result = await api.rpc<GuestSearch>("tcg_admin_guest_search", { p_code: code });
      if (generation !== searchRequest.current) return;
      setFound(result); setSearchNote("");
    }
    catch (e) {
      if (generation !== searchRequest.current) return;
      setFound(null);
      if (e instanceof AdminError && (e.status === 401 || e.status === 403)) { clearPrivateData(); return; }
      setSearchNote(missingGrowthRPC(e) ? "查詢功能尚未啟用：資料庫還沒套用 20261112_growth_analytics.sql。"
        : e instanceof Error ? e.message : "查詢失敗。");
    }
  };

  const [internalRevision, setInternalRevision] = useState(0);
  useEffect(() => {
    if (view !== "guests" || disabled || revoked) return;
    let active = true;
    const load = async () => {
      try {
        const list = readInternalInstalls(await api.rpc("tcg_admin_internal_installs", {}));
        if (active) { setInternal(list); setInternalNote(""); }
      } catch (e) {
        if (!active) return;
        if (e instanceof AdminError && (e.status === 401 || e.status === 403)) { clearPrivateData(); return; }
        setInternal(null);
        setInternalNote(missingInternalRPC(e) ? "內部裝置功能尚未啟用：資料庫還沒套用 20261214_internal_installs.sql。"
          : e instanceof Error ? e.message : "內部裝置名單載入失敗。");
      }
    };
    void load();
    return () => { active = false; };
  }, [api, view, disabled, revoked, internalRevision, clearPrivateData]);
  // Marking deletes what the device already uploaded, so it always asks first.
  const changeInternal = async (installId: string, mark: boolean) => {
    const code = installId.slice(0, 8).toUpperCase();
    if (!window.confirm(mark
      ? `把 Traveler-${code} 標成內部裝置？\n它已上傳的遊玩統計會被刪除且無法復原，之後也不再記錄。\n標記只認這個代號：在遊戲裡重建遊客會換新代號，要再標一次。要一直不計入，請在那台的遊戲設定關閉「遊玩統計」。`
      : `取消 Traveler-${code} 的內部裝置標記？\n這台之後會恢復回報。後台已刪的明細不會復原，但裝置上保存的累計次數會重新上傳，數字不一定從零開始。`)) return;
    setMarking(true);
    try {
      await api.rpc(mark ? "tcg_admin_mark_internal_install" : "tcg_admin_unmark_internal_install",
        mark ? { p_install: installId, p_note: "" } : { p_install: installId });
      searchRequest.current++; setFound(null);
      setSearchNote(mark ? `Traveler-${code} 已標成內部裝置，統計已刪除。` : `Traveler-${code} 已取消標記。`);
      setInternalRevision(v => v + 1); setRevision(v => v + 1);
    } catch (e) {
      if (e instanceof AdminError && e.status === 401) { clearPrivateData(); return; }
      setSearchNote(missingInternalRPC(e) ? "內部裝置功能尚未啟用：資料庫還沒套用 20261214_internal_installs.sql。"
        : e instanceof AdminError && e.status === 403 ? "這個帳號只有檢視權限，不能標記內部裝置。"
        : e instanceof Error ? e.message : "標記失敗。");
    } finally { setMarking(false); }
  };

  if (revoked) return <p role="status">登入或管理權限已失效，私人統計已清除。</p>;

  const live = data ? livePresence(data, clock) : null;
  const guestFresh = data && clock - Date.parse(data.generated_at) < 90000;
  return <section aria-label={view === "analytics" ? "遊玩統計" : view === "guests" ? "遊客統計" : "玩家戰績統計"}>
    <div className={`${styles.toolbar} ${styles.analyticsToolbar}`}><small>{data ? `更新於 ${date(data.generated_at)}` : busy ? "載入統計中…" : "尚無統計資料"}</small>
      <button disabled={busy || disabled} onClick={() => setRevision(v => v + 1)}>{busy ? "更新中…" : "更新"}</button>
      {busy && <span className={styles.analyticsLight} role="progressbar" aria-label="載入遊玩統計" />}
    </div>
    {error && <p className={styles.message} role="status">{error} {data && "下方保留上次數據。"}</p>}
    <details className={styles.helpDetails}><summary>指標說明</summary>
      {view === "analytics" ? <>
        <p>註冊與收藏數排除管理者。趨勢圖依日期由舊到新，缺資料不補 0；小圖呈現近七日每日數據，增幅比較含今日的近七日與前七日。</p>
        <p>主機連線含大廳與對戰，不等於不重複玩家；心跳超過 45 秒即視為過期。連線圖取每分鐘最後一筆回報，斷線處表示缺資料。</p>
        <p>活動遊客裝置指最近 90 秒收到回報，包含單人遊玩。重裝或清除存檔可能更換裝置 ID；離線活動須連網後才可見。裝置數與主機連線可能重疊，不能相加。</p>
      </> : view === "guests" ? <>
        <p>以下為匿名裝置自行回報的累計資料，不代表不重複玩家人數；清除存檔或重裝可能更換裝置 ID。</p>
        <p>模式占比依對局開始次數計算，同一裝置可玩多種模式。勝敗不作排名或收藏證明；本機雙人以 player 座位計算，正式戰績以專服紀錄為準。</p>
      </> : <p>正式伺服器累計戰績。勝率＝勝／（勝＋敗），平手另列；少量樣本僅供觀察，未完賽顯示無樣本。</p>}
    </details>
    {view === "analytics" && <>
      <TrafficOverview traffic={traffic} note={trafficNote || (error && "統計查詢失敗。")} data={data} boot={boot} now={clock} origin={siteOrigin} />
      <DashboardOverview data={data} now={clock} live={live} guestFresh={!!guestFresh} growth={growth} growthNote={growthNote} />
      <PlayerRegionPanel data={regions} note={regionNote || (error && "統計查詢失敗。")} />
      <BootFunnel rows={boot} note={bootNote} growth={growth} tutorial={tutorial} tutorialNote={tutorialNote} />
    {data && <div className={styles.chartGrid}>
      <article className={styles.panel}><h3>每日玩家活動 · 近 28 日</h3><DailyChart data={data} /></article>
      <article className={styles.panel}><h3>主機連線 · 最近 24 小時</h3><OnlineChart data={data} />
        {!!data.servers.length && <details className={styles.helpDetails}><summary>主機回報狀態</summary>
          {data.servers.map(s => <p key={s.server_id}>{s.server_id} · {date(s.received_at)} · {s.fresh && clock - Date.parse(s.received_at) < 45000 ? "有效" : "已過期"}</p>)}</details>}</article>
    </div>}
    {data && <div className={styles.chartGrid}>
      <article className={styles.panel}><h3>正式對戰怎麼結束 · 近 28 日</h3><OutcomeBar outcomes={data.formal_outcomes} /></article>
      <article className={styles.panel}><h3>金幣流向 · 近 28 日</h3>{growth ? <EconomyPanel growth={growth} /> : <p className={styles.empty}>{growthNote || "載入中…"}</p>}</article>
    </div>}</>}
    {view === "guests" && <section className={`${styles.panel} ${styles.guestLookup}`}><h3>找某位試玩者</h3>
      <form className={styles.searchRow} onSubmit={runSearch}>
        <label>Traveler 碼<input value={search} maxLength={60} placeholder="例：Traveler-1A2B3C4D" disabled={disabled}
          onChange={event => { searchRequest.current++; setFound(null); setSearchNote(""); setSearch(event.target.value); }} /></label>
        <button type="submit" disabled={disabled}>查詢</button>
      </form>
      {searchNote && <p className={styles.note} role="status">{searchNote}</p>}
      {found && (found.players.length ? <GuestTable rows={found.players} fresh={!!guestFresh} tutorial
          onMark={disabled || internalNote ? undefined : id => void changeInternal(id, true)} marking={marking} />
        : <p className={styles.empty}>沒有符合 {found.code.toUpperCase()} 的裝置。</p>)}
      {internalNote ? <p className={styles.note} role="status">{internalNote}</p>
        : internal && <p className={styles.note}>內部裝置（不計入統計）：{internal.installs.length
          ? internal.installs.map(row => <span key={row.install_id} title={row.install_id}> Traveler-{row.code}
            <button type="button" disabled={marking || disabled} onClick={() => void changeInternal(row.install_id, false)}>取消</button></span>)
          : "尚未標記。查詢自己的 Traveler 碼後可以標記。"}</p>}
    </section>}
    {view === "guests" && data && <>
      <div className={styles.rateTiles} data-size="large">
        <div><span>遊客裝置</span><strong>{data.counts.guest_installs.toLocaleString("zh-TW")}</strong><small>曾回報</small></div>
        <div><span>有開過局</span><strong>{data.counts.guest_played.toLocaleString("zh-TW")}</strong><small>{share(data.counts.guest_played, data.counts.guest_installs)}</small></div>
        <div><span>總遊玩</span><strong>{hours(data.counts.guest_play_seconds)}</strong><small>小時</small></div>
        <div><span>現在線上</span><strong>{guestFresh ? data.counts.guest_online : "—"}</strong><small>90 秒內有回報</small></div>
      </div>
      <BootFunnel rows={boot} note={bootNote} growth={growth} tutorial={tutorial} tutorialNote={tutorialNote} />
      <div className={styles.chartGrid}>
        <article className={styles.panel}><h3>遊客遊玩里程碑 · 近 28 日新裝置</h3>{growth
          ? <GuestProgress funnel={growth.funnel} /> : <p className={styles.empty}>{growthNote || "載入中…"}</p>}</article>
        <article className={styles.panel}><h3>有沒有回來 · 依首次出現日</h3>{growth
          ? <RetentionPanel rows={growth.retention} /> : <p className={styles.empty}>{growthNote || "載入中…"}</p>}</article>
        <article className={styles.panel}><h3>裝置歷來回報的最遠教學步驟 · 依回報版本</h3>{growth
          ? <TutorialSteps growth={growth} /> : <p className={styles.empty}>{growthNote || "載入中…"}</p>}</article>
        <article className={styles.panel}><h3>平台與版本 · 近 28 日活躍</h3>{growth ? <>
          <BarList unit="台" rows={growth.platforms.map(p => ({ label: platformLabels[p.platform] ?? p.platform, value: p.installs }))} />
          <BarList unit="台" tone="blue" rows={growth.versions.map(v => ({ label: v.version, value: v.installs }))} /></>
          : <p className={styles.empty}>{growthNote || "載入中…"}</p>}</article>
        <article className={styles.panel}><h3>玩哪個模式</h3><ModeChart data={data} /></article>
        <article className={styles.panel}><h3>各模式結果</h3>
          {data.guest_modes.length ? data.guest_modes.map(m => { const total = Math.max(1, m.started); return <div className={styles.modeRow} key={m.mode}>
            <span>{modes[m.mode] ?? m.mode} · {m.started} 場</span><div className={styles.stacked} role="img" aria-label={`${m.wins} 勝、${m.losses} 敗、${m.draws} 平、${m.abandoned} 中途離開`}>
              {[m.wins, m.losses, m.draws, m.abandoned].map((n, i) => <span key={i} style={{ width: `${n / total * 100}%`, background: ["#7cc9bf", "#de9d98", "#dcc58c", "#6f8090"][i] }} />)}</div>
            <small>{m.wins} 勝 · {m.losses} 敗 · {m.draws} 平 · {m.abandoned} 離開</small></div>; }) : <p className={styles.empty}>尚無遊客回報。</p>}
        </article>
      </div></>}
    {view === "player-rates" && <section className={styles.panel}><p className={styles.note}>正式伺服器 · 累計戰績</p>
      <div className={styles.tableScroll}><table><thead><tr><th>玩家</th><th>場次／勝敗平</th><th>勝率</th><th>敗率</th><th>目前狀態</th></tr></thead><tbody>{rates?.players.map(p => <tr key={p.id}>
        <td>{p.email}<small>{p.id}</small></td><td>{p.total} 場 · {p.wins}／{p.losses}／{p.draws}</td><td><WinLossBar wins={p.wins} losses={p.losses} draws={p.draws} /></td><td>{percent(p.loss_rate)}</td>
        <td>{live && p.verified_match_online ? "正式對戰中" : "未確認對戰在線"}</td></tr>)}</tbody></table></div>
      <footer className={styles.pagination}><button disabled={busy || disabled || ratePage === 0} onClick={() => setRatePage(p => p - 1)}>上一頁戰績</button><span>第 {ratePage + 1} 頁</span>
        <button disabled={busy || disabled || (rates?.players.length ?? 0) < 25} onClick={() => setRatePage(p => p + 1)}>下一頁戰績</button></footer>
    </section>}
    {view === "guests" && <section className={styles.panel}><h3>所有遊客裝置</h3>
      <GuestTable rows={guests?.players ?? []} fresh={!!guestFresh} />
      {guests?.players.length === 0 && <p className={styles.empty}>尚無遊客統計。</p>}
      <footer className={styles.pagination}><button disabled={busy || disabled || guestPage === 0} onClick={() => setGuestPage(p => p - 1)}>上一頁遊客</button><span>第 {guestPage + 1} 頁 · {guests?.total ?? "—"} 台</span>
        <button disabled={busy || disabled || !guests || (guestPage + 1) * 25 >= guests.total} onClick={() => setGuestPage(p => p + 1)}>下一頁遊客</button></footer></section>}
  </section>;
}
