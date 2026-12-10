"use client";

import { useEffect, useState } from "react";
import type { FontScale } from "./types";

export function useNow(intervalMs = 200): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const id = setInterval(tick, intervalMs);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [intervalMs]);
  return now;
}

export function fontScaleValue(f: FontScale): number {
  return f === "xlarge" ? 1.3 : f === "large" ? 1.15 : 1;
}
