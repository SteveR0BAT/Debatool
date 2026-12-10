"use client";

import { useEffect, useState } from "react";
import { Btn, Modal } from "@/components/ui";
import { useT, type TKey } from "@/i18n";
import { getPrefs, setPrefs, usePrefs } from "@/lib/storage";
import { DEFAULT_SHORTCUTS, type ShortcutAction } from "@/lib/types";

const ACTIONS: ShortcutAction[] = ["toggle", "next", "prev", "reset", "addTime", "subTime", "skip", "pauseAll", "mute", "music"];

export function keyLabel(k: string): string {
  if (k === " ") return "Space";
  if (k === "Escape") return "Esc";
  return k.length === 1 ? k.toUpperCase() : k;
}

export function ShortcutsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  const prefs = usePrefs();
  const [capturing, setCapturing] = useState<ShortcutAction | null>(null);

  useEffect(() => {
    if (!capturing) return;
    const h = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (["Shift", "Control", "Alt", "Meta"].includes(e.key)) return;
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      setPrefs({ shortcuts: { ...getPrefs().shortcuts, [capturing]: key } });
      setCapturing(null);
    };
    window.addEventListener("keydown", h, true);
    return () => window.removeEventListener("keydown", h, true);
  }, [capturing]);

  return (
    <Modal
      open={open}
      onClose={() => {
        setCapturing(null);
        onClose();
      }}
      title={t("shortcuts")}
      footer={
        <>
          <Btn onClick={() => setPrefs({ shortcuts: { ...DEFAULT_SHORTCUTS } })}>{t("resetDefaults")}</Btn>
          <Btn variant="primary" onClick={onClose}>
            {t("close")}
          </Btn>
        </>
      }
    >
      <p className="mb-3 text-xs text-muted">{t("shortcutsHint")}</p>
      <ul className="divide-y divide-line">
        {ACTIONS.map((a) => (
          <li key={a} className="flex items-center justify-between gap-3 py-2 text-sm">
            <span>{t(("sc_" + a) as TKey)}</span>
            <button
              type="button"
              onClick={() => setCapturing(capturing === a ? null : a)}
              className={`min-w-20 rounded-md border px-3 py-1 font-mono text-xs ${capturing === a ? "border-accent text-accent" : "border-line bg-panel2"}`}
            >
              {capturing === a ? t("pressKey") : keyLabel(prefs.shortcuts[a])}
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
