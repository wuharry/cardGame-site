import { chromium } from "playwright-core";
import { strict as assert } from "node:assert";
import { loadTsModule } from "./lib/load-ts-module.mjs";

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
  assert.equal(await page.locator('link[rel="icon"][sizes="any"]').getAttribute("href"), "/favicon.ico");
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
  const { BUILDS, RELEASE_BASE } = await loadTsModule(new URL("../src/data/releases.ts", import.meta.url));
  const apk = BUILDS.find(build => build.id === "android");
  assert.equal(apk?.status, "available");
  assert.match(apk.file, /^TwilightCodex-Android-[A-Za-z0-9._-]+\.apk$/);
  assert.match(apk.sha256, /^[a-f0-9]{64}$/);
  const source = apk.releaseBase ?? RELEASE_BASE;
  assert.match(source, /^https:\/\/github\.com\/wuharry\/twilight-codex-downloads\/releases\/download\/[A-Za-z0-9._-]+$/);
  const expected = apk.websiteDelivery === "static-apk"
    ? `/downloads/android/${apk.sha256}/${apk.file}` : `${source}/${apk.file}`;
  assert.equal(await androidDownload.getAttribute("href"), expected, "Mobile link targets this release's APK");
  assert.equal(await androidDownload.getAttribute("download"), apk.file);
  // Exercise a touch hit on the rendered link without fetching the APK.
  await androidDownload.evaluate(link => link.addEventListener("click", event => {
    event.preventDefault();
    if (event.isTrusted) link.dataset.tappedHref = link.getAttribute("href");
  }, { once: true }));
  await androidDownload.tap({ timeout: 5000 });
  assert.equal(await androidDownload.getAttribute("data-tapped-href"), expected, "A finger tap reaches the APK link");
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
  await page.goBack(); await page.waitForURL("**/guide");
  assert.equal(await page.locator(".site-header").evaluate(el => getComputedStyle(el).position), "sticky");
  await page.goForward(); await page.waitForURL("**/#main-content");
  assert.equal(await page.locator(".site-header").evaluate(el => getComputedStyle(el).position), "sticky");
  // Do not race browser history scroll restoration against a new fragment.
  // Verify the forward destination first, then start deep links in a fresh document.
  await page.waitForFunction(() => {
    const hero = document.querySelector(".hero-copy h1")?.getBoundingClientRect();
    return hero && hero.top >= 0 && hero.bottom < innerHeight;
  }, null, { timeout: 10000 });
  await page.reload({ waitUntil: "networkidle" });
  for (const id of ["cards", "arenas", "download", "support"]) {
    await page.goto(`${base}/#${id}`, { waitUntil: "networkidle" });
    // A same-document fragment navigation need not start any network work;
    // observe its rendered destination instead of assuming networkidle implies it.
    await page.waitForFunction(id => {
      const rect = document.querySelector(`#${id} h2`)?.getBoundingClientRect();
      return rect && rect.bottom > 0 && rect.top < innerHeight;
    }, id, { timeout: 10000 }).catch(async error => {
      console.error("Anchor did not settle", id, page.url(), await page.locator(`#${id} h2`).first().boundingBox());
      throw error;
    });
    const target = await page.locator(`#${id} h2`).first().evaluate(el => {
      const rect = el.getBoundingClientRect(); return { top: rect.top, bottom: rect.bottom, viewport: innerHeight };
    });
    assert(target.bottom > 0 && target.top < target.viewport, `${id} deep link reveals the actual section heading`);
  }
  for (const id of ["cards", "arenas", "download", "support"]) {
    if (id === "download") {
      await page.locator(".site-header a.header-download").tap();
    } else {
      await page.getByRole("button", { name: "開啟導覽選單" }).tap();
      await page.getByRole("navigation", { name: "手機導覽" }).locator(`a[href="/#${id}"]`).tap();
    }
    await page.waitForURL(`**/#${id}`);
    await page.waitForFunction(id => {
      const heading = document.querySelector(`#${id} h2`)?.getBoundingClientRect();
      const header = document.querySelector(".site-header").getBoundingClientRect();
      return heading && heading.top >= header.bottom - 1 && heading.bottom <= innerHeight;
    }, id, { timeout: 5000 });
  }
  console.log("PASS touch navigation to cards, arenas, download and support");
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
  await normal.locator("#support").scrollIntoViewIfNeeded();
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
      await link.tap(); await p.waitForURL("**/#download"); await link.tap();
    }],
    ["/guide → /#download", async p => {
      await p.goto(base + "/guide", { waitUntil: "load" });
      await p.locator('main a[href="/#download"]').first().tap(); await p.waitForURL("**/#download");
    }],
    // Screen readers and voice control may send only a click, with no pointer or key event.
    ["/guide → /#download (click only)", async p => {
      // Exercise the client-side click handler after hydration. A native cold
      // navigation is covered separately and may replace the whole document.
      await p.goto(base + "/guide", { waitUntil: "networkidle" });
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
