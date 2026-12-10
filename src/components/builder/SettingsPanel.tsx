"use client";

import { Plus, X } from "lucide-react";
import { Btn, Collapsible, Field, Select, TextInput, Toggle } from "@/components/ui";
import { useT, type TKey } from "@/i18n";
import type { Debate, DebateSettings, PresentationSettings } from "@/lib/types";
import { TIMER_KINDS } from "@/lib/types";

interface Props {
  draft: Debate;
  update: (fn: (d: Debate) => Debate) => void;
}

const PRES_KEYS: (keyof PresentationSettings)[] = ["showTitle", "showGroups", "showSpeaker", "showStage", "showNext", "showProgress", "showPhotos", "showGeneral", "showInstructions"];

export function SettingsPanel({ draft, update }: Props) {
  const t = useT();
  const s = draft.settings;
  const set = (p: Partial<DebateSettings>) => update((d) => ({ ...d, settings: { ...d.settings, ...p } }));
  const setWarn = (i: number, v: number) => set({ warnings: s.warnings.map((w, k) => (k === i ? Math.max(1, Math.min(3600, Math.floor(v) || 1)) : w)) });

  return (
    <div className="space-y-3">
      <Collapsible title={t("setProgression")} defaultOpen>
        <div className="grid gap-4 md:grid-cols-3">
          <Field label={t("mode")}>
            <Select value={s.mode} onChange={(e) => set({ mode: e.target.value as "manual" | "auto" })}>
              <option value="manual">{t("modeManual")}</option>
              <option value="auto">{t("modeAuto")}</option>
            </Select>
          </Field>
          <Field label={t("autoDelay")} hint={t("autoDelayHint")}>
            <TextInput type="number" min={0} max={60} value={s.autoAdvanceDelaySec} onChange={(e) => set({ autoAdvanceDelaySec: Math.min(60, Math.max(0, Number(e.target.value) || 0)) })} />
          </Field>
          <Field label={t("timeStep")} hint={t("timeStepHint")}>
            <TextInput type="number" min={1} max={3600} value={s.timeStep} onChange={(e) => set({ timeStep: Math.min(3600, Math.max(1, Math.floor(Number(e.target.value) || 1))) })} />
          </Field>
        </div>
        <p className="mt-3 text-xs text-muted">{t("modeHint")}</p>
      </Collapsible>

      <Collapsible title={t("setTimers")}>
        <div className="grid gap-6 md:grid-cols-2">
          <div>
            <h4 className="mb-2 text-sm font-semibold">{t("whenExpires")}</h4>
            <Field label={t("expireBehavior")}>
              <Select value={s.expireBehavior} onChange={(e) => set({ expireBehavior: e.target.value as "stop" | "overtime" })}>
                <option value="overtime">{t("expOvertime")}</option>
                <option value="stop">{t("expStop")}</option>
              </Select>
            </Field>
            <Toggle checked={s.expireSound} onChange={(v) => set({ expireSound: v })} label={t("expireSound")} />
            <h4 className="mb-2 mt-4 text-sm font-semibold">{t("generalTimer")}</h4>
            <Toggle checked={s.showGeneralTimer} onChange={(v) => set({ showGeneralTimer: v })} label={t("showGeneralTimer")} />
            <Field label={t("generalLimit")} hint={t("generalLimitHint")}>
              <TextInput type="number" min={0} max={1000} value={s.generalLimitMin} onChange={(e) => set({ generalLimitMin: Math.min(1000, Math.max(0, Math.floor(Number(e.target.value) || 0))) })} />
            </Field>
          </div>
          <div>
            <h4 className="mb-2 text-sm font-semibold">{t("warnings")}</h4>
            <p className="mb-2 text-xs text-muted">{t("warningsHint")}</p>
            <div className="mb-2 flex flex-wrap gap-2">
              {s.warnings.map((w, i) => (
                <div key={i} className="flex items-center gap-1 rounded-md border border-line bg-canvas pl-2">
                  <input type="number" min={1} aria-label={t("warnings")} value={w} onChange={(e) => setWarn(i, Number(e.target.value))} className="h-9 w-16 bg-transparent text-center text-sm tabular-nums focus:outline-none" />
                  <span className="text-xs text-muted">{t("secShort")}</span>
                  <button type="button" aria-label={t("remove")} onClick={() => set({ warnings: s.warnings.filter((_, k) => k !== i) })} className="px-2 text-muted hover:text-danger">
                    <X size={14} />
                  </button>
                </div>
              ))}
              <Btn size="sm" onClick={() => set({ warnings: [...s.warnings, 15] })}>
                <Plus size={14} />
                {t("add")}
              </Btn>
            </div>
            <Toggle checked={s.warnVisual} onChange={(v) => set({ warnVisual: v })} label={t("warnVisual")} />
            <Toggle checked={s.warnSound} onChange={(v) => set({ warnSound: v })} label={t("warnSound")} />
            <h4 className="mb-1 mt-4 text-sm font-semibold">{t("activeTimers")}</h4>
            <p className="mb-1 text-xs text-muted">{t("activeTimersHint")}</p>
            {TIMER_KINDS.map((k) => (
              <Toggle key={k} checked={s.activeTimers[k] !== false} onChange={(v) => set({ activeTimers: { ...s.activeTimers, [k]: v } })} label={t(("tk_" + k) as TKey)} />
            ))}
          </div>
        </div>
      </Collapsible>

      <Collapsible title={t("setDisplay")}>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label={t("timeFormat")}>
            <Select value={s.timeFormat} onChange={(e) => set({ timeFormat: e.target.value as DebateSettings["timeFormat"] })}>
              <option value="mmss">05:00</option>
              <option value="compact">5:00</option>
              <option value="seconds">300 ({t("secShort")})</option>
            </Select>
          </Field>
          <Field label={t("fontSize")}>
            <Select value={s.fontScale} onChange={(e) => set({ fontScale: e.target.value as DebateSettings["fontScale"] })}>
              <option value="normal">{t("fsNormal")}</option>
              <option value="large">{t("fsLarge")}</option>
              <option value="xlarge">{t("fsXLarge")}</option>
            </Select>
          </Field>
        </div>
        <h4 className="mb-1 mt-4 text-sm font-semibold">{t("presentationElements")}</h4>
        <div className="grid gap-x-6 md:grid-cols-2">
          {PRES_KEYS.map((k) => (
            <Toggle key={k} checked={s.presentation[k]} onChange={(v) => set({ presentation: { ...s.presentation, [k]: v } })} label={t(("pres_" + k) as TKey)} />
          ))}
        </div>
        <p className="mt-3 text-xs text-muted">{t("themeNote")}</p>
      </Collapsible>
    </div>
  );
}
