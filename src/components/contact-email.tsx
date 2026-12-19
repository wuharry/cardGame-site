"use client";

import { useState } from "react";
import { CONTACT_EMAIL } from "@/data/site";

export function ContactEmail() {
  const [status, setStatus] = useState("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(CONTACT_EMAIL);
      setStatus("已複製信箱");
    } catch {
      setStatus("請選取上方信箱地址，手動複製。");
    }
  }

  return (
    <div className="mt-7">
      <h3 className="text-sm text-quill">開發者 Harvey 的聯絡信箱</h3>
      <div className="flex flex-wrap items-center gap-x-4">
        <a href={`mailto:${CONTACT_EMAIL}`} className="inline-flex min-h-11 items-center text-lg text-brass-hi underline underline-offset-4 [overflow-wrap:anywhere]">{CONTACT_EMAIL}</a>
        <button type="button" onClick={copy} className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm text-parchment hover:text-brass-hi">
          <svg aria-hidden="true" viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5">
            <rect x="7" y="7" width="10" height="11" rx="1.5" />
            <path d="M13 5V3.5A1.5 1.5 0 0 0 11.5 2h-8A1.5 1.5 0 0 0 2 3.5v8A1.5 1.5 0 0 0 3.5 13H5" />
          </svg>
          複製信箱
        </button>
      </div>
      <p className="text-sm text-quill">
        <span role="status" className="mr-2 text-brass-hi empty:mr-0">{status}</span>
        請勿寄送密碼或驗證碼。
      </p>
    </div>
  );
}
