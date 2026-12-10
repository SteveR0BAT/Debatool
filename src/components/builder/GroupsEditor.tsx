"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, Plus, Trash2 } from "lucide-react";
import { Avatar, Btn, Card, Field, IconBtn, ImagePicker, TextArea, TextInput } from "@/components/ui";
import { useT } from "@/i18n";
import type { Debate, Group, Participant } from "@/lib/types";
import { newGroup, newParticipant } from "@/lib/presets";
import { move } from "@/lib/util";

interface Props {
  draft: Debate;
  update: (fn: (d: Debate) => Debate) => void;
}

export function removeParticipantRefs(d: Debate, pids: Set<string>): Debate {
  return {
    ...d,
    participants: d.participants.filter((p) => !pids.has(p.id)),
    stages: d.stages.map((s) => ({
      ...s,
      participantId: s.participantId && pids.has(s.participantId) ? null : s.participantId,
      responseParticipantId: s.responseParticipantId && pids.has(s.responseParticipantId) ? null : s.responseParticipantId,
    })),
  };
}

export function GroupsEditor({ draft, update }: Props) {
  const t = useT();
  const [openP, setOpenP] = useState<string | null>(null);

  const patchGroup = (id: string, patch: Partial<Group>) =>
    update((d) => ({ ...d, groups: d.groups.map((g) => (g.id === id ? { ...g, ...patch } : g)) }));
  const patchPart = (id: string, patch: Partial<Participant>) =>
    update((d) => ({ ...d, participants: d.participants.map((p) => (p.id === id ? { ...p, ...patch } : p)) }));

  const addParticipant = (g: Group) =>
    update((d) => {
      const n = d.participants.filter((p) => p.groupId === g.id).length + 1;
      return { ...d, participants: [...d.participants, newParticipant(g.id, t("participantN", { n }))] };
    });

  const moveParticipant = (g: Group, pid: string, dir: -1 | 1) =>
    update((d) => {
      const mine = d.participants.filter((p) => p.groupId === g.id);
      const i = mine.findIndex((p) => p.id === pid);
      const j = i + dir;
      if (j < 0 || j >= mine.length) return d;
      const reordered = move(mine, i, j);
      let k = 0;
      return { ...d, participants: d.participants.map((p) => (p.groupId === g.id ? reordered[k++] : p)) };
    });

  const addGroup = () =>
    update((d) => {
      const g = newGroup(d.groups.length, t("groupN", { n: d.groups.length + 1 }));
      return { ...d, groups: [...d.groups, g], participants: [...d.participants, newParticipant(g.id, t("participantN", { n: 1 }))] };
    });

  const removeGroup = (g: Group) => {
    if (!window.confirm(t("removeGroupConfirm", { name: g.name }))) return;
    update((d) => {
      const ids = new Set(d.participants.filter((p) => p.groupId === g.id).map((p) => p.id));
      const base = removeParticipantRefs(d, ids);
      return {
        ...base,
        groups: base.groups.filter((x) => x.id !== g.id),
        stages: base.stages.map((s) => (s.groupId === g.id ? { ...s, groupId: null, participantId: null, response: false, responseParticipantId: null } : s)),
      };
    });
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        {draft.groups.map((g, gi) => {
          const members = draft.participants.filter((p) => p.groupId === g.id);
          return (
            <Card key={g.id} className="overflow-hidden">
              <div className="h-1.5" style={{ background: g.color }} />
              <div className="space-y-3 p-4">
                <div className="flex items-end gap-2">
                  <Field label={t("groupName")} className="flex-1">
                    <TextInput value={g.name} onChange={(e) => patchGroup(g.id, { name: e.target.value })} />
                  </Field>
                  <Field label={t("color")}>
                    <input
                      type="color"
                      value={g.color}
                      aria-label={t("color")}
                      onChange={(e) => patchGroup(g.id, { color: e.target.value })}
                      className="h-10 w-14 cursor-pointer rounded-md border border-line bg-canvas p-1"
                    />
                  </Field>
                  <ImagePicker label={t("uploadLogo")} value={g.logo} name={g.name} size={40} onChange={(v) => patchGroup(g.id, { logo: v })} />
                  {draft.groups.length > 2 && (
                    <IconBtn label={t("removeGroup")} onClick={() => removeGroup(g)}>
                      <Trash2 size={16} />
                    </IconBtn>
                  )}
                </div>
                <Field label={t("description")}>
                  <TextArea rows={2} value={g.description} onChange={(e) => patchGroup(g.id, { description: e.target.value })} />
                </Field>

                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="text-sm font-semibold">
                      {t("participants")} <span className="text-muted">({members.length})</span>
                    </h3>
                    <Btn size="sm" onClick={() => addParticipant(g)}>
                      <Plus size={14} />
                      {t("addParticipant")}
                    </Btn>
                  </div>
                  {members.length === 0 && <p className="rounded-md border border-dashed border-line p-3 text-center text-xs text-muted">{t("noParticipants")}</p>}
                  <ul className="space-y-1.5">
                    {members.map((p, pi) => {
                      const open = openP === p.id;
                      return (
                        <li key={p.id} className="rounded-md border border-line bg-canvas/50">
                          <div className="flex items-center gap-2 p-1.5">
                            <span className="w-5 text-center text-xs text-muted">{pi + 1}</span>
                            <Avatar src={p.photo} name={p.name} color={g.color} size={32} />
                            <input
                              aria-label={t("participantName")}
                              value={p.name}
                              onChange={(e) => patchPart(p.id, { name: e.target.value })}
                              className="h-8 min-w-0 flex-1 rounded border border-transparent bg-transparent px-2 text-sm hover:border-line focus:border-accent focus:outline-none"
                            />
                            <IconBtn label={t("moveUp")} disabled={pi === 0} onClick={() => moveParticipant(g, p.id, -1)}>
                              <ArrowUp size={15} />
                            </IconBtn>
                            <IconBtn label={t("moveDown")} disabled={pi === members.length - 1} onClick={() => moveParticipant(g, p.id, 1)}>
                              <ArrowDown size={15} />
                            </IconBtn>
                            <IconBtn label={t("details")} onClick={() => setOpenP(open ? null : p.id)}>
                              <ChevronDown size={15} className={open ? "rotate-180" : ""} />
                            </IconBtn>
                            <IconBtn label={t("remove")} onClick={() => update((d) => removeParticipantRefs(d, new Set([p.id])))}>
                              <Trash2 size={15} />
                            </IconBtn>
                          </div>
                          {open && (
                            <div className="grid gap-3 border-t border-line p-3 sm:grid-cols-2">
                              <Field label={t("participantTitle")}>
                                <TextInput value={p.title} onChange={(e) => patchPart(p.id, { title: e.target.value })} />
                              </Field>
                              <div>
                                <span className="mb-1 block text-xs font-medium text-muted">{t("photo")}</span>
                                <ImagePicker label={t("uploadPhoto")} value={p.photo} name={p.name} onChange={(v) => patchPart(p.id, { photo: v })} />
                              </div>
                              <Field label={t("description")} className="sm:col-span-2">
                                <TextArea rows={2} value={p.description} onChange={(e) => patchPart(p.id, { description: e.target.value })} />
                              </Field>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>
              <span className="sr-only">{gi}</span>
            </Card>
          );
        })}
      </div>
      <Btn onClick={addGroup}>
        <Plus size={16} />
        {t("addGroup")}
      </Btn>
    </div>
  );
}
