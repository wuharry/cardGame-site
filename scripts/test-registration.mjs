// Local browser test only. Neither the OTP provider nor the feedback form is contacted.
import { strict as assert } from "node:assert";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";
import { loadTsModule } from "./lib/load-ts-module.mjs";

const base = new URL(process.argv[2] ?? "http://127.0.0.1:3100");
assert(["localhost", "127.0.0.1"].includes(base.hostname));
const { ORIGIN, PUBLIC_KEY } = await loadTsModule(new URL("../src/data/supabase.ts", import.meta.url));
const { CONTACT_EMAIL, FEEDBACK_URL } = await loadTsModule(new URL("../src/data/site.ts", import.meta.url));
const output = process.argv[3] ?? "shots/signup";
await mkdir(output, { recursive: true });
const executablePath = process.env.CHROME_PATH ?? (process.platform === "win32"
  ? "C:/Program Files/Google/Chrome/Application/chrome.exe" : process.platform === "darwin"
    ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : "/usr/bin/google-chrome");
const browser = await chromium.launch({ executablePath, headless: true });
const email = "player@example.invalid";
const session = {
  access_token: "fixture.access.token", refresh_token: "fixture-refresh", expires_in: 3600,
  user: { id: "00000000-0000-4000-8000-000000000001", email },
};

try {
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    const page = await browser.newPage({ viewport: { width, height }, isMobile: width < 701, hasTouch: width < 701,
      reducedMotion: "reduce", serviceWorkers: "block" });
    page.setDefaultTimeout(6000);
    const errors = [], requests = [];
    page.on("pageerror", error => errors.push(error.message));
    let response = { json: {} };
    await page.route("**/*", async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin === base.origin) return route.continue();
      if (url.origin !== ORIGIN || !url.pathname.startsWith("/auth/v1/")) {
        errors.push(url.pathname);
        return route.abort();
      }
      requests.push({ path: url.pathname + url.search, method: request.method(), headers: request.headers(),
        body: request.postData() ? request.postDataJSON() : null });
      return route.fulfill({
        headers: { "access-control-allow-origin": "*" },
        ...(url.pathname.endsWith("/logout") ? { status: 204 } : response),
      });
    });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", { value: { async writeText(value) {
        if (window.copied) throw new Error("Clipboard unavailable");
        window.copied = value;
      } } });
    });
    const button = name => page.getByRole("button", { name, exact: true });
    const field = name => page.getByLabel(name, { exact: true });
    const shoot = name => page.screenshot({ path: `${output}/${name}-${width}.png` });
    await page.goto(base.href, { waitUntil: "networkidle" });
    assert.equal(await page.locator("#download a[href='/account/register']").count(), 1);
    assert.equal(await page.locator("footer a[href='/account/register']").count(), 1);
    if (width < 701) await button("開啟導覽選單").click();
    await page.locator("header").getByRole("link", { name: "回報與聯絡" }).click();
    await page.waitForURL("**/#support");
    const support = page.locator("#support");
    await support.scrollIntoViewIfNeeded();
    assert.equal(await support.getByRole("link", { name: /填寫回報表單/ }).getAttribute("href"), FEEDBACK_URL);
    assert.equal(await support.getByText(CONTACT_EMAIL, { exact: true }).getAttribute("href"), "mailto:" + CONTACT_EMAIL);
    await support.locator(".support-layout").screenshot({ path: `${output}/contact-${width}.png` });
    await button("複製信箱").click();
    await support.getByText("已複製信箱").waitFor();
    assert.equal(await page.evaluate(() => window.copied), CONTACT_EMAIL);
    await button("複製信箱").click();
    await support.getByText(/手動複製/).waitFor();
    await page.locator("header").getByRole("link", { name: "註冊帳號" }).click();
    await page.waitForURL("**/account/register");
    await field("電子信箱").waitFor();
    await page.evaluate(async () => {
      await document.fonts.ready;
      await document.querySelector("main img").decode();
    });
    await shoot("register");
    for (const w of [320, 375, 390, 768, 1000, 1001, 1151, 1440]) {
      await page.setViewportSize({ width: w, height });
      const fits = await page.evaluate(() => {
        const links = [...document.querySelectorAll("header .header-inner a,header .header-inner button")]
          .map(el => el.getBoundingClientRect()).filter(rect => rect.width);
        return document.documentElement.scrollWidth <= innerWidth &&
          links.every((rect, i) => rect.right <= innerWidth && (!i || rect.left >= links[i-1].right - 1));
      });
      assert(fits, `header and page fit at ${w}px`);
    }
    await page.setViewportSize({ width, height });
    await field("電子信箱").fill("bad@address");
    await button("寄送驗證碼").click();
    await page.getByText(/完整的電子信箱/).waitFor();
    assert.equal(requests.length, 0);
    await field("電子信箱").fill(email.toUpperCase());
    response = { status: 503, json: { message: "private-service-details" } };
    await button("寄送驗證碼").click();
    await page.getByText(/帳號服務暫時/).waitFor();
    assert(!(await page.locator("main").innerText()).includes("private-service-details"));
    response = width === 390 ? { status: 429, json: {} } : { json: {} };
    await button("寄送驗證碼").click();
    const code = field("信箱驗證碼");
    await code.waitFor();
    if (width === 390) await page.getByText(/寄送次數過多/).waitFor();
    assert.equal(requests.at(-1).path, "/auth/v1/otp");
    assert.deepEqual(requests.at(-1).body, { email, create_user: true });
    assert(await page.getByRole("button", { name: /秒後可重新寄送/ }).isDisabled());
    await shoot("verify");
    await button("更換信箱").click();
    await button("繼續輸入驗證碼").click();
    await code.fill("1234567");
    await button("確認驗證碼").click();
    await page.getByText(/請輸入信中的/).waitFor();
    assert.equal(requests.length, 2);
    response = { status: 403, json: { message: "expired" } };
    await code.fill("001234");
    await button("確認驗證碼").click();
    await page.getByText(/驗證碼錯誤或已過期/).waitFor();
    assert.deepEqual(requests.at(-1).body, { email, token: "001234", type: "email" });
    response = { json: {} };
    await page.clock.setFixedTime(new Date(Date.now() + 65000));
    await button("重新寄送驗證碼").click();
    await page.getByText(/已重新寄送，請使用最新一封信/).waitFor();
    await page.getByRole("button", { name: /秒後可重新寄送/ }).waitFor();
    assert.equal(await code.inputValue(), "");
    assert.equal(requests.at(-1).path, "/auth/v1/otp");
    response = { json: { ...session, user: { ...session.user, email: "other@example.invalid" } } };
    await code.fill("0012 3456");
    await button("確認驗證碼").click();
    await page.getByText(/無法確認驗證結果/).waitFor();
    response = { json: session };
    const logout = page.waitForResponse(r => r.url().endsWith("/logout?scope=local"));
    await button("確認驗證碼").click();
    await page.getByRole("heading", { name: "帳號已就緒" }).waitFor();
    await logout;
    await shoot("ready");
    assert.equal(requests.at(-2).path, "/auth/v1/verify");
    assert.deepEqual(requests.at(-2).body, { email, type: "email", token: "00123456" });
    assert.equal(requests.at(-1).path, "/auth/v1/logout?scope=local");
    for (const { path, headers, method } of requests) {
      assert.equal(method, "POST");
      assert.equal(headers.apikey, PUBLIC_KEY);
      assert.equal(headers.authorization, path === "/auth/v1/logout?scope=local" ? "Bearer " + session.access_token : undefined);
      assert.equal(headers.referer, undefined);
    }
    const stored = await page.evaluate(() => JSON.stringify([localStorage, sessionStorage, document.cookie, location.href, document.body.innerText]));
    for (const secret of [session.access_token, session.refresh_token, email, "00123456"]) assert(!stored.includes(secret));
    await page.locator("main").getByRole("link", { name: "下載遊戲" }).click();
    await page.waitForURL("**/#download");
    assert.deepEqual(errors, []);
    console.log(`PASS ${width}px contact, signup, rate limits, verification, local sign-out and download`);
    await page.close();
  }
} finally {
  await browser.close();
}
