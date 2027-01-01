"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { platforms, sourceFor, sourceLabels, type SiteEvent, type Source } from "@/data/site-traffic";

const pages = new Set(["/", "/guide", "/news", "/credits", "/install/android"]);
const visitKey = "deckmarch-visit";
type Visit = { source: Source; time: number };

function savedVisit(): Visit | null {
  try {
    const entry = JSON.parse(sessionStorage.getItem(visitKey) ?? "null");
    if (typeof entry?.source === "string" && Object.hasOwn(sourceLabels, entry.source)
        && Number.isFinite(entry.time)) return entry;
  } catch { /* Storage can be disabled. */ }
  return null;
}

// Independent of sign-in and the game's install ID. Never extend the seven-day lifetime.
const browserKey = "deckmarch-traffic-week";
let memory: { id: string; time: number } | null = null;
function visitor(now: number) {
  let saved = memory;
  try { saved = JSON.parse(localStorage.getItem(browserKey) ?? "null") ?? memory; } catch { /* Private browsing */ }
  if (saved && typeof saved.id === "string" && /^[0-9a-f]{64}$/.test(saved.id)
      && Number.isSafeInteger(saved.time) && now >= saved.time && now - saved.time < 7 * 86400000) return saved.id;
  const id = Array.from(crypto.getRandomValues(new Uint8Array(32)), v => v.toString(16).padStart(2, "0")).join("");
  memory = { id, time: now };
  try { localStorage.setItem(browserKey, JSON.stringify(memory)); } catch { /* Use memory */ }
  return id;
}

function report(source: Source, event: SiteEvent) {
  void fetch("/api/traffic", {
    method: "POST", credentials: "omit", referrerPolicy: "no-referrer", keepalive: true,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ p_source: source, p_event: event,
      p_key: event === "visit" || event === "view" ? visitor(Date.now()) : null }),
  }).catch(() => {}); // Never wait for analytics, navigate on its behalf or retry a possibly counted click.
}

export function SiteTraffic({ origin }: { origin: string }) {
  const path = usePathname();
  const visit = useRef<Visit | null>(null);
  const previous = useRef<string | null>(null);
  useEffect(() => {
    if (location.origin !== origin || navigator.doNotTrack === "1" ||
        ("globalPrivacyControl" in navigator && navigator.globalPrivacyControl === true)) return;
    if (!pages.has(path)) { previous.current = null; return; }
    // document.referrer belongs to the initial document, even after a client-side navigation.
    const referrer = previous.current === null ? document.referrer : "";
    const record = (click?: SiteEvent) => {
      const now = Date.now();
      const saved = visit.current ?? savedVisit();
      const incoming = sourceFor(new URL(location.href), referrer);
      const active = saved && now >= saved.time && now - saved.time < 30 * 60_000;
      const start = !active || (incoming !== "direct" && incoming !== saved.source);
      const source = start ? incoming : saved.source;
      visit.current = { source, time: now };
      try { sessionStorage.setItem(visitKey, JSON.stringify(visit.current)); } catch { /* Use memory. */ }
      if (start) report(source, "visit");
      else if (!click) report(source, "view");
      if (click) report(source, click);
    };
    if (previous.current !== path) {
      previous.current = path;
      record();
    }
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || (event.type === "auxclick" ? event.button !== 1 : event.button !== 0)) return;
      const link = event.target instanceof Element && event.target.closest<HTMLAnchorElement>("a[data-download-platform][href]");
      const platform = link && link.dataset.downloadPlatform;
      if (platform && (platform === "mirror" || Object.hasOwn(platforms, platform))) record(platform as SiteEvent);
    };
    document.addEventListener("click", onClick);
    document.addEventListener("auxclick", onClick);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("auxclick", onClick);
    };
  }, [path, origin]);
  return null;
}
