import { strict as assert } from "node:assert";

// The isolated build points both the canonical origin and Supabase at loopback.
export async function testSiteTraffic(browser, origin) {
  const context = await browser.newContext();
  const events = [];
  let browserId;
  const report = "**/api/traffic";
  try {
    await context.route("**/*", async route => {
      const request = route.request(), url = new URL(request.url());
      if (url.pathname === "/api/traffic") {
        assert.equal(url.origin, origin);
        assert.equal(request.headers().authorization, undefined);
        events.push(request.postDataJSON());
        // Even a failed reporting service must not interfere with a direct download.
        return route.fulfill({ status: 503 });
      }
      if (/\.(zip|apk)$/i.test(url.pathname)) {
        return route.fulfill({ body: "fixture", headers: { "Content-Disposition": "attachment; filename=test.zip" } });
      }
      if (url.origin !== origin) return route.abort();
      return route.continue();
    });
    const page = await context.newPage();
    const action = async (run, event, source = "baha") => {
      const request = page.waitForRequest(report, { timeout: 7000 });
      await run();
      const sent = (await request).postDataJSON();
      if (event === "visit") browserId = sent.p_key;
      const key = ["visit", "view"].includes(event) ? browserId : null;
      assert.match(browserId, /^[a-f0-9]{64}$/);
      assert.deepEqual(sent, { p_source: source, p_event: event, p_key: key });
    };
    await action(() => page.goto(origin + "/?utm_source=baha&private=never-report"), "visit");
    await action(() => page.reload(), "view");
    await page.locator(".header-download").click();
    const download = page.waitForEvent("download");
    await action(() => page.locator('[data-download-platform="windows"]').first().click(), "windows");
    assert.match((await download).url(), /\.zip$/i);
    await action(() => page.goto(origin + "/install/android"), "view");
    const apk = page.waitForEvent("download");
    await action(() => page.locator('[data-download-platform="android"]').first().click(), "android");
    assert.match((await apk).url(), /\.apk$/i);
    await action(() => page.goto(origin + "/?utm_source=jp_group"), "visit", "jp_group");
    await action(() => page.reload(), "view", "jp_group");
    await action(() => page.goto(origin + "/install/android"), "view", "jp_group");
    const groupApk = page.waitForEvent("download");
    await action(() => page.locator('[data-download-platform="android"]').first().click(), "android", "jp_group");
    assert.match((await groupApk).url(), /\.apk$/i);
    // Change communities within one tab. A reload must retain the latest source.
    for (const source of ["game_dev", "indie_games"]) {
      await action(() => page.goto(origin + "/?utm_source=" + source), "visit", source);
      await action(() => page.reload(), "view", source);
      const file = page.waitForEvent("download");
      await action(() => page.locator('[data-download-platform="windows"]').first().click(), "windows", source);
      assert.match((await file).url(), /\.zip$/i);
    }
    await page.goto(origin + "/admin", { waitUntil: "networkidle" });
    await page.goto(origin + "/account/register", { waitUntil: "networkidle" });
    await page.goto(origin + "/account/delete", { waitUntil: "networkidle" });
    await page.addInitScript(() => Object.defineProperty(navigator, "globalPrivacyControl", { value: true }));
    await page.goto(origin + "/guide", { waitUntil: "networkidle" });
    assert.deepEqual(events.map(e => e.p_event), ["visit", "view", "windows", "view", "android", "visit", "view", "view", "android",
      "visit", "view", "windows", "visit", "view", "windows"]);
    console.log("PASS visit deduplication, tagged traffic, private pages, GPC, direct downloads during reporting outage");
  } finally { await context.close(); }
}
