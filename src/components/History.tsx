"use client";

import { useState } from "react";
import { Download, FileText, Trash2 } from "lucide-react";
import { Btn, Card, ConfirmModal, IconBtn } from "./ui";
import { GuardLink } from "./AppShell";
import { useLang, useT, type TKey } from "@/i18n";
import { deleteSession, useDebate, useSessions } from "@/lib/storage";
import { fmtDuration, sessionToText } from "@/lib/engine";
import { download } from "@/lib/util";
import type { Session } from "@/lib/types";

export function History({ id }: { id: string }) {
  const t = useT();
  const lang = useLang();
  const { debate, loaded } = useDebate(id);
  const all = useSessions();
  const sessions = all.filter((s) => s.debateId === id).sort((a, b) => b.endedAt - a.endedAt);
  const [sel, setSel] = useState<string | null>(null);
  const [del, setDel] = useState<Session | null>(null);
  if (!loaded) return null;
  if (!debate)
    return (
      <Card className="mx-auto mt-10 max-w-md p-8 text-center">
        <p>{t("notFound")}</p>
      </Card>
    );
  const cur = sessions.find((s) => s.id === sel) ?? sessions[0];
  const fmt = (ts: number) => new Date(ts).toLocaleString(lang, { dateStyle: "medium", timeStyle: "short" });
  const labels = () => ({
    total: t("totalDuration"),
    overtime: t("overtime"),
    status: { pending: t("rs_pending"), active: t("rs_active"), done: t("rs_done"), skipped: t("rs_skipped") },
  });
  const base = (s: Session) => `${s.title.replace(/[^\p{L}\p{N}]+/gu, "_") || "debate"}_${new Date(s.endedAt).toISOString().slice(0, 10)}`;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">{t("navHistory")}</h1>
        <p className="text-sm text-muted">{debate.title}</p>
      </div>

      {sessions.length === 0 && (
        <Card className="p-8 text-center">
          <p className="mb-1 font-semibold">{t("noSessions")}</p>
          <p className="mb-4 text-sm text-muted">{t("noSessionsHint")}</p>
          <GuardLink href={`/debate/${id}/live`} className="inline-flex h-10 items-center rounded-md bg-accent px-4 text-sm font-medium text-accentfg">
            {t("navLive")}
          </GuardLink>
        </Card>
      )}

      {sessions.length > 0 && cur && (
        <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
          <Card className="h-fit p-2">
            <ul className="space-y-1">
              {sessions.map((s) => (
                <li key={s.id}>
                  <button onClick={() => setSel(s.id)} className={`flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm ${cur.id === s.id ? "bg-accent/15 text-accent" : "hover:bg-panel2"}`}>
                    <span>
                      <span className="block font-medium">{fmt(s.endedAt)}</span>
                      <span className="block text-xs text-muted">{fmtDuration(s.totalMs / 1000)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </Card>

          <div className="space-y-4">
            <Card className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-semibold">{cur.title}</h2>
                  <p className="text-sm text-muted">
                    {fmt(cur.startedAt)} → {fmt(cur.endedAt)} · {t("totalDuration")}: <b className="text-fg">{fmtDuration(cur.totalMs / 1000)}</b>
                  </p>
                </div>
                <div className="flex gap-2">
                  <Btn size="sm" onClick={() => download(`${base(cur)}.summary.txt`, sessionToText(cur, labels()), "text/plain")}>
                    <FileText size={14} />
                    {t("exportSummary")}
                  </Btn>
                  <Btn size="sm" onClick={() => download(`${base(cur)}.session.json`, JSON.stringify(cur, null, 2))}>
                    <Download size={14} />
                    JSON
                  </Btn>
                  <IconBtn label={t("delete")} onClick={() => setDel(cur)}>
                    <Trash2 size={16} />
                  </IconBtn>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-4 text-sm">
                {cur.groups.map((g) => (
                  <div key={g.name}>
                    <span className="font-semibold" style={{ color: g.color }}>
                      {g.name}
                    </span>
                    <span className="text-muted">: {g.participants.join(", ") || "—"}</span>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
                    <th className="p-3">#</th>
                    <th className="p-3">{t("stage")}</th>
                    <th className="p-3">{t("group")}</th>
                    <th className="p-3">{t("speaker")}</th>
                    <th className="p-3 text-right">{t("planned")}</th>
                    <th className="p-3 text-right">{t("actual")}</th>
                    <th className="p-3 text-right">{t("overtime")}</th>
                    <th className="p-3">{t("status")}</th>
                  </tr>
                </thead>
                <tbody>
                  {cur.rows.map((r, i) => (
                    <tr key={i} className="border-b border-line/60 last:border-0">
                      <td className="p-3 text-muted">{i + 1}</td>
                      <td className="p-3 font-medium">{r.turnName}</td>
                      <td className="p-3">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-full" style={{ background: r.groupColor }} />
                          {r.groupName}
                        </span>
                      </td>
                      <td className="p-3">{r.speaker}</td>
                      <td className="p-3 text-right tabular-nums text-muted">{r.limitSec != null ? fmtDuration(r.limitSec) : "∞"}</td>
                      <td className="p-3 text-right tabular-nums">{fmtDuration(r.speakerMs / 1000)}</td>
                      <td className={`p-3 text-right tabular-nums ${r.overtimeMs > 0 ? "text-danger" : "text-muted"}`}>{r.overtimeMs > 0 ? "+" + fmtDuration(r.overtimeMs / 1000) : "—"}</td>
                      <td className="p-3 text-muted">{t(("rs_" + r.status) as TKey)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>

            {cur.speakerTotals.length > 0 && (
              <Card className="p-4">
                <h3 className="mb-2 text-sm font-semibold">{t("speakingTimes")}</h3>
                <ul className="grid gap-1 sm:grid-cols-2">
                  {cur.speakerTotals.map((x) => (
                    <li key={x.name + x.group} className="flex items-center justify-between rounded-md bg-panel2 px-3 py-1.5 text-sm">
                      <span>
                        {x.name} <span className="text-xs text-muted">· {x.group}</span>
                      </span>
                      <span className="tabular-nums">
                        {fmtDuration(x.ms / 1000)}
                        {x.overtimeMs > 0 && <span className="ml-2 text-danger">+{fmtDuration(x.overtimeMs / 1000)}</span>}
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </div>
        </div>
      )}

      <ConfirmModal open={!!del} title={t("delete")} message={t("deleteSessionConfirm")} confirmLabel={t("delete")} danger onConfirm={() => del && deleteSession(del.id)} onClose={() => setDel(null)} />
    </div>
  );
}
