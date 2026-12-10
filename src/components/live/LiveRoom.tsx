"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertOctagon,
  ChevronsRight,
  Check,
  Keyboard,
  Minus,
  MonitorPlay,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipBack,
  SkipForward,
  Square,
  Undo2,
  Volume2,
  VolumeX,
  Reply,
  Flag,
  CornerDownRight,
} from "lucide-react";
import { Avatar, Badge, Btn, Card, ConfirmModal, Select } from "@/components/ui";
import { TimerFace, ProgressBar } from "@/components/TimerFace";
import { GuardLink } from "@/components/AppShell";
import { LiveAudioPanel, useAudioConfig } from "./LiveAudioPanel";
import { useT, type TKey } from "@/i18n";
import {
  addSession,
  getLive,
  patchDebate,
  setLive,
  setStatus,
  useDebate,
  useLive,
  usePrefs,
} from "@/lib/storage";
import {
  adjustTime,
  buildSession,
  buildTurns,
  elapsedMs,
  endDebate,
  fmtClock,
  fmtDuration,
  generalMs,
  goTo,
  insertResponse,
  jumpTo,
  limitMs,
  newLive,
  pauseAll,
  resumeAll,
  setTurnGroup,
  setTurnSpeaker,
  speakerTotalsMs,
  startDebate,
  timerPause,
  timerReset,
  timerStart,
  timerStopAtLimit,
  timerView,
} from "@/lib/engine";
import { audioEngine, useAudioEngine } from "@/lib/audio";
import { fontScaleValue, useNow } from "@/lib/hooks";
import type { Debate, Live, SfxEvent } from "@/lib/types";

export function LiveRoom({ id }: { id: string }) {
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
  return <LiveInner debate={debate} />;
}

function isTyping(el: EventTarget | null): boolean {
  const e = el as HTMLElement | null;
  if (!e) return false;
  const tag = e.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.isContentEditable;
}

function LiveInner({ debate }: { debate: Debate }) {
  const id = debate.id;
  const t = useT();
  const prefs = usePrefs();
  const stored = useLive(id);
  const now = useNow(200);
  const eng = useAudioEngine();
  const s = debate.settings;
  const a = debate.audio;
  useAudioConfig(debate);

  const [confirmEnd, setConfirmEnd] = useState(false);
  const [confirmJump, setConfirmJump] = useState<number | null>(null);
  const [confirmNew, setConfirmNew] = useState(false);

  const view = useMemo<Live>(() => {
    if (stored && stored.phase !== "ready") return stored;
    const base = stored ?? newLive(id, [], s.mode);
    return { ...base, turns: buildTurns(debate, t) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stored, debate, t, id]);

  const viewRef = useRef(view);
  const debateRef = useRef(debate);
  const tRef = useRef(t);
  useEffect(() => {
    viewRef.current = view;
    debateRef.current = debate;
    tRef.current = t;
  });
  const fired = useRef(new Set<string>());
  const autoTimer = useRef<number | null>(null);

  const getBase = (): Live => {
    const cur = getLive(id);
    return cur && cur.phase !== "ready" ? cur : viewRef.current;
  };
  const apply = (fn: (l: Live, now: number) => Live, at: number = now): Live => {
    const base = getBase();
    const n = fn(base, at);
    if (n !== base) setLive(id, n);
    return n;
  };
  const sfx = (ev: SfxEvent) => {
    const c = debateRef.current.audio.sfxMap[ev];
    if (c?.enabled) void audioEngine.sfx(c.sound);
  };

  /* ---------- audio unlock on first interaction ---------- */
  useEffect(() => {
    const h = () => void audioEngine.unlock();
    window.addEventListener("pointerdown", h, { once: true });
    window.addEventListener("keydown", h, { once: true });
    return () => {
      window.removeEventListener("pointerdown", h);
      window.removeEventListener("keydown", h);
    };
  }, []);

  /* ---------- music policy ---------- */
  const timerRunning = view.timer.run === "running" && !view.paused;
  const musicAllowed = view.phase === "ended" ? true : view.phase === "running" ? (timerRunning ? a.musicDuringSpeaking : a.musicBetweenStages) : false;
  useEffect(() => {
    if (!musicAllowed && audioEngine.playing) audioEngine.pause(true);
    else if (musicAllowed && audioEngine.autoPaused && !audioEngine.playing) void audioEngine.resume();
  }, [musicAllowed]);

  // stage-specific tracks
  const prevIndex = useRef<number | null>(null);
  const turnNow = view.turns[view.index];
  useEffect(() => {
    if (view.phase !== "running") {
      prevIndex.current = null;
      return;
    }
    if (prevIndex.current !== null && prevIndex.current !== view.index && turnNow) {
      const tr = debateRef.current.audio.stageTracks[turnNow.stageId];
      if (tr) {
        const pl = debateRef.current.audio.playlist;
        void audioEngine.playQueue([tr, ...pl], 0, 1).then(() => {
          const l = viewRef.current;
          const allowed = l.timer.run === "running" ? debateRef.current.audio.musicDuringSpeaking : debateRef.current.audio.musicBetweenStages;
          if (!allowed) audioEngine.pause(true);
        });
      }
    }
    prevIndex.current = view.index;
  }, [view.index, view.phase, turnNow]);

  /* ---------- actions ---------- */
  const afterTransition = (n: Live) => {
    sfx("transition");
    if (n.timer.run === "running") setTimeout(() => sfx("speakerStart"), 700);
  };

  const begin = async () => {
    await audioEngine.unlock();
    apply((l, n) => startDebate(l, buildTurns(debateRef.current, tRef.current), n));
    setStatus(id, "in_progress");
    fired.current.clear();
    sfx("debateStart");
    const au = debateRef.current.audio;
    const q = [...(au.introTrackId ? [au.introTrackId] : []), ...au.playlist];
    if (q.length && au.musicBetweenStages) void audioEngine.playQueue(q, 0, au.introTrackId ? 1 : 0);
  };

  const finish = (at: number = now) => {
    const l = getBase();
    if (l.phase !== "running") return;
    if (autoTimer.current) window.clearTimeout(autoTimer.current);
    const n = apply((x, nw) => endDebate(x, nw), at);
    addSession(buildSession(n, debateRef.current, at));
    setStatus(id, "completed");
    sfx("end");
    const au = debateRef.current.audio;
    if (au.outroTrackId) void audioEngine.playQueue([au.outroTrackId], 0, 0, true);
  };

  const toggle = () => {
    const l = getBase();
    if (l.phase !== "running" || l.paused) return;
    if (l.timer.run === "running") apply((x, n) => timerPause(x, n));
    else {
      apply((x, n) => timerStart(x, n));
      if (l.timer.run === "idle") sfx("speakerStart");
    }
  };
  const reset = () => {
    const l = getBase();
    if (l.phase !== "running" || l.paused) return;
    fired.current.clear();
    apply((x) => timerReset(x));
  };
  const addTime = (sign: 1 | -1) => {
    const l = getBase();
    if (l.phase !== "running") return;
    apply((x) => adjustTime(x, sign * debateRef.current.settings.timeStep * 1000));
  };
  const goNext = (status: "done" | "skipped") => {
    const l = getBase();
    if (l.phase !== "running" || l.paused) return;
    if (l.index + 1 >= l.turns.length) {
      setConfirmEnd(true);
      return;
    }
    const nt = l.turns[l.index + 1];
    const n = apply((x, nw) => ({ ...goTo(x, x.index + 1, nw, status, nt.autoStart), returnIndex: null }));
    afterTransition(n);
  };
  const goPrev = () => {
    const l = getBase();
    if (l.phase !== "running" || l.paused || l.index === 0) return;
    const n = apply((x, nw) => ({ ...goTo(x, x.index - 1, nw, "back", false), returnIndex: null }));
    afterTransition(n);
  };
  const jump = (i: number) => {
    const l = getBase();
    if (l.phase !== "running" || l.paused || i === l.index) return;
    const n = apply((x, nw) => jumpTo(x, i, nw));
    afterTransition(n);
  };
  const returnToMain = () => {
    const l = getBase();
    if (l.returnIndex == null) return;
    const ri = l.returnIndex;
    const n = apply((x, nw) => ({ ...goTo(x, ri, nw, "back", false), returnIndex: null }));
    afterTransition(n);
  };
  const emergency = () => {
    const l = getBase();
    if (l.phase !== "running") return;
    if (l.paused) {
      apply((x, n) => resumeAll(x, n));
      sfx("resume");
    } else {
      apply((x, n) => pauseAll(x, n));
      sfx("pause");
    }
  };
  const toggleMute = () => patchDebate(id, (d) => ({ ...d, audio: { ...d.audio, muted: !d.audio.muted } }));
  const toggleMusic = async () => {
    await audioEngine.unlock();
    if (audioEngine.playing) audioEngine.pause();
    else if (audioEngine.currentId) await audioEngine.resume();
    else await audioEngine.playQueue(debateRef.current.audio.playlist);
  };

  /* ---------- tick: warnings, expiry, auto advance ---------- */
  useEffect(() => {
    const check = () => {
      const l = viewRef.current;
      if (l.phase !== "running" || l.paused || l.timer.run !== "running") return;
      const lim = limitMs(l);
      if (lim == null) return;
      const d = debateRef.current;
      const turn = l.turns[l.index];
      const rem = lim - elapsedMs(l, Date.now());
      for (const w of d.settings.warnings) {
        const key = `${turn.id}:${w}`;
        if (rem > w * 1000) fired.current.delete(key);
        else if (rem > 0 && lim > w * 1000 && !fired.current.has(key)) {
          fired.current.add(key);
          if (d.settings.warnSound) {
            const c = d.audio.sfxMap.warning;
            if (c?.enabled) void audioEngine.sfx(c.sound);
          }
        }
      }
      const xKey = `${turn.id}:x`;
      if (rem > 0) fired.current.delete(xKey);
      else if (!fired.current.has(xKey)) {
        fired.current.add(xKey);
        if (d.settings.expireSound) {
          const c = d.audio.sfxMap.expire;
          if (c?.enabled) void audioEngine.sfx(c.sound);
        }
        const auto = l.mode === "auto";
        if (auto || d.settings.expireBehavior === "stop") {
          setLive(id, timerStopAtLimit(getLive(id) ?? l));
          if (auto && !turn.manualAdvance) {
            const idx = l.index;
            if (autoTimer.current) window.clearTimeout(autoTimer.current);
            autoTimer.current = window.setTimeout(() => {
              const cur = getLive(id);
              if (!cur || cur.phase !== "running" || cur.paused || cur.index !== idx || cur.mode !== "auto") return;
              if (cur.index + 1 >= cur.turns.length) {
                finish(Date.now());
                return;
              }
              const nt = cur.turns[cur.index + 1];
              const n = goTo(cur, cur.index + 1, Date.now(), "done", true);
              void nt;
              setLive(id, { ...n, returnIndex: null });
              afterTransition({ ...n });
            }, Math.max(0, d.settings.autoAdvanceDelaySec) * 1000);
          }
        }
      }
    };
    const iv = window.setInterval(check, 150);
    return () => {
      window.clearInterval(iv);
      if (autoTimer.current) window.clearTimeout(autoTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  /* ---------- keyboard shortcuts ---------- */
  const handlers = {
    toggle,
    next: () => goNext("done"),
    prev: goPrev,
    reset,
    addTime: () => addTime(1),
    subTime: () => addTime(-1),
    skip: () => goNext("skipped"),
    mute: toggleMute,
    pauseAll: emergency,
    music: () => void toggleMusic(),
  };
  const handlersRef = useRef(handlers);
  useEffect(() => {
    handlersRef.current = handlers;
  });
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
      if ((e.target as HTMLElement)?.tagName === "BUTTON" && e.key === " ") return;
      let key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (key === "=") key = "+";
      if (key === "_") key = "-";
      const sc = prefs.shortcuts;
      const action = (Object.keys(sc) as (keyof typeof sc)[]).find((k) => sc[k] === key);
      if (!action) return;
      e.preventDefault();
      handlersRef.current[action]();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [prefs.shortcuts]);

  /* ---------- derived display data ---------- */
  const l = view;
  const turn = l.turns[l.index];
  const nextTurn = l.turns[l.index + 1];
  const group = (gid: string | null | undefined) => debate.groups.find((g) => g.id === gid);
  const person = (pid: string | null | undefined) => debate.participants.find((p) => p.id === pid);
  const curGroup = group(turn?.groupId);
  const curPerson = person(turn?.participantId);
  const tv = timerView(l, now, s);
  const color = curGroup?.color ?? "var(--muted)";
  const gMs = generalMs(l, now);
  const totals = speakerTotalsMs(l);
  const doneCount = Object.values(l.records).filter((r) => r.status === "done" || r.status === "skipped").length;
  const running = l.phase === "running";
  const lastSpoke = (() => {
    for (let i = l.index - 1; i >= 0; i--) {
      const r = l.records[l.turns[i].id];
      if (r && r.speakerMs > 0) return { turn: l.turns[i], rec: r };
    }
    return null;
  })();
  const lim = limitMs(l);
  const genLimitMs = s.generalLimitMin > 0 ? s.generalLimitMin * 60000 : null;
  const speakerOptions = (gid: string | null) => (gid ? debate.participants.filter((p) => p.groupId === gid) : debate.participants);
  const stateLabel = l.paused ? t("debatePaused") : l.timer.run === "running" ? t("timerRunning") : l.timer.run === "paused" ? t("timerPaused") : t("timerReady");

  if (!turn) {
    return (
      <Card className="mx-auto mt-10 max-w-lg p-8 text-center">
        <p className="mb-4">{t("noStages")}</p>
        <GuardLink href={`/debate/${id}/builder`} className="text-accent underline">
          {t("navBuilder")}
        </GuardLink>
      </Card>
    );
  }

  const setSpeaker = (i: number, pid: string) => apply((x) => setTurnSpeaker(x, i, pid || null));

  return (
    <div
      className="space-y-3"
      style={{ ["--fscale" as string]: fontScaleValue(s.fontScale) }}
      onClick={(e) => {
        // keep keyboard shortcuts (Space etc.) working after a mouse click on a control
        const b = (e.target as HTMLElement).closest("button");
        if (b && e.detail > 0) setTimeout(() => b.blur(), 0);
      }}
      onChange={(e) => {
        const el = e.target as HTMLElement;
        if (el.tagName === "SELECT") el.blur();
      }}
    >
      {/* top bar */}
      <Card className="flex flex-wrap items-center gap-x-4 gap-y-2 p-3">
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-bold">{debate.title}</h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
            <Badge color={l.phase === "running" ? (l.paused ? "#f59e0b" : "#22c55e") : l.phase === "ended" ? "#38bdf8" : "#8d99a9"}>
              {l.phase === "ready" ? t("phaseReady") : l.phase === "ended" ? t("phaseEnded") : stateLabel}
            </Badge>
            <span>
              {t("stageProgress", { i: Math.min(l.index + 1, l.turns.length), n: l.turns.length })}
            </span>
          </div>
        </div>

        <div className="flex rounded-md border border-line bg-canvas p-0.5" role="group" aria-label={t("mode")}>
          {(["manual", "auto"] as const).map((m) => (
            <button
              key={m}
              onClick={() => apply((x) => ({ ...x, mode: m }))}
              aria-pressed={l.mode === m}
              className={`h-9 rounded px-3 text-sm font-medium ${l.mode === m ? "bg-accent text-accentfg" : "text-muted hover:text-fg"}`}
            >
              {m === "manual" ? t("modeManual") : t("modeAuto")}
            </button>
          ))}
        </div>

        {s.showGeneralTimer && (
          <div className="text-center" title={t("generalTimer")}>
            <div className="text-[10px] uppercase tracking-wide text-muted">{t("generalTimer")}</div>
            <div className={`timer-digits text-2xl ${genLimitMs && gMs > genLimitMs ? "text-danger" : ""}`}>
              {fmtClock(gMs / 1000, "compact")}
              {genLimitMs ? <span className="text-sm font-normal text-muted"> / {fmtClock(genLimitMs / 1000, "compact")}</span> : null}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <Btn size="sm" onClick={() => window.open(`/present/${id}`, `debatool-present-${id}`)}>
            <MonitorPlay size={15} />
            {t("navPresent")}
          </Btn>
          <Btn size="sm" onClick={toggleMute} variant={a.muted ? "danger" : "secondary"} aria-pressed={a.muted}>
            {a.muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
            {a.muted ? t("unmute") : t("mute")}
          </Btn>
          {!eng.unlocked && (
            <Btn size="sm" variant="warn" onClick={() => void audioEngine.unlock()}>
              <Volume2 size={15} />
              {t("enableAudio")}
            </Btn>
          )}
          <Btn size="sm" variant="ghost" onClick={() => window.dispatchEvent(new Event("debatool:shortcuts"))} aria-label={t("shortcuts")} title={t("shortcuts")}>
            <Keyboard size={16} />
          </Btn>
          {running && (
            <Btn size="sm" variant={l.paused ? "success" : "warn"} onClick={emergency}>
              {l.paused ? <Play size={15} /> : <AlertOctagon size={15} />}
              {l.paused ? t("resumeDebate") : t("pauseDebate")}
            </Btn>
          )}
        </div>
      </Card>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_380px]">
        {/* main column */}
        <div className="space-y-3">
          <Card className="overflow-hidden" >
            <div className="h-1.5" style={{ background: color }} />
            <div className="p-4 md:p-6">
              <div className="flex flex-wrap items-center gap-2">
                <Badge>{t(("st_" + turn.type) as TKey)}</Badge>
                <Badge>{t(("tk_" + turn.timerKind) as TKey)}</Badge>
                <h2 className="text-lg font-semibold md:text-2xl">{turn.name}</h2>
                {l.returnIndex != null && <Badge color="#f59e0b">{t("offSequence")}</Badge>}
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-4">
                <Avatar src={curPerson?.photo} name={curPerson?.name ?? "?"} color={curGroup?.color} size={72} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-2xl font-bold md:text-4xl">{curPerson?.name ?? t("speakerUnassigned")}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-sm md:text-base">
                    <span className="inline-flex items-center gap-2 font-semibold" style={{ color }}>
                      <span className="h-3 w-3 rounded-full" style={{ background: color }} />
                      {curGroup ? t("hasFloor", { group: curGroup.name }) : t("noGroupFloor")}
                    </span>
                    {curPerson?.title && <span className="text-muted">· {curPerson.title}</span>}
                  </p>
                </div>
              </div>

              <div className="my-5 text-center">
                <TimerFace view={tv} running={l.timer.run === "running"} />
                <div className="mx-auto mt-3 max-w-xl">
                  <ProgressBar value={tv.progress} tone={tv.tone} color={curGroup?.color} />
                </div>
                <p className="mt-2 text-sm text-muted">
                  {tv.expired ? (
                    <span className="font-semibold text-danger">{tv.overtime ? t("overtime") : t("timeExpired")}</span>
                  ) : lim != null ? (
                    t("allotted", { time: fmtDuration(lim / 1000), mode: turn.timerMode === "down" ? t("countdown") : t("countup") })
                  ) : (
                    t("unlimitedStopwatch")
                  )}
                </p>
              </div>

              {turn.instructions && (
                <div className="rounded-md border border-line bg-canvas/60 p-3 text-sm">
                  <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted">{t("instructions")}</span>
                  {turn.instructions}
                </div>
              )}

              <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                <div className="rounded-md bg-panel2 p-2.5">
                  <span className="block text-xs text-muted">{t("justSpoke")}</span>
                  {lastSpoke ? (
                    <span className="font-medium">
                      {person(lastSpoke.rec.participantId)?.name ?? "—"} · {group(lastSpoke.rec.groupId)?.name ?? "—"} · {fmtDuration(lastSpoke.rec.speakerMs / 1000)}
                    </span>
                  ) : (
                    <span className="text-muted">—</span>
                  )}
                </div>
                <div className="rounded-md bg-panel2 p-2.5">
                  <span className="block text-xs text-muted">{t("speaksNext")}</span>
                  {nextTurn ? (
                    <span className="font-medium">
                      {person(nextTurn.participantId)?.name ?? t("speakerUnassigned")} · {group(nextTurn.groupId)?.name ?? t("noGroup")} · {nextTurn.name}
                    </span>
                  ) : (
                    <span className="text-muted">{t("lastStage")}</span>
                  )}
                </div>
              </div>
            </div>
          </Card>

          {/* controls */}
          {l.phase === "ready" && (
            <Card className="p-4 text-center">
              <p className="mb-3 text-sm text-muted">{t("readyHint")}</p>
              <Btn size="xl" variant="success" className="w-full sm:w-auto sm:min-w-72" onClick={() => void begin()}>
                <Flag size={22} />
                {t("startDebate")}
              </Btn>
            </Card>
          )}

          {l.phase === "ended" && (
            <Card className="space-y-3 p-4 text-center">
              <p className="text-lg font-semibold">{t("debateEnded")}</p>
              <p className="text-sm text-muted">{t("debateEndedHint", { time: fmtDuration(gMs / 1000) })}</p>
              <div className="flex flex-wrap justify-center gap-2">
                <GuardLink href={`/debate/${id}/history`} className="inline-flex h-10 items-center rounded-md bg-accent px-4 text-sm font-medium text-accentfg">
                  {t("viewSummary")}
                </GuardLink>
                <Btn onClick={() => setConfirmNew(true)}>{t("newSession")}</Btn>
              </div>
            </Card>
          )}

          {running && (
            <Card className="space-y-3 p-3 md:p-4">
              {l.paused && <div className="rounded-md bg-warn/15 p-2 text-center text-sm font-semibold text-warn">{t("debatePausedBanner")}</div>}
              <div className="grid grid-cols-[1fr_2fr_1fr] gap-2 md:gap-3">
                <Btn size="xl" onClick={goPrev} disabled={l.paused || l.index === 0} title={`${t("prevStage")} (${prefs.shortcuts.prev.toUpperCase()})`}>
                  <SkipBack size={22} />
                  <span className="hidden md:inline">{t("prevStage")}</span>
                </Btn>
                <Btn
                  size="xl"
                  variant={l.timer.run === "running" ? "warn" : "primary"}
                  onClick={toggle}
                  disabled={l.paused}
                  title="Space"
                  className="text-xl"
                >
                  {l.timer.run === "running" ? <Pause size={26} /> : <Play size={26} />}
                  {l.timer.run === "running" ? t("pause") : l.timer.run === "paused" ? t("resume") : t("start")}
                </Btn>
                <Btn size="xl" variant="secondary" onClick={() => goNext("done")} disabled={l.paused} title={`${t("finishStage")} (${prefs.shortcuts.next.toUpperCase()})`}>
                  <Check size={22} />
                  <span className="hidden md:inline">{l.index + 1 >= l.turns.length ? t("finishDebate") : t("finishStage")}</span>
                </Btn>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Btn size="lg" onClick={reset} disabled={l.paused}>
                  <RotateCcw size={18} />
                  {t("resetTimer")}
                </Btn>
                <Btn size="lg" onClick={() => addTime(-1)} disabled={l.paused || !turn.timed}>
                  <Minus size={18} />
                  {s.timeStep}{t("secShort")}
                </Btn>
                <Btn size="lg" onClick={() => addTime(1)} disabled={l.paused || !turn.timed}>
                  <Plus size={18} />
                  {s.timeStep}{t("secShort")}
                </Btn>
                <Btn size="lg" onClick={() => goNext("skipped")} disabled={l.paused}>
                  <SkipForward size={18} />
                  {t("skipStage")}
                </Btn>
              </div>

              <div className="grid gap-3 border-t border-line pt-3 md:grid-cols-2">
                <div>
                  <span className="mb-1 block text-xs font-medium text-muted">{t("currentSpeaker")}</span>
                  <Select value={turn.participantId ?? ""} onChange={(e) => setSpeaker(l.index, e.target.value)}>
                    <option value="">{t("unassigned")}</option>
                    {speakerOptions(turn.groupId).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                        {turn.groupId ? "" : ` (${group(p.groupId)?.name})`}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <span className="mb-1 block text-xs font-medium text-muted">{t("switchGroup")}</span>
                  <div className="flex gap-1.5">
                    {debate.groups.map((g) => (
                      <button
                        key={g.id}
                        onClick={() => apply((x) => setTurnGroup(x, x.index, g.id))}
                        aria-pressed={turn.groupId === g.id}
                        className="flex h-10 min-w-0 flex-1 items-center justify-center gap-2 rounded-md border px-2 text-sm font-medium"
                        style={{ borderColor: turn.groupId === g.id ? g.color : "var(--line)", background: turn.groupId === g.id ? g.color + "26" : "transparent" }}
                      >
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: g.color }} />
                        <span className="truncate">{g.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 md:col-span-2">
                  <Btn size="sm" onClick={() => apply((x) => insertResponse(x, debate, t))} disabled={l.paused}>
                    <Reply size={15} />
                    {t("addResponseTurn")}
                  </Btn>
                  {l.returnIndex != null && (
                    <Btn size="sm" variant="warn" onClick={returnToMain} disabled={l.paused}>
                      <Undo2 size={15} />
                      {t("returnToMain")}
                    </Btn>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-line pt-3">
                <span className="text-xs text-muted">{t("dangerZone")}</span>
                <Btn variant="danger" size="sm" onClick={() => setConfirmEnd(true)}>
                  <Square size={14} />
                  {t("endDebate")}
                </Btn>
              </div>
            </Card>
          )}
        </div>

        {/* side column */}
        <div className="space-y-3">
          <Card className="p-3">
            <div className="mb-2 flex items-center justify-between text-xs text-muted">
              <span>{t("progress")}</span>
              <span>
                {doneCount}/{l.turns.length}
              </span>
            </div>
            <ProgressBar value={l.turns.length ? doneCount / l.turns.length : 0} tone="normal" />
          </Card>

          <Card className="p-3">
            <h3 className="mb-2 text-sm font-semibold">{t("nextUp")}</h3>
            {nextTurn ? (
              <div className="space-y-2">
                <div className="flex items-center gap-2 rounded-md border border-line p-2" style={{ borderLeft: `4px solid ${group(nextTurn.groupId)?.color ?? "var(--line)"}` }}>
                  <Avatar src={person(nextTurn.participantId)?.photo} name={person(nextTurn.participantId)?.name ?? "?"} color={group(nextTurn.groupId)?.color} size={36} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{person(nextTurn.participantId)?.name ?? t("speakerUnassigned")}</p>
                    <p className="truncate text-xs text-muted">
                      {group(nextTurn.groupId)?.name ?? t("noGroup")} · {nextTurn.name} · {nextTurn.timed ? fmtDuration(nextTurn.durationSec) : t("unlimited")}
                    </p>
                  </div>
                </div>
                <div>
                  <span className="mb-1 block text-xs font-medium text-muted">{t("selectNextSpeaker")}</span>
                  <Select value={nextTurn.participantId ?? ""} onChange={(e) => setSpeaker(l.index + 1, e.target.value)} disabled={l.phase === "ended"}>
                    <option value="">{t("unassigned")}</option>
                    {speakerOptions(nextTurn.groupId).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                        {nextTurn.groupId ? "" : ` (${group(p.groupId)?.name})`}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted">{t("lastStage")}</p>
            )}
          </Card>

          <Card className="p-3">
            <h3 className="mb-2 text-sm font-semibold">{t("teams")}</h3>
            <div className="space-y-3">
              {debate.groups.map((g) => (
                <div key={g.id}>
                  <p className="mb-1 flex items-center gap-2 text-sm font-semibold" style={{ color: g.color }}>
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: g.color }} />
                    {g.name}
                    {turn.groupId === g.id && <Badge color={g.color}>{t("hasFloorShort")}</Badge>}
                  </p>
                  <ul className="space-y-0.5">
                    {debate.participants
                      .filter((p) => p.groupId === g.id)
                      .map((p) => {
                        const speaking = p.id === turn.participantId;
                        return (
                          <li key={p.id} className={`flex items-center gap-2 rounded px-2 py-1 text-sm ${speaking ? "bg-panel2 font-semibold" : ""}`}>
                            {speaking ? <ChevronsRight size={14} style={{ color: g.color }} /> : <span className="w-3.5" />}
                            <span className="min-w-0 flex-1 truncate">{p.name}</span>
                            <span className="tabular-nums text-xs text-muted">{fmtDuration((totals[p.id] ?? 0) / 1000)}</span>
                          </li>
                        );
                      })}
                  </ul>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-3">
            <h3 className="mb-2 text-sm font-semibold">{t("sequence")}</h3>
            <ol className="max-h-[360px] space-y-1 overflow-y-auto pr-1">
              {l.turns.map((x, i) => {
                const r = l.records[x.id];
                const g = group(x.groupId);
                const cur = i === l.index;
                const st = r?.status;
                return (
                  <li key={x.id}>
                    <button
                      type="button"
                      disabled={!running || l.paused || cur}
                      onClick={() => (l.timer.run !== "idle" ? setConfirmJump(i) : jump(i))}
                      className={`flex w-full items-center gap-2 rounded-md border px-2 py-1.5 text-left text-sm disabled:cursor-default ${cur ? "border-accent bg-accent/10" : "border-transparent hover:bg-panel2"} ${st === "done" || st === "skipped" ? "opacity-60" : ""}`}
                      style={{ borderLeft: `3px solid ${g?.color ?? "var(--line)"}` }}
                    >
                      <span className="w-5 shrink-0 text-center text-xs text-muted">{st === "done" ? <Check size={13} className="text-ok" /> : st === "skipped" ? <CornerDownRight size={13} /> : i + 1}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{x.name}</span>
                        <span className="block truncate text-xs text-muted">{person(x.participantId)?.name ?? t("unassigned")}</span>
                      </span>
                      <span className="shrink-0 text-xs tabular-nums text-muted">{x.timed ? fmtDuration(x.durationSec) : "∞"}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </Card>

          <LiveAudioPanel debate={debate} />
        </div>
      </div>

      <ConfirmModal
        open={confirmEnd}
        title={t("endDebate")}
        message={t("endDebateConfirm")}
        confirmLabel={t("endDebate")}
        danger
        onConfirm={() => finish(now)}
        onClose={() => setConfirmEnd(false)}
      />
      <ConfirmModal
        open={confirmJump !== null}
        title={t("jumpToStage")}
        message={t("jumpConfirm")}
        confirmLabel={t("jumpToStage")}
        onConfirm={() => confirmJump !== null && jump(confirmJump)}
        onClose={() => setConfirmJump(null)}
      />
      <ConfirmModal
        open={confirmNew}
        title={t("newSession")}
        message={t("newSessionConfirm")}
        confirmLabel={t("newSession")}
        onConfirm={() => {
          setLive(id, null);
          setStatus(id, "ready");
          fired.current.clear();
        }}
        onClose={() => setConfirmNew(false)}
      />
    </div>
  );
}
