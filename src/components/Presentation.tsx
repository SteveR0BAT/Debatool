"use client";

import { useEffect, useMemo, useState } from "react";
import { Maximize2, Minimize2 } from "lucide-react";
import { useT, type TKey } from "@/i18n";
import { useDebate, useLive } from "@/lib/storage";
import { buildTurns, fmtClock, fmtDuration, generalMs, newLive, timerView } from "@/lib/engine";
import { fontScaleValue, useNow } from "@/lib/hooks";
import { Avatar } from "./ui";
import { ProgressBar, TimerFace } from "./TimerFace";
import type { Live } from "@/lib/types";

export function Presentation({ id }: { id: string }) {
  const { debate, loaded } = useDebate(id);
  const stored = useLive(id);
  const t = useT();
  const now = useNow(200);
  const [full, setFull] = useState(false);

  useEffect(() => {
    const h = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", h);
    return () => document.removeEventListener("fullscreenchange", h);
  }, []);

  const view = useMemo<Live | null>(() => {
    if (!debate) return null;
    if (stored && stored.phase !== "ready") return stored;
    const base = stored ?? newLive(id, [], debate.settings.mode);
    return { ...base, turns: buildTurns(debate, t) };
  }, [stored, debate, t, id]);

  useEffect(() => {
    if (debate) document.title = debate.title;
  }, [debate]);

  if (!loaded) return null;
  if (!debate || !view)
    return <div className="flex min-h-screen items-center justify-center text-2xl text-muted">{t("notFound")}</div>;

  const s = debate.settings;
  const p = s.presentation;
  const l = view;
  const turn = l.turns[l.index];
  const next = l.turns[l.index + 1];
  const group = (gid?: string | null) => debate.groups.find((g) => g.id === gid);
  const person = (pid?: string | null) => debate.participants.find((x) => x.id === pid);
  const cg = group(turn?.groupId);
  const cp = person(turn?.participantId);
  const tv = timerView(l, now, s);
  const waiting = l.phase === "ready";
  const ended = l.phase === "ended";
  const color = cg?.color ?? "var(--muted)";
  const doneCount = Object.values(l.records).filter((r) => r.status === "done" || r.status === "skipped").length;
  const half = Math.ceil(debate.groups.length / 2);
  const leftGroups = debate.groups.slice(0, half);
  const rightGroups = debate.groups.slice(half);

  const groupCard = (gid: string) => {
    const g = debate.groups.find((x) => x.id === gid)!;
    const active = !waiting && !ended && turn?.groupId === g.id;
    return (
      <div
        key={g.id}
        className="rounded-xl border-2 bg-panel p-4 transition-all"
        style={{ borderColor: active ? g.color : "var(--line)", opacity: active || waiting || ended || !turn?.groupId ? 1 : 0.55, boxShadow: active ? `0 0 0 4px ${g.color}33` : undefined }}
      >
        <div className="flex items-center gap-3">
          {g.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={g.logo} alt={g.name} className="h-14 w-14 rounded-lg object-cover" />
          ) : (
            <span className="h-14 w-2 rounded-full" style={{ background: g.color }} />
          )}
          <div className="min-w-0">
            <p className="truncate text-2xl font-bold" style={{ color: g.color }}>
              {g.name}
            </p>
            {g.description && <p className="truncate text-sm text-muted">{g.description}</p>}
          </div>
        </div>
        <ul className="mt-3 space-y-1.5">
          {debate.participants
            .filter((x) => x.groupId === g.id)
            .map((x) => {
              const speaking = active && x.id === turn?.participantId;
              return (
                <li key={x.id} className={`flex items-center gap-2 rounded-md px-2 py-1 text-lg ${speaking ? "font-bold" : "text-muted"}`} style={speaking ? { background: g.color + "30", color: "var(--fg)" } : undefined}>
                  {p.showPhotos && <Avatar src={x.photo} name={x.name} color={g.color} size={28} />}
                  <span className="truncate">{x.name}</span>
                </li>
              );
            })}
        </ul>
      </div>
    );
  };

  return (
    <div className="flex min-h-screen flex-col bg-canvas p-4 text-fg md:p-6" style={{ ["--fscale" as string]: fontScaleValue(s.fontScale) }}>
      <div className="mb-4 flex items-start justify-between gap-4">
        <div className="min-w-0">
          {p.showTitle && <h1 className="truncate text-2xl font-bold md:text-4xl">{debate.title}</h1>}
          {p.showTitle && debate.description && <p className="mt-1 truncate text-base text-muted">{debate.description}</p>}
        </div>
        <div className="flex items-center gap-4">
          {p.showGeneral && (
            <div className="text-right">
              <div className="text-xs uppercase tracking-wide text-muted">{t("generalTimer")}</div>
              <div className="timer-digits text-3xl">{fmtClock(generalMs(l, now) / 1000, "compact")}</div>
            </div>
          )}
          <button
            type="button"
            aria-label={t("fullscreen")}
            title={t("fullscreen")}
            onClick={() => (document.fullscreenElement ? void document.exitFullscreen() : void document.documentElement.requestFullscreen())}
            className="rounded-md p-2 text-muted opacity-40 hover:bg-panel2 hover:opacity-100"
          >
            {full ? <Minimize2 size={20} /> : <Maximize2 size={20} />}
          </button>
        </div>
      </div>

      <div className={`grid flex-1 items-stretch gap-4 ${p.showGroups ? "lg:grid-cols-[minmax(240px,1fr)_minmax(0,2.2fr)_minmax(240px,1fr)]" : ""}`}>
        {p.showGroups && <div className="space-y-4">{leftGroups.map((g) => groupCard(g.id))}</div>}

        <div className="flex flex-col items-center justify-center rounded-xl border border-line bg-panel p-6 text-center" style={{ borderTop: `6px solid ${waiting || ended ? "var(--line)" : color}` }}>
          {waiting && (
            <div>
              <p className="text-4xl font-bold md:text-6xl">{t("presWaiting")}</p>
              {turn && p.showNext && <p className="mt-4 text-xl text-muted">{t("firstUp")}: {person(turn.participantId)?.name ?? turn.name} · {group(turn.groupId)?.name ?? ""}</p>}
            </div>
          )}
          {ended && (
            <div>
              <p className="text-4xl font-bold md:text-6xl">{t("presEnded")}</p>
              <p className="mt-3 text-xl text-muted">{fmtDuration(generalMs(l, now) / 1000)}</p>
            </div>
          )}
          {!waiting && !ended && turn && (
            <>
              {p.showStage && <p className="text-2xl font-semibold uppercase tracking-wide text-muted md:text-3xl">{turn.name}</p>}
              {p.showStage && <p className="mt-1 text-base text-muted">{t(("st_" + turn.type) as TKey)}</p>}
              {p.showSpeaker && (
                <div className="mt-5 flex flex-col items-center gap-3">
                  {p.showPhotos && <Avatar src={cp?.photo ?? cg?.logo} name={cp?.name ?? cg?.name ?? "?"} color={cg?.color} size={112} />}
                  <p className="text-4xl font-extrabold md:text-6xl">{cp?.name ?? (cg ? cg.name : "")}</p>
                  {cp?.title && <p className="text-xl text-muted">{cp.title}</p>}
                  {cg && (
                    <p className="inline-flex items-center gap-2 text-2xl font-semibold" style={{ color }}>
                      <span className="h-4 w-4 rounded-full" style={{ background: color }} />
                      {cg.name}
                    </p>
                  )}
                </div>
              )}
              <div className="mt-6 w-full">
                <TimerFace view={tv} size="clamp(5rem, 16vw, 14rem)" running={l.timer.run === "running"} />
                <div className="mx-auto mt-4 max-w-3xl">
                  <ProgressBar value={tv.progress} tone={tv.tone} color={cg?.color} />
                </div>
                {tv.expired && <p className="mt-3 text-3xl font-bold text-danger">{tv.overtime ? t("overtime") : t("timeExpired")}</p>}
                {l.paused && <p className="mt-3 text-3xl font-bold text-warn">{t("debatePaused")}</p>}
              </div>
              {p.showInstructions && turn.instructions && <p className="mt-5 max-w-3xl text-xl text-muted">{turn.instructions}</p>}
            </>
          )}
        </div>

        {p.showGroups && <div className="space-y-4">{rightGroups.map((g) => groupCard(g.id))}</div>}
      </div>

      {(p.showNext || p.showProgress) && !ended && (
        <div className="mt-4 flex flex-wrap items-center gap-4 rounded-xl border border-line bg-panel px-4 py-3">
          {p.showNext && (
            <div className="min-w-0 flex-1">
              <span className="text-xs uppercase tracking-wide text-muted">{t("nextUp")}</span>
              {next ? (
                <p className="truncate text-xl font-semibold">
                  <span style={{ color: group(next.groupId)?.color }}>{person(next.participantId)?.name ?? group(next.groupId)?.name ?? ""}</span>
                  <span className="text-muted"> · {next.name}</span>
                </p>
              ) : (
                <p className="text-xl text-muted">{t("lastStage")}</p>
              )}
            </div>
          )}
          {p.showProgress && (
            <div className="w-full max-w-md sm:w-80">
              <div className="mb-1 flex justify-between text-xs text-muted">
                <span>{t("progress")}</span>
                <span>{Math.min(l.index + (waiting ? 0 : 1), l.turns.length)} / {l.turns.length}</span>
              </div>
              <ProgressBar value={l.turns.length ? doneCount / l.turns.length : 0} tone="normal" />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
