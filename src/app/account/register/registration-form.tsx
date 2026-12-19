"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { DownloadLink } from "@/components/download-link";
import { RegistrationError, sendCode, verifyCode } from "./registration-api";

const field = "mt-2 block min-h-13 w-full border border-brass/55 bg-ink/80 px-4 text-lg text-parchment placeholder:text-quill/70";
const action = "press-button press-button-primary mt-5 flex min-h-13 w-full cursor-pointer items-center justify-center bg-brass-hi px-4 py-3 font-bold tracking-widest text-ink hover:bg-parchment disabled:cursor-wait disabled:opacity-65";
const secondary = "min-h-11 cursor-pointer text-sm text-brass-hi underline underline-offset-4 disabled:cursor-default disabled:text-quill disabled:no-underline";
const title = { email: "註冊遊戲帳號", code: "驗證信箱", ready: "帳號已就緒" };

export function RegistrationForm() {
  const [step, setStep] = useState<keyof typeof title>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState<"send" | "verify" | null>(null);
  const [lastRequest, setLastRequest] = useState({ address: "", retryAt: 0 });
  const [seconds, setSeconds] = useState(0);
  const pending = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const address = email.trim().toLowerCase();
  const resume = address === lastRequest.address && seconds > 0;

  useEffect(() => {
    if (!lastRequest.retryAt) return;
    const interval = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((lastRequest.retryAt - Date.now()) / 1000));
      setSeconds(remaining);
      if (!remaining) window.clearInterval(interval);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [lastRequest]);

  useEffect(() => {
    if (step === "ready") heading.current?.focus();
    else if (lastRequest.address) input.current?.focus();
  }, [step, lastRequest]);

  async function run(task: "send" | "verify") {
    if (pending.current) return;
    setError("");
    setNotice("");
    if (task === "send" && resume) {
      setStep("code");
      return;
    }
    pending.current = true;
    setBusy(task);
    try {
      if (task === "send") {
        await sendCode(address);
        setCode("");
        if (step === "code") setNotice("已重新寄送，請使用最新一封信的驗證碼。");
        waitForCode();
      } else {
        await verifyCode(address, code);
        setStep("ready");
        setEmail("");
        setCode("");
        setLastRequest({ address: "", retryAt: 0 });
      }
    } catch (err) {
      // A recent request in the game may already have delivered a valid code.
      if (task === "send" && err instanceof RegistrationError && err.rateLimited) waitForCode();
      setError(err instanceof RegistrationError ? err.message : "連線未完成，請檢查網路後再試。");
    } finally {
      pending.current = false;
      setBusy(null);
    }
  }

  function waitForCode() {
    setEmail(address);
    setLastRequest({ address, retryAt: Date.now() + 60000 });
    setSeconds(60);
    setStep("code");
  }

  return <div className="max-w-md">
    <h1 ref={heading} tabIndex={-1} className="font-serif text-[clamp(2rem,4vw,3rem)] font-bold tracking-wider text-parchment outline-none">
      {title[step]}
    </h1>
    {step === "ready" ? <>
      <p className="mt-5 leading-8">信箱已驗證。打開紙鴉牌，從主選單的「玩家資料」進入「帳號管理」，用同一個信箱登入。</p>
      <p className="mt-4 leading-7 text-quill">使用驗證碼登入時，請在遊戲裡取得新碼。剛才的驗證碼已經用過了。</p>
      <DownloadLink className={action}>下載遊戲</DownloadLink>
    </> : <>
      <p className="mt-4 leading-7 text-quill" id="instructions">
        {step === "email" ? <>
          用信箱免費註冊，和朋友線上對戰。<br />
          單人試玩可直接使用遊客身分。
        </> : <>
          請在此頁輸入寄到 <strong className="break-all text-parchment">{address}</strong> 的最新註冊驗證碼。若收到登入信，代表已有帳號，也可直接回遊戲登入。
        </>}
      </p>
      <form className="mt-7" noValidate aria-busy={!!busy} onSubmit={(event) => {
        event.preventDefault();
        void run(step === "email" ? "send" : "verify");
      }}>
        <label className="block font-semibold" htmlFor="registration-input">{step === "email" ? "電子信箱" : "信箱驗證碼"}</label>
        {step === "email" ? (
          <input key="email" type="email" autoComplete="email" maxLength={254} placeholder="name@example.com"
            className={field} ref={input} id="registration-input" required readOnly={!!busy} value={email}
            aria-describedby="instructions registration-error"
            onChange={e => { setEmail(e.target.value); setError(""); }} />
        ) : (
          <input key="code" inputMode="numeric" autoComplete="one-time-code" placeholder="6 或 8 位數字"
            className={field} ref={input} id="registration-input" required readOnly={!!busy} value={code}
            aria-describedby="instructions registration-error"
            onChange={e => { setCode(e.target.value.replace(/\s/g, "")); setError(""); }} />
        )}
        <p role="alert" id="registration-error" className="mt-3 text-sm text-red-200 empty:hidden">{error}</p>
        <p role="status" className="mt-3 text-sm text-brass-hi empty:hidden">{notice}</p>
        <button type="submit" className={action} disabled={!!busy}>
          {busy === "send" ? "寄送中…" : busy === "verify" ? "驗證中…" :
            step === "code" ? "確認驗證碼" : resume ? "繼續輸入驗證碼" : "寄送驗證碼"}
        </button>
        {step === "email" ? (
          <Link href="/privacy" className="mt-1 inline-flex min-h-11 items-center text-sm text-quill underline underline-offset-4">隱私權政策</Link>
        ) : (
          <div className="mt-2 flex flex-wrap justify-between gap-x-3">
            <button type="button" className={secondary} disabled={!!busy}
              onClick={() => { setCode(""); setError(""); setNotice(""); setStep("email"); }}>更換信箱</button>
            <button type="button" className={secondary} disabled={!!busy || seconds > 0} onClick={() => void run("send")}>
              {seconds > 0 ? `${seconds} 秒後可重新寄送` : "重新寄送驗證碼"}
            </button>
          </div>
        )}
      </form>
      <p className="mt-5 border-t border-rule pt-5 text-sm leading-7 text-quill">
        {step === "email" ? "已有帳號？直接在遊戲的「玩家資料」→「帳號管理」登入即可。" :
          <>收不到信？請檢查垃圾郵件，或到<Link href="/#support" className="text-brass-hi underline underline-offset-4">聯絡頁面</Link>回報。請勿提供密碼或驗證碼。</>}
      </p>
    </>}
  </div>;
}
