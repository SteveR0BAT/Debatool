"use client";

import { useState } from "react";
import { AlertTriangle, ArrowDown, ArrowUp, ChevronDown, Copy, Plus, Shuffle, Trash2 } from "lucide-react";
import { Btn, Card, DurationInput, Field, IconBtn, Select, TextArea, TextInput, Toggle } from "@/components/ui";
import { useT, type TKey } from "@/i18n";
import type { Debate, Stage, StageType } from "@/lib/types";
import { STAGE_TYPES, TIMER_KINDS } from "@/lib/types";
import { newStage, PRESET_KEYS, createDebate, type PresetKey } from "@/lib/presets";
import { fmtDuration } from "@/lib/engine";
import { move, shuffle, uid } from "@/lib/util";

interface Props {
  draft: Debate;
  update: (fn: (d: Debate) => Debate) => void;
}

function stageIssues(d: Debate, s: Stage): TKey[] {
  const out: TKey[] = [];
  if (!s.name.trim()) out.push("issueNoName");
  if (s.timed && s.durationSec < 1) out.push("issueDuration");
  if (s.groupId && !d.groups.some((g) => g.id === s.groupId)) out.push("issueGroup");
  if (s.participantId) {
    const p = d.participants.find((x) => x.id === s.participantId);
    if (!p || (s.groupId && p.groupId !== s.groupId)) out.push("issueSpeaker");
  }
  if (s.response && (!s.groupId || d.groups.length < 2)) out.push("issueResponse");
  return out;
}

export function SequenceEditor({ draft, update }: Props) {
  const t = useT();
  const [open, setOpen] = useState<string | null>(null);
  const [addType, setAddType] = useState<StageType>("main");

  const patch = (id: string, p: Partial<Stage>) =>
    update((d) => ({ ...d, stages: d.stages.map((s) => (s.id === id ? { ...s, ...p } : s)) }));

  const addStage = () => {
    const kind = addType === "cross" || addType === "qa" ? "cross" : addType === "prep" ? "prep" : addType === "response" ? "response" : "speaker";
    const s = newStage({
      name: t(("st_" + addType) as TKey),
      type: addType,
      timerKind: kind,
      groupId: addType === "moderator" || addType === "cross" || addType === "qa" || addType === "free" ? null : (draft.groups[0]?.id ?? null),
      durationSec: addType === "moderator" ? 60 : 180,
    });
    update((d) => ({ ...d, stages: [...d.stages, s] }));
    setOpen(s.id);
  };

  const applyPreset = (key: PresetKey) => {
    if (draft.stages.length && !window.confirm(t("applyPresetConfirm"))) return;
    const tmp = createDebate(key, t, "");
    update((d) => {
      const gmap = new Map<string, string | null>();
      tmp.groups.forEach((g, i) => gmap.set(g.id, d.groups[i]?.id ?? null));
      const pmap = new Map<string, string | null>();
      tmp.groups.forEach((g, gi) => {
        const mine = tmp.participants.filter((p) => p.groupId === g.id);
        const real = d.participants.filter((p) => p.groupId === d.groups[gi]?.id);
        mine.forEach((p, i) => pmap.set(p.id, real.length ? real[i % real.length].id : null));
      });
      const stages = tmp.stages.map((s) => ({
        ...s,
        id: uid("st"),
        groupId: s.groupId ? (gmap.get(s.groupId) ?? null) : null,
        participantId: s.participantId ? (pmap.get(s.participantId) ?? null) : null,
        responseParticipantId: s.responseParticipantId ? (pmap.get(s.responseParticipantId) ?? null) : null,
      }));
      return { ...d, stages };
    });
    setOpen(null);
  };

  const shuffleSpeakers = () =>
    update((d) => {
      const stages = [...d.stages];
      for (const g of d.groups) {
        const idx = stages.map((s, i) => (s.groupId === g.id && s.participantId ? i : -1)).filter((i) => i >= 0);
        const pool = shuffle(d.participants.filter((p) => p.groupId === g.id).map((p) => p.id));
        if (!pool.length) continue;
        idx.forEach((si, k) => {
          stages[si] = { ...stages[si], participantId: pool[k % pool.length] };
        });
      }
      return { ...d, stages };
    });

  const unassign = () => update((d) => ({ ...d, stages: d.stages.map((s) => ({ ...s, participantId: null, responseParticipantId: null })) }));

  const total = draft.stages.reduce((sum, s) => {
    if (!s.timed) return sum;
    const opp = s.response && s.groupId && draft.groups.length > 1 ? s.responseDurationSec * Math.max(1, s.responseRounds) : 0;
    return sum + s.durationSec + opp;
  }, 0);

  return (
    <div className="space-y-3">
      <Card className="flex flex-wrap items-center gap-2 p-3">
        <Select value={addType} onChange={(e) => setAddType(e.target.value as StageType)} className="!w-48" aria-label={t("stageType")}>
          {STAGE_TYPES.map((s) => (
            <option key={s} value={s}>
              {t(("st_" + s) as TKey)}
            </option>
          ))}
        </Select>
        <Btn variant="primary" onClick={addStage}>
          <Plus size={16} />
          {t("addStage")}
        </Btn>
        <span className="mx-1 hidden h-6 w-px bg-line sm:block" />
        <Btn onClick={shuffleSpeakers} title={t("shuffleSpeakersHint")}>
          <Shuffle size={16} />
          {t("shuffleSpeakers")}
        </Btn>
        <Btn onClick={() => update((d) => ({ ...d, stages: shuffle(d.stages) }))}>
          <Shuffle size={16} />
          {t("shuffleStages")}
        </Btn>
        <Btn onClick={unassign}>{t("unassignAll")}</Btn>
        <div className="ml-auto flex items-center gap-2">
          <Select value="" onChange={(e) => e.target.value && applyPreset(e.target.value as PresetKey)} className="!w-52" aria-label={t("applyPreset")}>
            <option value="">{t("applyPreset")}…</option>
            {PRESET_KEYS.map((p) => (
              <option key={p} value={p}>
                {t(("preset_" + p) as TKey)}
              </option>
            ))}
          </Select>
        </div>
      </Card>

      <div className="flex items-center justify-between text-sm text-muted">
        <span>{t("nStages", { n: draft.stages.length })}</span>
        <span>
          {t("totalPlanned")}: <b className="text-fg">{fmtDuration(total)}</b>
        </span>
      </div>

      {draft.stages.length === 0 && <Card className="p-8 text-center text-sm text-muted">{t("noStages")}</Card>}

      <ol className="space-y-2">
        {draft.stages.map((s, i) => {
          const g = draft.groups.find((x) => x.id === s.groupId);
          const p = draft.participants.find((x) => x.id === s.participantId);
          const isOpen = open === s.id;
          const issues = stageIssues(draft, s);
          const candidates = s.groupId ? draft.participants.filter((x) => x.groupId === s.groupId) : draft.participants;
          const opp = s.groupId && draft.groups.length > 1 ? draft.groups[(draft.groups.findIndex((x) => x.id === s.groupId) + 1) % draft.groups.length] : null;
          const oppMembers = opp ? draft.participants.filter((x) => x.groupId === opp.id) : [];
          return (
            <li key={s.id} className="overflow-hidden rounded-lg border border-line bg-panel" style={{ borderLeft: `4px solid ${g?.color ?? "var(--line)"}` }}>
              <div className="flex flex-wrap items-center gap-2 p-2.5">
                <span className="w-6 text-center text-sm font-semibold text-muted">{i + 1}</span>
                <button type="button" onClick={() => setOpen(isOpen ? null : s.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-expanded={isOpen}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{s.name || "—"}</span>
                    <span className="block truncate text-xs text-muted">
                      {g?.name ?? t("noGroup")} · {p?.name ?? t("unassigned")}
                      {s.response && opp ? ` · ↩ ${opp.name} ${fmtDuration(s.responseDurationSec)}${s.responseRounds > 1 ? ` ×${s.responseRounds}` : ""}` : ""}
                    </span>
                  </span>
                  <span className="shrink-0 rounded bg-panel2 px-2 py-1 text-sm tabular-nums">{s.timed ? fmtDuration(s.durationSec) : t("unlimited")}</span>
                  {issues.length > 0 && <AlertTriangle size={16} className="shrink-0 text-warn" />}
                </button>
                <div className="flex items-center">
                  <IconBtn label={t("moveUp")} disabled={i === 0} onClick={() => update((d) => ({ ...d, stages: move(d.stages, i, i - 1) }))}>
                    <ArrowUp size={15} />
                  </IconBtn>
                  <IconBtn label={t("moveDown")} disabled={i === draft.stages.length - 1} onClick={() => update((d) => ({ ...d, stages: move(d.stages, i, i + 1) }))}>
                    <ArrowDown size={15} />
                  </IconBtn>
                  <IconBtn
                    label={t("duplicate")}
                    onClick={() =>
                      update((d) => {
                        const c = { ...s, id: uid("st") };
                        const st = [...d.stages];
                        st.splice(i + 1, 0, c);
                        return { ...d, stages: st };
                      })
                    }
                  >
                    <Copy size={15} />
                  </IconBtn>
                  <IconBtn label={t("remove")} onClick={() => update((d) => ({ ...d, stages: d.stages.filter((x) => x.id !== s.id) }))}>
                    <Trash2 size={15} />
                  </IconBtn>
                  <IconBtn label={t("details")} onClick={() => setOpen(isOpen ? null : s.id)}>
                    <ChevronDown size={15} className={isOpen ? "rotate-180" : ""} />
                  </IconBtn>
                </div>
              </div>

              {isOpen && (
                <div className="space-y-4 border-t border-line p-4">
                  {issues.length > 0 && (
                    <ul className="rounded-md border border-warn/40 bg-warn/10 p-2 text-xs text-warn">
                      {issues.map((k) => (
                        <li key={k}>• {t(k)}</li>
                      ))}
                    </ul>
                  )}
                  <div className="grid gap-3 md:grid-cols-4">
                    <Field label={t("stageName")} className="md:col-span-2">
                      <TextInput value={s.name} onChange={(e) => patch(s.id, { name: e.target.value })} />
                    </Field>
                    <Field label={t("stageType")}>
                      <Select value={s.type} onChange={(e) => patch(s.id, { type: e.target.value as StageType })}>
                        {STAGE_TYPES.map((x) => (
                          <option key={x} value={x}>
                            {t(("st_" + x) as TKey)}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label={t("timerKind")}>
                      <Select value={s.timerKind} onChange={(e) => patch(s.id, { timerKind: e.target.value as Stage["timerKind"] })}>
                        {TIMER_KINDS.map((x) => (
                          <option key={x} value={x}>
                            {t(("tk_" + x) as TKey)}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label={t("group")}>
                      <Select
                        value={s.groupId ?? ""}
                        onChange={(e) => {
                          const gid = e.target.value || null;
                          const keep = s.participantId && draft.participants.find((x) => x.id === s.participantId)?.groupId === gid;
                          patch(s.id, {
                            groupId: gid,
                            participantId: keep ? s.participantId : null,
                            response: gid ? s.response : false,
                            responseParticipantId: null,
                          });
                        }}
                      >
                        <option value="">{t("noGroup")}</option>
                        {draft.groups.map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.name}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label={t("speaker")}>
                      <Select
                        value={s.participantId ?? ""}
                        onChange={(e) => {
                          const pid = e.target.value || null;
                          const pp = draft.participants.find((x) => x.id === pid);
                          patch(s.id, { participantId: pid, groupId: s.groupId ?? pp?.groupId ?? null });
                        }}
                      >
                        <option value="">{t("unassigned")}</option>
                        {candidates.map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.name}
                            {s.groupId ? "" : ` (${draft.groups.find((gg) => gg.id === x.groupId)?.name ?? ""})`}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label={t("duration")}>
                      <DurationInput value={s.durationSec} disabled={!s.timed} onChange={(v) => patch(s.id, { durationSec: v })} />
                    </Field>
                    <Field label={t("timerMode")}>
                      <Select value={s.timerMode} disabled={!s.timed} onChange={(e) => patch(s.id, { timerMode: e.target.value as "down" | "up" })}>
                        <option value="down">{t("countdown")}</option>
                        <option value="up">{t("countup")}</option>
                      </Select>
                    </Field>
                  </div>

                  <div className="grid gap-x-6 md:grid-cols-2">
                    <Toggle checked={s.timed} onChange={(v) => patch(s.id, { timed: v })} label={t("timed")} hint={t("timedHint")} />
                    <Toggle checked={s.autoStart} onChange={(v) => patch(s.id, { autoStart: v })} label={t("autoStartTimer")} hint={t("autoStartHint")} />
                    <Toggle checked={s.manualAdvance} onChange={(v) => patch(s.id, { manualAdvance: v })} label={t("manualAdvance")} hint={t("manualAdvanceHint")} />
                    <Toggle checked={s.response} disabled={!s.groupId || draft.groups.length < 2} onChange={(v) => patch(s.id, { response: v })} label={t("opponentResponse")} hint={t("opponentResponseHint")} />
                  </div>

                  {s.response && opp && (
                    <div className="grid gap-3 rounded-md border border-line bg-canvas/50 p-3 md:grid-cols-3">
                      <Field label={t("responseDuration")}>
                        <DurationInput value={s.responseDurationSec} onChange={(v) => patch(s.id, { responseDurationSec: v })} disabled={!s.timed} />
                      </Field>
                      <Field label={t("responseRounds")}>
                        <TextInput type="number" min={1} max={10} value={s.responseRounds} onChange={(e) => patch(s.id, { responseRounds: Math.min(10, Math.max(1, Math.floor(Number(e.target.value) || 1))) })} />
                      </Field>
                      <Field label={`${t("responder")} (${opp.name})`}>
                        <Select value={s.responseParticipantId ?? ""} onChange={(e) => patch(s.id, { responseParticipantId: e.target.value || null })}>
                          <option value="">{t("unassigned")}</option>
                          {oppMembers.map((x) => (
                            <option key={x.id} value={x.id}>
                              {x.name}
                            </option>
                          ))}
                        </Select>
                      </Field>
                    </div>
                  )}

                  <Field label={t("instructions")} hint={t("instructionsHint")}>
                    <TextArea rows={2} value={s.instructions} onChange={(e) => patch(s.id, { instructions: e.target.value })} />
                  </Field>
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
