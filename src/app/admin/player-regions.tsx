import styles from "./admin.module.css";

type Region = { region: string; installs: number };
type Report = { schema_version: 1; total_installs: number; regions: Region[] };
const names = new Intl.DisplayNames("zh-TW", { type: "region", fallback: "none" });
const share = new Intl.NumberFormat("zh-TW", { style: "percent", maximumFractionDigits: 1 });

export function readPlayerRegions(input: unknown) {
  const report = input as Report;
  if (report?.schema_version !== 1 || !Number.isSafeInteger(report.total_installs) || report.total_installs < 0
      || !Array.isArray(report.regions) || report.regions.length > 249) throw new Error("Invalid region report");
  const seen = new Set<string>();
  let reported = 0;
  for (const row of report.regions) {
    if (typeof row?.region !== "string" || !/^[A-Z]{2}$/.test(row.region) || row.region === "ZZ"
        || !names.of(row.region) || seen.has(row.region) || !Number.isSafeInteger(row.installs) || row.installs < 1) {
      throw new Error("Invalid region count");
    }
    seen.add(row.region);
    reported += row.installs;
  }
  if (reported > report.total_installs) throw new Error("Invalid region coverage");
  return { reported, missing: report.total_installs - reported, rows: report.regions };
}

export type PlayerRegions = ReturnType<typeof readPlayerRegions>;

export function PlayerRegionPanel({ data, note }: { data: PlayerRegions | null; note: string }) {
  const rows = data?.rows.map(({ region, installs }) => (
    <li key={region}>
      <span>{names.of(region)} <small>{region}</small></span>
      <div aria-hidden="true"><i style={{ width: `${installs / data.reported * 100}%` }} /></div>
      <strong>{installs.toLocaleString("zh-TW")} 台</strong>
      <span>{share.format(installs / data.reported)}</span>
    </li>
  )) ?? [];
  return <article className={styles.panel} aria-label="玩家地區">
    <div className={styles.trafficHeader}>
      <h2>玩家地區</h2>
      {data && <span className={styles.note}>{data.reported
        ? `已回報 ${data.reported.toLocaleString("zh-TW")} 台 · 未回報 ${data.missing.toLocaleString("zh-TW")} 台`
        : "待回報"}</span>}
    </div>
    {!data ? <p className={styles.note}>{note || "載入中…"}</p> : !data.reported ?
      <p className={styles.note}>尚未收到遊戲回報的地區。支援此功能的版本開始回報後，這裡會顯示各地區的裝置數與占比。</p>
      : <>
        <p className={styles.note}>依遊戲回報的系統地區統計，無法確認實際所在地。每個安裝只計一次，占比只計已回報的裝置。</p>
        <ul className={styles.regionList}>{rows.slice(0, 5)}</ul>
        {rows.length > 5 && <details className={styles.helpDetails}>
          <summary>其餘 {rows.length - 5} 個地區</summary>
          <ul className={styles.regionList}>{rows.slice(5)}</ul>
        </details>}
      </>}
  </article>;
}
