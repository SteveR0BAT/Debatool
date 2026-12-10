"use client";

import type { TimerView } from "@/lib/engine";

const TONE: Record<TimerView["tone"], string> = {
  normal: "text-fg",
  warn: "text-warn",
  expired: "text-danger",
};

export function TimerFace({ view, size = "clamp(4.5rem, 13vw, 10rem)", running }: { view: TimerView; size?: string; running?: boolean }) {
  return (
    <div
      className={`timer-digits ${TONE[view.tone]} ${view.expired && running ? "pulse-soft" : ""}`}
      style={{ fontSize: `calc(${size} * var(--fscale, 1))` }}
      aria-live="off"
    >
      {view.text}
    </div>
  );
}

export function ProgressBar({ value, tone, color }: { value: number | null; tone: TimerView["tone"]; color?: string }) {
  const bg = tone === "expired" ? "var(--danger)" : tone === "warn" ? "var(--warn)" : (color ?? "var(--accent)");
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-line">
      <div className="h-full rounded-full transition-[width] duration-200" style={{ width: `${Math.round((value ?? 0) * 100)}%`, background: bg }} />
    </div>
  );
}
