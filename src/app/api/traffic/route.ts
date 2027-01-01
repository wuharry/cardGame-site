import { ORIGIN, PUBLIC_KEY } from "@/data/supabase";
import { sourceLabels, platforms } from "@/data/site-traffic";

const game = new Set(["launch", "ready", "tutorial", "match"]);
const site = new Set(["visit", "view", "mirror", ...Object.keys(platforms)]);
const reply = (status: number) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });

async function readEvent(request: Request) {
  const max = 512;
  if (!request.body || Number(request.headers.get("content-length")) > max ||
      request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") return null;
  const reader = request.body.getReader();
  const buffer = new Uint8Array(max);
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (length + value.length > max) { await reader.cancel(); return null; }
    buffer.set(value, length);
    length += value.length;
  }
  const data = JSON.parse(new TextDecoder().decode(buffer.subarray(0, length)));
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const { p_source, p_event, p_key } = data;
  const fromGame = game.has(p_event);
  if (fromGame ? Object.keys(data).length !== 2 || p_source !== undefined :
    !site.has(p_event) || typeof p_source !== "string" || !Object.hasOwn(sourceLabels, p_source) ||
    Object.keys(data).length !== 3) return null;
  if (fromGame || p_event === "visit" || p_event === "view") {
    if (typeof p_key !== "string" || !/^[a-f0-9]{64}$/.test(p_key)) return null;
  } else if (p_key !== null) return null;
  return { p_source: p_source ?? null, p_event, p_key, fromGame };
}

export async function POST(request: Request) {
  const headers = request.headers;
  if (headers.get("dnt") === "1" || headers.get("sec-gpc") === "1" || process.env.VERCEL_ENV === "preview")
    return reply(204);
  if (headers.get("sec-fetch-site") === "cross-site") return reply(403);
  const input = await readEvent(request).catch(() => null);
  if (!input) return reply(400);
  const { p_source, p_event, p_key, fromGame } = input;
  const code = headers.get("x-vercel-ip-country")?.toUpperCase();
  const p_country = code && /^[A-Z]{2}$/.test(code) ? code : "ZZ";
  const key = process.env.DECKMARCH_TRAFFIC_KEY;
  const rpc = (name: string, body: object, ingest?: string) =>
    fetch(ORIGIN + "/rest/v1/rpc/" + name, {
      method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(4000),
      headers: { apikey: PUBLIC_KEY, "Content-Type": "application/json",
        ...(ingest ? { "x-deckmarch-traffic": ingest } : {}) },
      body: JSON.stringify(body),
    });
  try {
    if (key) {
      const result = await rpc("tcg_report_country_event", { p_source, p_event, p_key, p_country }, key);
      if (result.ok) return reply(204);
      // Only an absent/denied RPC is safe to retry. A timeout could have committed a click.
      if (![401, 403, 404].includes(result.status)) return reply(503);
    }
    if (fromGame) return reply(503);
    const legacy = await rpc("tcg_report_site_event", { p_source, p_event });
    return reply(legacy.ok ? 204 : 503);
  } catch { return reply(503); }
}
