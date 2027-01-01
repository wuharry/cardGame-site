import { strict as assert } from "node:assert";
import { loadTsModule } from "./lib/load-ts-module.mjs";

const source = await loadTsModule(new URL("../src/data/site-traffic.ts", import.meta.url));
const { POST } = await loadTsModule(new URL("../src/app/api/traffic/route.ts", import.meta.url), {
  "@/data/site-traffic": source, "@/data/supabase": { ORIGIN: "https://fixture.invalid", PUBLIC_KEY: "fixture" },
});
process.env.VERCEL_ENV = "production";
process.env.DECKMARCH_TRAFFIC_KEY = "f".repeat(48);
const calls = [];
let status = 204;
globalThis.fetch = async (url, options) => {
  calls.push({ url, headers: options.headers, data: JSON.parse(options.body) });
  if (status === 0) throw new Error("timeout");
  return new Response(null, { status: url.endsWith("tcg_report_site_event") ? 204 : status });
};
const send = async (data, extra = {}) => (await POST(new Request("https://fixture.invalid/api/traffic", {
  method: "POST", headers: { "content-type": "application/json", ...extra }, body: JSON.stringify(data),
}))).status;
const visit = { p_source: "baha", p_event: "visit", p_key: "0".repeat(64) };
const game = { p_event: "match", p_key: "a".repeat(64) };
assert.equal(await send(visit, { "x-vercel-ip-country": "tw", "x-forwarded-for": "192.0.2.1",
  cookie: "private", authorization: "fixture" }), 204);
assert.deepEqual(calls[0].data, { ...visit, p_country: "TW" });
assert.deepEqual(Object.keys(calls[0].headers).sort(), ["Content-Type", "apikey", "x-deckmarch-traffic"]);
for (const p_event of ["launch", "ready", "tutorial", "match"]) {
  assert.equal(await send({ ...game, p_event }, { "x-vercel-ip-country": "bad" }), 204);
  assert.deepEqual(calls.at(-1).data, { p_key: game.p_key, p_source: null, p_event, p_country: "ZZ" });
}
const n = calls.length;
for (const bad of [{ ...game, p_country: "US" }, { ...game, p_source: "direct" },
  { ...game, p_key: "too short" }, { ...visit, p_source: "constructor" }, { ...visit, p_event: "windows" },
  { ...game, p_key: "a".repeat(600) }]) assert.equal(await send(bad), 400);
for (const header of ["dnt", "sec-gpc"]) assert.equal(await send(visit, { [header]: "1" }), 204);
assert.equal(await send(game, { "sec-fetch-site": "cross-site" }), 403);
process.env.VERCEL_ENV = "preview";
assert.equal(await send(visit), 204);
assert.equal(calls.length, n);
process.env.VERCEL_ENV = "production";
const download = { ...visit, p_event: "android", p_key: null };
status = 404;
assert.equal(await send(download), 204);
assert.deepEqual(calls.at(-1).data, { p_source: "baha", p_event: "android" });
status = 0;
assert.equal(await send(download), 503);
assert.equal(calls.length, n + 3);
delete process.env.DECKMARCH_TRAFFIC_KEY;
status = 204;
assert.equal(await send(game), 503);
assert.equal(await send(visit), 204);
assert.equal(calls.length, n + 4);
console.log("PASS country gateway, fixed fields, privacy signals, country fallback, no replay on timeout");
