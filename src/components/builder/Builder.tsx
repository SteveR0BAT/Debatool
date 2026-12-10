"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, Radio, Save, MonitorPlay } from "lucide-react";
import { Btn, Field, Select, TextArea, TextInput, Card } from "@/components/ui";
import { useT, type TKey } from "@/i18n";
import { exportDebateJson, saveDebate, useDebate } from "@/lib/storage";
import { setDirty } from "@/lib/dirty";
import { download } from "@/lib/util";
import type { Debate, DebateStatus } from "@/lib/types";
import { GroupsEditor } from "./GroupsEditor";
import { SequenceEditor } from "./SequenceEditor";
import { SettingsPanel } from "./SettingsPanel";
import { GuardLink } from "@/components/AppShell";

type Tab = "teams" | "sequence" | "settings";

export function Builder({ id }: { id: string }) {
  const { debate, loaded } = useDebate(id);
  const t = useT();
  if (!loaded) return null;
  if (!debate)
    return (
      <Card className="mx-auto mt-10 max-w-md p-8 text-center">
        <p className="mb-4">{t("notFound")}</p>
        <GuardLink href="/" className="text-accent underline">
          {t("navDashboard")}
        </GuardLink>
      </Card>
    );
  return <BuilderInner key={id} initial={debate} />;
}

function BuilderInner({ initial }: { initial: Debate }) {
  const t = useT();
  const router = useRouter();
  const [draft, setDraft] = useState<Debate>(initial);
  const [savedJson, setSavedJson] = useState(() => JSON.stringify(initial));
  const [tab, setTab] = useState<Tab>("teams");
  const [flash, setFlash] = useState("");

  const dirty = useMemo(() => JSON.stringify(draft) !== savedJson, [draft, savedJson]);

  useEffect(() => {
    setDirty(dirty);
    return () => setDirty(false);
  }, [dirty]);

  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const update = useCallback((fn: (d: Debate) => Debate) => setDraft((d) => fn(d)), []);

  const save = useCallback(() => {
    const ok = saveDebate(draft, { keepAudio: true });
    if (ok) {
      setSavedJson(JSON.stringify(draft));
      setFlash(t("saved"));
    } else setFlash(t("storageError"));
    setTimeout(() => setFlash(""), 2500);
    return ok;
  }, [draft, t]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        save();
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [save]);

  const tabs: { k: Tab; label: string }[] = [
    { k: "teams", label: t("tabTeams") },
    { k: "sequence", label: t("tabSequence") },
    { k: "settings", label: t("tabSettings") },
  ];

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="grid gap-3 md:grid-cols-[1fr_1fr_180px]">
          <Field label={t("title")}>
            <TextInput value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} className="font-semibold" />
          </Field>
          <Field label={t("descriptionOptional")}>
            <TextArea rows={1} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} className="!min-h-10" />
          </Field>
          <Field label={t("status")}>
            <Select value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value as DebateStatus })}>
              {(["draft", "ready", "in_progress", "completed"] as DebateStatus[]).map((s) => (
                <option key={s} value={s}>
                  {t(("status_" + s) as TKey)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </Card>

      <div className="sticky top-[57px] z-30 -mx-3 flex flex-wrap items-center gap-2 border-b border-line bg-canvas/95 px-3 py-2 backdrop-blur">
        <div className="flex rounded-md border border-line bg-panel p-0.5" role="tablist">
          {tabs.map((x) => (
            <button
              key={x.k}
              role="tab"
              aria-selected={tab === x.k}
              onClick={() => setTab(x.k)}
              className={`h-9 rounded px-4 text-sm font-medium ${tab === x.k ? "bg-accent text-accentfg" : "text-muted hover:text-fg"}`}
            >
              {x.label}
            </button>
          ))}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {flash && <span className="text-sm text-ok">{flash}</span>}
          {dirty && <span className="rounded bg-warn/20 px-2 py-1 text-xs font-medium text-warn">{t("unsaved")}</span>}
          <Btn onClick={() => download(`${draft.title.replace(/[^\p{L}\p{N}]+/gu, "_") || "debate"}.debatool.json`, exportDebateJson(draft))}>
            <Download size={16} />
            <span className="hidden md:inline">{t("exportJson")}</span>
          </Btn>
          <Btn onClick={() => window.open(`/present/${draft.id}`, `debatool-present-${draft.id}`)}>
            <MonitorPlay size={16} />
            <span className="hidden md:inline">{t("navPresent")}</span>
          </Btn>
          <Btn variant={dirty ? "primary" : "secondary"} onClick={save}>
            <Save size={16} />
            {t("save")}
          </Btn>
          <Btn
            variant="success"
            onClick={() => {
              if (dirty && !save()) return;
              router.push(`/debate/${draft.id}/live`);
            }}
          >
            <Radio size={16} />
            {t("goLive")}
          </Btn>
        </div>
      </div>

      {tab === "teams" && <GroupsEditor draft={draft} update={update} />}
      {tab === "sequence" && <SequenceEditor draft={draft} update={update} />}
      {tab === "settings" && <SettingsPanel draft={draft} update={update} />}
    </div>
  );
}
