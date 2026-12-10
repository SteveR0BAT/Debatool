import type {
  Debate,
  DebateSettings,
  Live,
  Rec,
  Session,
  SessionRow,
  TimeFormat,
  Turn,
} from "./types";
import { uid } from "./util";

type TFn = (key: never, vars?: Record<string, string | number>) => string;
const tt = (t: unknown) => t as (key: string) => string;

/* ---------- group / turn helpers ---------- */

export function opposingGroupId(d: Pick<Debate, "groups">, groupId: string | null): string | null {
  if (!groupId || d.groups.length < 2) return null;
  const i = d.groups.findIndex((g) => g.id === groupId);
  if (i < 0) return null;
  return d.groups[(i + 1) % d.groups.length].id;
}

export function buildTurns(d: Debate, t: TFn): Turn[] {
  const tr = tt(t);
  const turns: Turn[] = [];
  for (const s of d.stages) {
    const active = d.settings.activeTimers[s.timerKind] !== false;
    const timed = s.timed && active;
    const pOk = (pid: string | null, gid: string | null) =>
      pid && d.participants.some((p) => p.id === pid && (!gid || p.groupId === gid)) ? pid : null;
    turns.push({
      id: s.id + ":main",
      stageId: s.id,
      kind: "main",
      name: s.name,
      type: s.type,
      timerKind: s.timerKind,
      groupId: s.groupId && d.groups.some((g) => g.id === s.groupId) ? s.groupId : null,
      participantId: pOk(s.participantId, s.groupId),
      timed,
      durationSec: s.durationSec,
      timerMode: s.timerMode,
      autoStart: s.autoStart,
      manualAdvance: s.manualAdvance,
      instructions: s.instructions,
    });
    const opp = opposingGroupId(d, s.groupId);
    if (s.response && opp) {
      for (let r = 1; r <= Math.max(1, s.responseRounds); r++) {
        const respActive = d.settings.activeTimers.response !== false;
        turns.push({
          id: `${s.id}:r${r}`,
          stageId: s.id,
          kind: "response",
          name: `${s.name} — ${tr("response")}${s.responseRounds > 1 ? ` ${r}` : ""}`,
          type: "response",
          timerKind: "response",
          groupId: opp,
          participantId: r === 1 ? pOk(s.responseParticipantId, opp) : null,
          timed: s.timed && respActive,
          durationSec: s.responseDurationSec,
          timerMode: s.timerMode,
          autoStart: s.autoStart,
          manualAdvance: s.manualAdvance,
          instructions: "",
        });
      }
    }
  }
  return turns;
}

/* ---------- time formatting ---------- */

export function fmtClock(totalSec: number, fmt: TimeFormat): string {
  const s = Math.max(0, Math.floor(totalSec));
  if (fmt === "seconds") return String(s);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const p2 = (n: number) => String(n).padStart(2, "0");
  if (h > 0) return `${h}:${p2(m)}:${p2(sec)}`;
  if (fmt === "compact") return `${m}:${p2(sec)}`;
  return `${p2(m)}:${p2(sec)}`;
}

export function fmtDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

/* ---------- timer math (timestamp based) ---------- */

export function elapsedMs(l: Live, now: number): number {
  const t = l.timer;
  return t.acc + (t.run === "running" && t.since != null ? Math.max(0, now - t.since) : 0);
}

export function limitMs(l: Live): number | null {
  const turn = l.turns[l.index];
  if (!turn || !turn.timed) return null;
  return Math.max(0, turn.durationSec * 1000 + l.timer.adj);
}

export function generalMs(l: Live, now: number): number {
  return l.general.acc + (l.general.since != null ? Math.max(0, now - l.general.since) : 0);
}

export type Tone = "normal" | "warn" | "expired";

export interface TimerView {
  text: string;
  overtime: boolean;
  expired: boolean;
  tone: Tone;
  progress: number | null;
  limited: boolean;
}

export function timerView(l: Live, now: number, s: DebateSettings): TimerView {
  const turn = l.turns[l.index];
  const el = elapsedMs(l, now);
  const lim = limitMs(l);
  const started = l.timer.run !== "idle";
  if (!turn) return { text: fmtClock(0, s.timeFormat), overtime: false, expired: false, tone: "normal", progress: null, limited: false };
  if (lim == null) {
    return { text: fmtClock(el / 1000, s.timeFormat), overtime: false, expired: false, tone: "normal", progress: null, limited: false };
  }
  const rem = lim - el;
  const expired = started && rem <= 0;
  let text: string;
  if (turn.timerMode === "down") {
    text = rem >= 0 ? fmtClock(Math.ceil(rem / 1000), s.timeFormat) : "+" + fmtClock(Math.floor(-rem / 1000), s.timeFormat);
  } else {
    text = fmtClock(el / 1000, s.timeFormat);
  }
  const maxWarn = s.warnings.length ? Math.max(...s.warnings) * 1000 : 0;
  const tone: Tone = expired ? "expired" : s.warnVisual && started && rem <= maxWarn && lim > maxWarn ? "warn" : "normal";
  return { text, overtime: rem < 0, expired, tone, progress: lim > 0 ? Math.min(1, el / lim) : 1, limited: true };
}

/* ---------- live state transitions (pure) ---------- */

export function newLive(debateId: string, turns: Turn[], mode: "manual" | "auto"): Live {
  return {
    debateId,
    phase: "ready",
    mode,
    turns,
    index: 0,
    timer: { run: "idle", since: null, acc: 0, adj: 0 },
    general: { since: null, acc: 0 },
    paused: false,
    wasRunning: false,
    records: {},
    returnIndex: null,
    startedAt: null,
    endedAt: null,
  };
}

function rec(l: Live, turnId: string): Rec {
  const turn = l.turns.find((t) => t.id === turnId);
  return (
    l.records[turnId] ?? {
      turnId,
      status: "pending",
      speakerMs: 0,
      overtimeMs: 0,
      participantId: turn?.participantId ?? null,
      groupId: turn?.groupId ?? null,
    }
  );
}

export function startDebate(l: Live, turns: Turn[], now: number): Live {
  const n = structuredClone(l);
  n.turns = turns;
  n.phase = "running";
  n.index = 0;
  n.timer = { run: "idle", since: null, acc: 0, adj: 0 };
  n.general = { since: now, acc: 0 };
  n.paused = false;
  n.records = {};
  n.startedAt = now;
  n.endedAt = null;
  n.returnIndex = null;
  return enterTurn(n, 0, now, turns[0]?.autoStart ?? false);
}

function enterTurn(n: Live, i: number, now: number, run: boolean): Live {
  n.index = i;
  n.timer = { run: "idle", since: null, acc: 0, adj: 0 };
  const turn = n.turns[i];
  if (turn) {
    const r = rec(n, turn.id);
    r.status = "active";
    r.participantId = turn.participantId;
    r.groupId = turn.groupId;
    n.records[turn.id] = r;
    if (run && n.phase === "running" && !n.paused) n.timer = { run: "running", since: now, acc: 0, adj: 0 };
  }
  return n;
}

function commit(n: Live, now: number, status: "done" | "skipped" | "back") {
  const turn = n.turns[n.index];
  if (!turn) return;
  const el = elapsedMs(n, now);
  const lim = limitMs(n);
  const r = rec(n, turn.id);
  r.speakerMs += el;
  if (lim != null && el > lim) r.overtimeMs += el - lim;
  r.participantId = turn.participantId;
  r.groupId = turn.groupId;
  r.status = status === "back" ? (r.speakerMs > 0 ? "done" : "pending") : status;
  n.records[turn.id] = r;
}

export function timerStart(l: Live, now: number): Live {
  if (l.phase !== "running" || l.paused || l.timer.run === "running") return l;
  const n = structuredClone(l);
  n.timer.run = "running";
  n.timer.since = now;
  return n;
}

export function timerPause(l: Live, now: number): Live {
  if (l.timer.run !== "running") return l;
  const n = structuredClone(l);
  n.timer.acc = elapsedMs(l, now);
  n.timer.run = "paused";
  n.timer.since = null;
  return n;
}

/** Pause at exactly the limit (used when time expires and overtime is not allowed). */
export function timerStopAtLimit(l: Live): Live {
  const lim = limitMs(l);
  if (lim == null || l.timer.run !== "running") return l;
  const n = structuredClone(l);
  n.timer.acc = lim;
  n.timer.run = "paused";
  n.timer.since = null;
  return n;
}

export function timerReset(l: Live): Live {
  const n = structuredClone(l);
  n.timer = { run: "idle", since: null, acc: 0, adj: 0 };
  return n;
}

export function adjustTime(l: Live, deltaMs: number): Live {
  const turn = l.turns[l.index];
  if (!turn || !turn.timed) return l;
  const n = structuredClone(l);
  n.timer.adj = Math.max(-turn.durationSec * 1000, n.timer.adj + deltaMs);
  return n;
}

export function goTo(
  l: Live,
  i: number,
  now: number,
  status: "done" | "skipped" | "back",
  run: boolean,
): Live {
  if (l.phase !== "running") return l;
  if (i < 0 || i >= l.turns.length) return l;
  const n = structuredClone(l);
  commit(n, now, status);
  return enterTurn(n, i, now, run);
}

export function jumpTo(l: Live, i: number, now: number): Live {
  const n = goTo(l, i, now, "back", false);
  if (n === l) return l;
  if (n.returnIndex == null) n.returnIndex = l.index;
  return n;
}

export function endDebate(l: Live, now: number): Live {
  if (l.phase !== "running") return l;
  const n = structuredClone(l);
  commit(n, now, "back");
  if (n.records[n.turns[n.index]?.id]?.status === "active") {
    /* nothing */
  }
  // Mark current turn done if time was used, else leave pending
  n.general = { since: null, acc: generalMs(l, now) };
  n.timer = { run: "idle", since: null, acc: 0, adj: 0 };
  n.phase = "ended";
  n.paused = false;
  n.endedAt = now;
  return n;
}

export function pauseAll(l: Live, now: number): Live {
  if (l.phase !== "running" || l.paused) return l;
  const n = structuredClone(l);
  n.wasRunning = l.timer.run === "running";
  if (n.wasRunning) {
    n.timer.acc = elapsedMs(l, now);
    n.timer.run = "paused";
    n.timer.since = null;
  }
  n.general = { since: null, acc: generalMs(l, now) };
  n.paused = true;
  return n;
}

export function resumeAll(l: Live, now: number): Live {
  if (l.phase !== "running" || !l.paused) return l;
  const n = structuredClone(l);
  n.paused = false;
  n.general = { since: now, acc: l.general.acc };
  if (n.wasRunning) {
    n.timer.run = "running";
    n.timer.since = now;
  }
  n.wasRunning = false;
  return n;
}

export function setTurnSpeaker(l: Live, i: number, participantId: string | null): Live {
  const n = structuredClone(l);
  if (!n.turns[i]) return l;
  n.turns[i].participantId = participantId;
  const r = n.records[n.turns[i].id];
  if (r) r.participantId = participantId;
  return n;
}

export function setTurnGroup(l: Live, i: number, groupId: string | null): Live {
  const n = structuredClone(l);
  if (!n.turns[i]) return l;
  n.turns[i].groupId = groupId;
  n.turns[i].participantId = null;
  const r = n.records[n.turns[i].id];
  if (r) {
    r.groupId = groupId;
    r.participantId = null;
  }
  return n;
}

export function insertResponse(l: Live, d: Debate, t: TFn): Live {
  const cur = l.turns[l.index];
  if (!cur) return l;
  const n = structuredClone(l);
  const gid = opposingGroupId(d, cur.groupId) ?? cur.groupId;
  const turn: Turn = {
    id: uid("x"),
    stageId: cur.stageId,
    kind: "response",
    name: `${cur.name} — ${tt(t)("response")}`,
    type: "response",
    timerKind: "response",
    groupId: gid,
    participantId: null,
    timed: cur.timed,
    durationSec: cur.kind === "response" ? cur.durationSec : Math.max(30, Math.round(cur.durationSec / 2)),
    timerMode: cur.timerMode,
    autoStart: false,
    manualAdvance: cur.manualAdvance,
    instructions: "",
  };
  n.turns.splice(l.index + 1, 0, turn);
  if (n.returnIndex != null && n.returnIndex > l.index) n.returnIndex++;
  return n;
}

/* ---------- sessions ---------- */

export function buildSession(l: Live, d: Debate, now: number): Session {
  const rows: SessionRow[] = l.turns.map((turn) => {
    const r = l.records[turn.id];
    const group = d.groups.find((g) => g.id === (r?.groupId ?? turn.groupId));
    const p = d.participants.find((x) => x.id === (r?.participantId ?? turn.participantId));
    return {
      turnName: turn.name,
      groupName: group?.name ?? "—",
      groupColor: group?.color ?? "#888888",
      speaker: p?.name ?? "—",
      limitSec: turn.timed ? turn.durationSec : null,
      speakerMs: r?.speakerMs ?? 0,
      overtimeMs: r?.overtimeMs ?? 0,
      status: r?.status === "active" ? (r.speakerMs > 0 ? "done" : "pending") : (r?.status ?? "pending"),
    };
  });
  const totals = new Map<string, { name: string; group: string; ms: number; overtimeMs: number }>();
  for (const row of rows) {
    if (row.speaker === "—" || row.speakerMs <= 0) continue;
    const key = row.speaker + "|" + row.groupName;
    const e = totals.get(key) ?? { name: row.speaker, group: row.groupName, ms: 0, overtimeMs: 0 };
    e.ms += row.speakerMs;
    e.overtimeMs += row.overtimeMs;
    totals.set(key, e);
  }
  return {
    id: uid("s"),
    debateId: d.id,
    title: d.title,
    startedAt: l.startedAt ?? now,
    endedAt: l.endedAt ?? now,
    totalMs: generalMs(l, now),
    groups: d.groups.map((g) => ({
      name: g.name,
      color: g.color,
      participants: d.participants.filter((p) => p.groupId === g.id).map((p) => p.name),
    })),
    rows,
    speakerTotals: [...totals.values()],
  };
}

export function speakerTotalsMs(l: Live): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of Object.values(l.records)) {
    if (r.participantId) out[r.participantId] = (out[r.participantId] ?? 0) + r.speakerMs;
  }
  return out;
}

export function sessionToText(s: Session, labels: { total: string; overtime: string; status: Record<string, string> }): string {
  const lines: string[] = [];
  lines.push(s.title);
  lines.push(new Date(s.startedAt).toLocaleString() + " — " + new Date(s.endedAt).toLocaleString());
  lines.push(`${labels.total}: ${fmtDuration(s.totalMs / 1000)}`);
  lines.push("");
  s.groups.forEach((g) => lines.push(`${g.name}: ${g.participants.join(", ")}`));
  lines.push("");
  s.rows.forEach((r, i) =>
    lines.push(
      `${i + 1}. ${r.turnName} | ${r.groupName} | ${r.speaker} | ${fmtDuration(r.speakerMs / 1000)}${
        r.limitSec != null ? " / " + fmtDuration(r.limitSec) : ""
      }${r.overtimeMs > 0 ? ` | ${labels.overtime} +${fmtDuration(r.overtimeMs / 1000)}` : ""} | ${labels.status[r.status] ?? r.status}`,
    ),
  );
  return lines.join("\n");
}
