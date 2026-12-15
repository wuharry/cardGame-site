import { chromium } from "playwright-core";
import { strict as assert } from "node:assert";

const base = process.argv[2] ?? "http://localhost:3100";
const executablePath = process.env.CHROME_PATH ?? (process.platform === "darwin"
  ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
  : "C:/Program Files/Google/Chrome/Application/chrome.exe");
const browser = await chromium.launch({ executablePath, headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  // Font failure must never hide page content or break controls.
  await page.route("**/*.woff2", r => r.abort());
  const externalFonts = [];
  page.on("request", request => { if (/fonts\.(googleapis|gstatic)\.com/.test(request.url())) externalFonts.push(request.url()); });
  for (const path of ["/", "/guide", "/news", "/credits", "/install/android"]) {
    await page.goto(base + path, { waitUntil: "networkidle" });
    assert(await page.locator("h1").isVisible(), `${path} content is visible without downloaded fonts`);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${path} horizontal overflow`);
    console.log("PASS mobile 390×844", path, "content readable with unavailable fonts");
  }
  await page.goto(base + "/", { waitUntil: "networkidle" });
  assert.equal(await page.locator('link[rel="apple-touch-icon"]').getAttribute("href"), "/apple-icon.png");
  assert.equal(await page.locator('link[rel="icon"][sizes="512x512"]').getAttribute("href"), "/icon.png");
  assert(await page.locator(".site-header img.brand-mark").evaluate(el => el.complete && el.naturalWidth > 0), "Paper-raven brand mark loads");
  assert(await page.evaluate(() => document.querySelectorAll('link[rel="preload"][as="font"]').length <= 1), "Only the display font may be globally preloaded");
  assert(await page.evaluate(() => document.querySelectorAll('link[rel="stylesheet"]').length === 0), "Cold first paint uses styles delivered with HTML");
  assert.equal(await page.locator(".hero-backdrop").getAttribute("fetchpriority"), "high");
  assert(new URL(await page.locator(".hero-backdrop").getAttribute("src"), base).searchParams.get("q") === "35", "Decorative hero uses the lighter image quality");
  await page.getByRole("button", { name: "開啟導覽選單" }).click();
  assert(await page.getByRole("navigation", { name: "手機導覽" }).isVisible());
  await page.getByRole("button", { name: "關閉導覽選單" }).click();
  await page.getByRole("button", { name: /冰原/ }).click();
  assert((await page.locator("#arena-preview img").getAttribute("src")).includes("arena-frostlands"));
  const androidDownload = page.getByRole("link", { name: /^下載 Android APK/ });
  assert(await androidDownload.isVisible(), "Available Android offers a real download link");
  assert.match(await androidDownload.getAttribute("href"), /^\/downloads\/android\/[a-f0-9]{64}\/TwilightCodex-Android-[A-Za-z0-9._-]+\.apk$/,
    "The link identifies the verified static APK, rather than an unavailable-platform button");
  await page.getByRole("button", { name: /秘術/ }).click();
  assert.equal(await page.getByRole("button", { name: /秘術/ }).getAttribute("aria-pressed"), "true");
  // CSS inlining must also work after client navigation and back/forward.
  await page.getByRole("button", { name: "開啟導覽選單" }).click();
  await page.getByRole("navigation", { name: "手機導覽" }).getByRole("link", { name: "新手指南", exact: true }).click();
  await page.waitForURL("**/guide");
  assert(await page.locator(".subpage-heading h1").isVisible());
  assert.equal(await page.locator(".site-header").evaluate(el => getComputedStyle(el).position), "sticky");
  await page.getByRole("link", { name: "紙鴉牌首頁", exact: true }).click();
  await page.waitForURL("**/#main-content");
  assert(await page.locator(".hero-copy h1").isVisible());
  // History changes the URL before React swaps pages. Both pages have the same
  // sticky header and a #cards section, so verify the destination before jumping.
  await page.goBack(); await page.waitForURL("**/guide");
  await page.locator(".subpage-heading h1").waitFor({ state: "visible" });
  assert.equal(await page.locator(".site-header").evaluate(el => getComputedStyle(el).position), "sticky");
  await page.goForward(); await page.waitForURL("**/#main-content");
  await page.locator(".hero-copy h1").waitFor({ state: "visible" });
  assert.equal(await page.locator(".site-header").evaluate(el => getComputedStyle(el).position), "sticky");
  // Chrome can still be restoring the previous scroll position after goForward.
  // Check the home heading is on screen and stable before testing new fragments.
  await page.waitForFunction(async () => {
    const heading = document.querySelector(".hero-copy h1");
    if (!heading) return false;
    const { top, bottom } = heading.getBoundingClientRect();
    if (bottom <= 0 || top >= innerHeight) return false;
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    return heading.isConnected && heading.getBoundingClientRect().top === top;
  });
  for (const id of ["cards", "arenas", "download", "support"]) {
    await page.goto(`${base}/#${id}`, { waitUntil: "networkidle" });
    // A same-document fragment navigation need not start any network work;
    // observe its rendered destination instead of assuming networkidle implies it.
    await page.waitForFunction(id => {
      const rect = document.querySelector(`#${id} h2`)?.getBoundingClientRect();
      return rect && rect.bottom > 0 && rect.top < innerHeight;
    }, id, { timeout: 10000 });
    const target = await page.locator(`#${id} h2`).first().evaluate(el => {
      const rect = el.getBoundingClientRect(); return { top: rect.top, bottom: rect.bottom, viewport: innerHeight };
    });
    assert(target.bottom > 0 && target.top < target.viewport, `${id} deep link reveals the actual section heading`);
  }
  await page.goto(base + "/", { waitUntil: "networkidle" });
  for (const viewport of [{ width: 844, height: 390 }, { width: 1440, height: 900 }]) {
    await page.setViewportSize(viewport);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    console.log("PASS responsive", JSON.stringify(viewport));
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(externalFonts, []);
  console.log("PASS mobile navigation/history, card and gallery switching, deep links, APK gate and no runtime errors");

  // Measure actual delivery in a fresh context, without the failure fixture.
  const normal = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await normal.goto(base + "/", { waitUntil: "networkidle" });
  const firstScreenFonts = await normal.evaluate(() => performance.getEntriesByType("resource")
    .filter(entry => entry.name.includes("noto-serif-tc-site-") && entry.name.endsWith(".woff2"))
    .map(entry => ({ name: entry.name, bytes: entry.encodedBodySize })));
  assert.equal(firstScreenFonts.length, 0, "Mobile first screen uses installed Chinese fonts without downloading subsets");
  for (const platform of ["windows", "macos", "linux", "android"]) {
    const card = normal.locator("#download-" + platform);
    await card.scrollIntoViewIfNeeded();
    const size = card.getByText(/^首次另下載約 [0-9]+ MB 的美術與音效。$/);
    assert(await size.isVisible(), platform + " shows the extra download without opening details");
    assert(await card.getByText(/^First launch adds about [0-9]+ MB of art and audio\.$/).isVisible());
    const hintId = await size.getAttribute("id");
    assert.ok(hintId);
    assert.equal(await card.locator("a[download]").first().getAttribute("aria-describedby"), hintId);
  }
  await normal.locator("#support").scrollIntoViewIfNeeded();
  const support = await normal.locator("#support").innerText();
  assert.match(support, /可匿名填寫/);
  assert.doesNotMatch(support, /暮色秘典/);
  console.log("PASS first-launch sizes on four platforms and feedback form description");
  await normal.waitForLoadState("networkidle");
  await normal.evaluate(() => document.fonts.ready);
  assert(await normal.evaluate(() => performance.getEntriesByType("resource").filter(entry => entry.name.includes("noto-serif-tc-site-") && entry.name.endsWith(".woff2")).length === 0), "Mobile scrolling keeps using installed Chinese fonts");
  assert(!(await normal.locator("#support h2").evaluate(el => getComputedStyle(el).fontFamily)).includes("Noto Serif TC"));
  console.log("PASS mobile Chinese font budget before and after scrolling");
  await normal.close();

  const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await desktop.goto(base + "/", { waitUntil: "networkidle" });
  await desktop.evaluate(() => document.fonts.ready);
  assert((await desktop.locator(".hero-copy h1").evaluate(el => getComputedStyle(el).fontFamily)).includes("Noto Serif TC"), "Desktop retains the original Chinese typography");
  assert(await desktop.evaluate(() => performance.getEntriesByType("resource").some(entry => entry.name.includes("noto-serif-tc-site-"))), "Desktop loads the original Chinese fonts");
  await desktop.close();

  // Estimated offscreen heights once pushed #download away after arrival (10/19).
  // Keep sampling past the jump and the font swap, not only at click time.
  const downloadTop = p => p.evaluate(() => Math.round(document.querySelector("#download h2").getBoundingClientRect().top));
  for (const [name, arrive] of [
    ["cold /#download", async p => { await p.goto(base + "/#download", { waitUntil: "commit" }); await p.waitForSelector("#download h2"); }],
    ["header download ×2", async p => {
      await p.goto(base + "/", { waitUntil: "load" });
      const link = p.locator(".site-header a.header-download");
      await link.click(); await p.waitForTimeout(300); await link.click();
    }],
    ["/guide → /#download", async p => {
      await p.goto(base + "/guide", { waitUntil: "load" });
      await p.locator('main a[href="/#download"]').first().click(); await p.waitForURL("**/#download");
    }],
    // Screen readers and voice control may send only a click, with no pointer or key event.
    ["/guide → /#download (click only)", async p => {
      await p.goto(base + "/guide", { waitUntil: "load" });
      await p.locator('main a[href="/#download"]').first().dispatchEvent("click"); await p.waitForURL("**/#download");
      assert(await p.evaluate(() => document.documentElement.hasAttribute("data-full-layout")), "A click alone restores real section heights");
    }],
  ]) {
    const jump = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await arrive(jump);
    const tops = [await downloadTop(jump)];
    for (const wait of [1000, 2000]) { await jump.waitForTimeout(wait); tops.push(await downloadTop(jump)); }
    await jump.evaluate(() => document.fonts.ready); await jump.waitForLoadState("networkidle"); tops.push(await downloadTop(jump));
    assert(tops.every(top => top >= 0 && top < 844 && Math.abs(top - tops[0]) <= 4), `${name} keeps #download in view: ${tops}`);
    await jump.close();
  }
  console.log("PASS #download stays in place after cold fragment, repeated clicks, cross-page jump and font swap");
} finally { await browser.close(); }
