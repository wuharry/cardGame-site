"use client";

import { useLayoutEffect } from "react";

// "click" covers assistive tech that activates links without pointer or key events.
const EVENTS = ["pointerdown", "keydown", "touchstart", "wheel", "click"] as const;

/**
 * Only a cold visit to the homepage without a fragment needs deferred layout.
 * On other entry pages a Next Link can navigate during hydration, before click
 * listeners attach. Its pushState doesn't set :target on the destination.
 */
export function LayoutOnInteraction() {
  // A link can already receive clicks during hydration, before passive effects run.
  useLayoutEffect(() => {
    const release = () => {
      document.documentElement.dataset.fullLayout = "";
      for (const type of EVENTS) window.removeEventListener(type, release, true);
    };
    if (window.location.pathname !== "/" || window.location.hash) {
      release();
      return;
    }
    for (const type of EVENTS) window.addEventListener(type, release, { capture: true, passive: true });
    return () => { for (const type of EVENTS) window.removeEventListener(type, release, true); };
  }, []);
  return null;
}
