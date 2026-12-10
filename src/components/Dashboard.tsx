"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Upload, Copy, Pencil, Trash2, Bookmark, Download, Radio, Hammer, FileDown } from "lucide-react";
import { Badge, Btn, Card, ConfirmModal, Field, IconBtn, Modal, Select, TextArea, TextInput } from "./ui";
import { useT, useLang, type TKey } from "@/i18n";
import {
  cloneDebate,
  deleteDebate,
  deleteTemplate,
  exportDebateJson,
  importDebateJson,
  patchDebate,
  saveDebate,
  saveTemplate,
  useDebates,
  useHydrated,
  useTemplates,
} from "@/lib/storage";
import { createDebate, PRESET_KEYS, type PresetKey } from "@/lib/presets";
import { download, readFileText } from "@/lib/util";
import type { Debate, DebateStatus } from "@/lib/types";
import { GuardLink } from "./AppShell";

export const STATUS_COLOR: Record<DebateStatus, string> = {
  draft: "#8d99a9",
  ready: "#38bdf8",
  in_progress: "#f59e0b",
  completed: "#22c55e",
};

export function StatusBadge({ status }: { status: DebateStatus }) {
  const t = useT();
  return <Badge color={STATUS_COLOR[status]}>{t(("status_" + status) as TKey)}</Badge>;
}

export function Dashboard() {
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const debates = useDebates();
  const templates = useTemplates();
  const hydrated = useHydrated();
  const fileRef = useRef<HTMLInputElement>(null);

  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [preset, setPreset] = useState<PresetKey>("university");
  const [tplId, setTplId] = useState("");
  const [renaming, setRenaming] = useState<Debate | null>(null);
  const [renameVal, setRenameVal] = useState("");
  const [renameDesc, setRenameDesc] = useState("");
  const [deleting, setDeleting] = useState<Debate | null>(null);
  const [tplFor, setTplFor] = useState<Debate | null>(null);
  const [tplName, setTplName] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const sorted = [...debates].sort((a, b) => b.updatedAt - a.updatedAt);
  const fmtDate = (ts: number) => new Date(ts).toLocaleString(lang, { dateStyle: "medium", timeStyle: "short" });

  function create() {
    const name = title.trim() || t("untitledDebate");
    let d: Debate;
    const tpl = templates.find((x) => x.id === tplId);
    if (tpl) {
      d = cloneDebate(tpl.data, name);
      if (desc.trim()) d.description = desc.trim();
    } else d = createDebate(preset, t, name, desc.trim());
    if (!saveDebate(d)) {
      setError(t("storageError"));
      return;
    }
    setCreating(false);
    setTitle("");
    setDesc("");
    setTplId("");
    router.push(`/debate/${d.id}/builder`);
  }

  async function onImport(f: File | undefined) {
    if (!f) return;
    setError("");
    try {
      const d = importDebateJson(await readFileText(f));
      d.title = d.title || f.name;
      if (!saveDebate(d)) throw new Error("storage");
      setNotice(t("importOk", { name: d.title }));
    } catch (e) {
      setError(e instanceof Error && e.message === "storage" ? t("storageError") : t("importFail"));
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t("dashTitle")}</h1>
          <p className="text-sm text-muted">{t("dashSubtitle")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => { void onImport(e.target.files?.[0]); e.target.value = ""; }} />
          <Btn onClick={() => fileRef.current?.click()}>
            <Upload size={16} />
            {t("import")}
          </Btn>
          <Btn variant="primary" onClick={() => setCreating(true)}>
            <Plus size={16} />
            {t("newDebate")}
          </Btn>
        </div>
      </div>

      {error && (
        <div role="alert" className="flex items-center justify-between rounded-md border border-danger/50 bg-danger/10 px-3 py-2 text-sm text-danger">
          {error}
          <button onClick={() => setError("")} className="text-xs underline">{t("dismiss")}</button>
        </div>
      )}
      {notice && (
        <div className="flex items-center justify-between rounded-md border border-ok/50 bg-ok/10 px-3 py-2 text-sm text-ok">
          {notice}
          <button onClick={() => setNotice("")} className="text-xs underline">{t("dismiss")}</button>
        </div>
      )}

      {hydrated && sorted.length === 0 && (
        <Card className="p-8 text-center">
          <p className="mb-1 text-lg font-semibold">{t("noDebates")}</p>
          <p className="mb-4 text-sm text-muted">{t("noDebatesHint")}</p>
          <Btn variant="primary" onClick={() => setCreating(true)}>
            <Plus size={16} />
            {t("newDebate")}
          </Btn>
        </Card>
      )}

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {sorted.map((d) => (
          <Card key={d.id} className="flex flex-col gap-3 p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <GuardLink href={`/debate/${d.id}/builder`} className="block truncate text-base font-semibold hover:text-accent">
                  {d.title}
                </GuardLink>
                <p className="text-xs text-muted">
                  {t("created")}: {fmtDate(d.createdAt)}
                </p>
              </div>
              <StatusBadge status={d.status} />
            </div>
            {d.description && <p className="line-clamp-2 text-sm text-muted">{d.description}</p>}
            <div className="flex flex-wrap items-center gap-1.5">
              {d.groups.map((g) => (
                <span key={g.id} className="inline-flex items-center gap-1.5 rounded bg-panel2 px-2 py-0.5 text-xs">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: g.color }} />
                  {g.name}
                </span>
              ))}
              <span className="text-xs text-muted">
                · {t("nStages", { n: d.stages.length })}
              </span>
            </div>
            <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
              <div className="flex gap-2">
                <Btn size="sm" onClick={() => router.push(`/debate/${d.id}/builder`)}>
                  <Hammer size={14} />
                  {t("edit")}
                </Btn>
                <Btn size="sm" variant="primary" onClick={() => router.push(`/debate/${d.id}/live`)}>
                  <Radio size={14} />
                  {t("run")}
                </Btn>
              </div>
              <div className="flex">
                <IconBtn label={t("rename")} onClick={() => { setRenaming(d); setRenameVal(d.title); setRenameDesc(d.description); }}>
                  <Pencil size={15} />
                </IconBtn>
                <IconBtn
                  label={t("duplicate")}
                  onClick={() => {
                    const c = cloneDebate(d, `${d.title} (${t("copy")})`);
                    saveDebate(c);
                  }}
                >
                  <Copy size={15} />
                </IconBtn>
                <IconBtn label={t("saveTemplate")} onClick={() => { setTplFor(d); setTplName(d.title); }}>
                  <Bookmark size={15} />
                </IconBtn>
                <IconBtn label={t("exportJson")} onClick={() => download(`${d.title.replace(/[^\p{L}\p{N}]+/gu, "_") || "debate"}.debatool.json`, exportDebateJson(d))}>
                  <Download size={15} />
                </IconBtn>
                <IconBtn label={t("delete")} onClick={() => setDeleting(d)}>
                  <Trash2 size={15} />
                </IconBtn>
              </div>
            </div>
          </Card>
        ))}
      </div>

      {templates.length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">{t("templates")}</h2>
          <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {templates.map((tp) => (
              <Card key={tp.id} className="flex items-center justify-between gap-2 p-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{tp.name}</p>
                  <p className="text-xs text-muted">{t("nStages", { n: tp.data.stages.length })} · {fmtDate(tp.createdAt)}</p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <Btn size="sm" onClick={() => { setTplId(tp.id); setTitle(tp.name); setCreating(true); }}>
                    <FileDown size={14} />
                    {t("useTemplate")}
                  </Btn>
                  <IconBtn label={t("delete")} onClick={() => deleteTemplate(tp.id)}>
                    <Trash2 size={15} />
                  </IconBtn>
                </div>
              </Card>
            ))}
          </div>
        </section>
      )}

      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        title={t("newDebate")}
        footer={
          <>
            <Btn onClick={() => setCreating(false)}>{t("cancel")}</Btn>
            <Btn variant="primary" onClick={create}>{t("create")}</Btn>
          </>
        }
      >
        <div className="space-y-3">
          <Field label={t("title")}>
            <TextInput autoFocus value={title} placeholder={t("untitledDebate")} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === "Enter" && create()} />
          </Field>
          <Field label={t("descriptionOptional")}>
            <TextArea value={desc} onChange={(e) => setDesc(e.target.value)} />
          </Field>
          <Field label={t("startFrom")}>
            <Select value={tplId ? "tpl:" + tplId : preset} onChange={(e) => {
              const v = e.target.value;
              if (v.startsWith("tpl:")) setTplId(v.slice(4));
              else { setTplId(""); setPreset(v as PresetKey); }
            }}>
              <optgroup label={t("presets")}>
                {PRESET_KEYS.map((p) => (
                  <option key={p} value={p}>{t(("preset_" + p) as TKey)}</option>
                ))}
              </optgroup>
              {templates.length > 0 && (
                <optgroup label={t("templates")}>
                  {templates.map((tp) => (
                    <option key={tp.id} value={"tpl:" + tp.id}>{tp.name}</option>
                  ))}
                </optgroup>
              )}
            </Select>
          </Field>
          <p className="text-xs text-muted">{t("presetNote")}</p>
        </div>
      </Modal>

      <Modal
        open={!!renaming}
        onClose={() => setRenaming(null)}
        title={t("rename")}
        footer={
          <>
            <Btn onClick={() => setRenaming(null)}>{t("cancel")}</Btn>
            <Btn variant="primary" onClick={() => {
              if (renaming) patchDebate(renaming.id, (d) => ({ ...d, title: renameVal.trim() || d.title, description: renameDesc }));
              setRenaming(null);
            }}>{t("save")}</Btn>
          </>
        }
      >
        <div className="space-y-3">
          <Field label={t("title")}>
            <TextInput autoFocus value={renameVal} onChange={(e) => setRenameVal(e.target.value)} />
          </Field>
          <Field label={t("descriptionOptional")}>
            <TextArea value={renameDesc} onChange={(e) => setRenameDesc(e.target.value)} />
          </Field>
        </div>
      </Modal>

      <Modal
        open={!!tplFor}
        onClose={() => setTplFor(null)}
        title={t("saveTemplate")}
        footer={
          <>
            <Btn onClick={() => setTplFor(null)}>{t("cancel")}</Btn>
            <Btn variant="primary" onClick={() => {
              if (tplFor && !saveTemplate(tplFor, tplName.trim() || tplFor.title)) setError(t("storageError"));
              setTplFor(null);
            }}>{t("save")}</Btn>
          </>
        }
      >
        <Field label={t("templateName")}>
          <TextInput autoFocus value={tplName} onChange={(e) => setTplName(e.target.value)} />
        </Field>
      </Modal>

      <ConfirmModal
        open={!!deleting}
        title={t("delete")}
        message={t("deleteConfirm", { name: deleting?.title ?? "" })}
        confirmLabel={t("delete")}
        danger
        onConfirm={() => deleting && deleteDebate(deleting.id)}
        onClose={() => setDeleting(null)}
      />
    </div>
  );
}
