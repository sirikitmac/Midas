"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/format";

/**
 * Launch screen, shown once per browser tab.
 * Sequence: the M scales in from a blur, the lime sparkle pops in, a shine sweeps
 * across, "Midas" types in letter by letter, the tagline fades up, then the whole
 * screen fades out with a slight zoom. Click or tap anywhere to skip.
 *
 * The <script> in layout.tsx adds `intro-seen` to <html> before first paint when the
 * intro already ran in this tab, so returning visitors never see a flash of it.
 */
const KEY = "midas:intro-seen";
const DURATION = 1400; // ms, crisp non-bloated launch intro

export default function Splash() {
  const [phase, setPhase] = useState<"in" | "out" | "done">("in");

  useEffect(() => {
    const forced = new URLSearchParams(window.location.search).has("intro");
    const onWelcome = window.location.pathname === "/";
    if (!forced && (!onWelcome || document.documentElement.classList.contains("intro-seen"))) {
      setPhase("done");
      return;
    }
    try {
      sessionStorage.setItem(KEY, "1");
    } catch {
      /* storage blocked: just play it */
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Enter" || e.key === " ") {
        setPhase("done");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    const out = window.setTimeout(() => setPhase("out"), DURATION - 400);
    const done = window.setTimeout(() => setPhase("done"), DURATION);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.clearTimeout(out);
      window.clearTimeout(done);
    };
  }, []);

  if (phase === "done") return null;

  return (
    <div
      role="dialog"
      aria-label="Midas launch screen"
      onClick={() => setPhase("done")}
      className={cn("splash fixed inset-0 z-[9999] grid cursor-pointer place-items-center bg-ink", phase === "out" && "splash-out")}
    >
      <div className="splash-glow pointer-events-none absolute inset-0" />
      <div className="relative flex flex-col items-center">
        <svg viewBox="0 0 478 380" className="h-[84px] w-[106px] overflow-visible">
          <defs>
            <clipPath id="splash-m-clip">
              <path d="M0 0H118L237 265 355 0H478V380H392V117L275 380H204L85 117V380H0Z" />
            </clipPath>
            <linearGradient id="splash-shine-grad" x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" stopColor="#fff" stopOpacity="0" />
              <stop offset="0.5" stopColor="#fff" stopOpacity="0.9" />
              <stop offset="1" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path className="splash-m" fill="#F5F5F7" d="M0 0H118L237 265 355 0H478V380H392V117L275 380H204L85 117V380H0Z" />
          <g clipPath="url(#splash-m-clip)">
            <rect className="splash-shine" x="-160" y="-40" width="160" height="460" fill="url(#splash-shine-grad)" />
          </g>
          <g className="splash-arcs" stroke="#C6F432" strokeWidth="10" strokeLinecap="round" fill="none">
            <line className="splash-arc" x1="301" y1="11" x2="322" y2="-14" style={{ animationDelay: "1.15s" }} />
            <line className="splash-arc" x1="332" y1="109" x2="364" y2="118" style={{ animationDelay: "1.22s" }} />
            <line className="splash-arc" x1="151" y1="52" x2="121" y2="41" style={{ animationDelay: "1.3s" }} />
            <line className="splash-arc" x1="192" y1="166" x2="176" y2="194" style={{ animationDelay: "1.18s" }} />
            <line className="splash-arc" x1="301" y1="11" x2="322" y2="-14" style={{ animationDelay: "1.62s" }} />
            <line className="splash-arc" x1="151" y1="52" x2="121" y2="41" style={{ animationDelay: "1.7s" }} />
          </g>
          <path
            className="splash-spark"
            fill="#C6F432"
            d="M278 0C268 34 262 62 293 93 260 104 232 138 215 168 220 130 214 104 187 85 222 72 250 40 278 0Z"
          />
        </svg>
        <p className="num mt-6 flex text-[34px] font-bold tracking-[-0.03em]">
          {"Midas".split("").map((ch, i) => (
            <span key={i} className="splash-letter" style={{ animationDelay: `${700 + i * 55}ms` }}>
              {ch}
            </span>
          ))}
        </p>
        <p className="splash-tag mt-1.5 text-sm font-medium text-muted">Your money, locked in.</p>
      </div>
    </div>
  );
}
