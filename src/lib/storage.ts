"use client";

import { useMemo, useSyncExternalStore } from "react";
import type {
  Debate,
  DebateStatus,
  Live,
  Prefs,
  Session,
  Template,
} from "./types";
import { DEFAULT_SHORTCUTS, STAGE_TYPES, TIMER_KINDS } from "./types";
import { defaultAudio, defaultSettings } from "./presets";
import { uid } from "./util";

const EVT = "debatool-local";
const K_DEBATES = "debatool:debates";
const K_TEMPLATES = "debatool:templates";
const K_SESSIONS = "debatool:sessions";
const K_PREFS = "debatool:prefs";
const K_LIVE = (id: string) => `debatool:live:${id}`;

/* ---------- raw access ---------- */

export function lsGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function lsSet(key: string, val: string | null): boolean {
  try {
    if (val === null) localStorage.removeItem(key);
    else localStorage.setItem(key, val);
  } catch {
    return false;
  }
  window.dispatchEvent(new Event(EVT));
  return true;
}

function subscribe(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(EVT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(EVT, cb);
  };
}

export function useLS(key: string): string | null {
  return useSyncExternalStore(
    subscribe,
    () => lsGet(key),
    () => null,
  );
}

export function useHydrated(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}

function parse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/* ---------- prefs ---------- */

function detectLang(): Prefs["lang"] {
  if (typeof navigator === "undefined") return "en";
  const l = navigator.language.toLowerCase();
  if (l.startsWith("ru")) return "ru";
  if (l.startsWith("ka")) return "ka";
  return "en";
}

export function getPrefs(): Prefs {
  const p = parse<Partial<Prefs>>(lsGet(K_PREFS), {});
  return {
    lang: p.lang ?? detectLang(),
    theme: p.theme ?? "dark",
    shortcuts: { ...DEFAULT_SHORTCUTS, ...(p.shortcuts ?? {}) },
  };
}

export function setPrefs(patch: Partial<Prefs>) {
  lsSet(K_PREFS, JSON.stringify({ ...getPrefs(), ...patch }));
}

export function usePrefs(): Prefs {
  const raw = useLS(K_PREFS);
  const hydrated = useHydrated();
  return useMemo(() => {
    if (!hydrated) return { lang: "en", theme: "dark", shortcuts: DEFAULT_SHORTCUTS } as Prefs;
    return getPrefs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [raw, hydrated]);
}

/* ---------- debates ---------- */

export function getDebates(): Debate[] {
  const list = parse<unknown[]>(lsGet(K_DEBATES), []);
  return Array.isArray(list) ? list.map((d) => normalizeDebate(d)).filter((d): d is Debate => !!d) : [];
}

function writeDebates(list: Debate[]): boolean {
  return lsSet(K_DEBATES, JSON.stringify(list));
}

export function useDebates(): Debate[] {
  const raw = useLS(K_DEBATES);
  return useMemo(() => getDebates(), [raw]);
}

export function useDebate(id: string): { debate: Debate | null; loaded: boolean } {
  const list = useDebates();
  const loaded = useHydrated();
  return { debate: list.find((d) => d.id === id) ?? null, loaded };
}

export function getDebate(id: string): Debate | null {
  return getDebates().find((d) => d.id === id) ?? null;
}

export function saveDebate(d: Debate, opts?: { keepAudio?: boolean }): boolean {
  const list = getDebates();
  const i = list.findIndex((x) => x.id === d.id);
  const next: Debate = { ...d, updatedAt: Date.now() };
  if (i >= 0) {
    const old = list[i];
    if (opts?.keepAudio) next.audio = old.audio;
    list[i] = next;
  } else list.unshift(next);
  return writeDebates(list);
}

export function patchDebate(id: string, fn: (d: Debate) => Debate): boolean {
  const list = getDebates();
  const i = list.findIndex((x) => x.id === id);
  if (i < 0) return false;
  list[i] = { ...fn(list[i]), updatedAt: Date.now() };
  return writeDebates(list);
}

export function setStatus(id: string, status: DebateStatus) {
  patchDebate(id, (d) => ({ ...d, status }));
}

export function deleteDebate(id: string) {
  writeDebates(getDebates().filter((d) => d.id !== id));
  lsSet(K_LIVE(id), null);
  lsSet(K_SESSIONS, JSON.stringify(getSessions().filter((s) => s.debateId !== id)));
}

export function cloneDebate(d: Debate, title: string): Debate {
  const gmap = new Map<string, string>();
  const pmap = new Map<string, string>();
  const smap = new Map<string, string>();
  d.groups.forEach((g) => gmap.set(g.id, uid("g")));
  d.participants.forEach((p) => pmap.set(p.id, uid("p")));
  d.stages.forEach((s) => smap.set(s.id, uid("st")));
  const now = Date.now();
  const audio = structuredClone(d.audio);
  const stageTracks: Record<string, string> = {};
  for (const [k, v] of Object.entries(audio.stageTracks)) if (smap.has(k)) stageTracks[smap.get(k)!] = v;
  audio.stageTracks = stageTracks;
  return {
    ...structuredClone(d),
    id: uid("d"),
    title,
    status: "draft",
    createdAt: now,
    updatedAt: now,
    audio,
    groups: d.groups.map((g) => ({ ...g, id: gmap.get(g.id)! })),
    participants: d.participants.map((p) => ({ ...p, id: pmap.get(p.id)!, groupId: gmap.get(p.groupId) ?? p.groupId })),
    stages: d.stages.map((s) => ({
      ...s,
      id: smap.get(s.id)!,
      groupId: s.groupId ? (gmap.get(s.groupId) ?? null) : null,
      participantId: s.participantId ? (pmap.get(s.participantId) ?? null) : null,
      responseParticipantId: s.responseParticipantId ? (pmap.get(s.responseParticipantId) ?? null) : null,
    })),
  };
}

/* ---------- validation / import ---------- */

const str = (v: unknown, d = ""): string => (typeof v === "string" ? v : d);
const num = (v: unknown, d: number, min = -Infinity, max = Infinity): number =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : d;
const bool = (v: unknown, d: boolean): boolean => (typeof v === "boolean" ? v : d);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** Returns a sanitized Debate or null if the input is not usable. */
export function normalizeDebate(raw: unknown): Debate | null {
  const r = obj(raw);
  if (!Array.isArray(r.groups) || !Array.isArray(r.stages)) return null;
  const ds = defaultSettings();
  const da = defaultAudio();
  const groups = (r.groups as unknown[]).map((g, i) => {
    const o = obj(g);
    return {
      id: str(o.id) || uid("g"),
      name: str(o.name, `Group ${i + 1}`),
      color: /^#[0-9a-fA-F]{6}$/.test(str(o.color)) ? str(o.color) : "#888888",
      logo: typeof o.logo === "string" ? o.logo : undefined,
      description: str(o.description),
    };
  });
  if (groups.length === 0) return null;
  const gids = new Set(groups.map((g) => g.id));
  const participants = (Array.isArray(r.participants) ? (r.participants as unknown[]) : [])
    .map((p) => {
      const o = obj(p);
      return {
        id: str(o.id) || uid("p"),
        groupId: str(o.groupId),
        name: str(o.name, "?"),
        title: str(o.title),
        description: str(o.description),
        photo: typeof o.photo === "string" ? o.photo : undefined,
      };
    })
    .filter((p) => gids.has(p.groupId));
  const pids = new Set(participants.map((p) => p.id));
  const stages = (r.stages as unknown[]).map((s) => {
    const o = obj(s);
    const type = STAGE_TYPES.includes(o.type as never) ? (o.type as (typeof STAGE_TYPES)[number]) : "custom";
    const kind = TIMER_KINDS.includes(o.timerKind as never) ? (o.timerKind as (typeof TIMER_KINDS)[number]) : "speaker";
    const gid = typeof o.groupId === "string" && gids.has(o.groupId) ? o.groupId : null;
    const pid = typeof o.participantId === "string" && pids.has(o.participantId) ? o.participantId : null;
    const rpid = typeof o.responseParticipantId === "string" && pids.has(o.responseParticipantId) ? o.responseParticipantId : null;
    return {
      id: str(o.id) || uid("st"),
      name: str(o.name, "Stage"),
      type,
      groupId: gid,
      participantId: pid,
      timed: bool(o.timed, true),
      durationSec: num(o.durationSec, 180, 1, 36000),
      timerMode: o.timerMode === "up" ? ("up" as const) : ("down" as const),
      timerKind: kind,
      autoStart: bool(o.autoStart, false),
      manualAdvance: bool(o.manualAdvance, false),
      response: bool(o.response, false),
      responseRounds: Math.round(num(o.responseRounds, 1, 1, 10)),
      responseDurationSec: num(o.responseDurationSec, 60, 1, 36000),
      responseParticipantId: rpid,
      instructions: str(o.instructions),
    };
  });
  const so = obj(r.settings);
  const po = obj(so.presentation);
  const pres = { ...ds.presentation };
  for (const k of Object.keys(pres) as (keyof typeof pres)[]) pres[k] = bool(po[k], pres[k]);
  const at = obj(so.activeTimers);
  const activeTimers = { ...ds.activeTimers };
  for (const k of TIMER_KINDS) activeTimers[k] = bool(at[k], true);
  const settings = {
    ...ds,
    mode: so.mode === "auto" ? ("auto" as const) : ("manual" as const),
    warnings: Array.isArray(so.warnings)
      ? (so.warnings as unknown[]).filter((x): x is number => typeof x === "number" && x > 0 && x < 36000)
      : ds.warnings,
    warnVisual: bool(so.warnVisual, ds.warnVisual),
    warnSound: bool(so.warnSound, ds.warnSound),
    expireBehavior: so.expireBehavior === "stop" ? ("stop" as const) : ("overtime" as const),
    expireSound: bool(so.expireSound, ds.expireSound),
    autoAdvanceDelaySec: num(so.autoAdvanceDelaySec, ds.autoAdvanceDelaySec, 0, 60),
    timeStep: num(so.timeStep, ds.timeStep, 1, 3600),
    timeFormat: (["mmss", "compact", "seconds"].includes(str(so.timeFormat)) ? so.timeFormat : ds.timeFormat) as typeof ds.timeFormat,
    fontScale: (["normal", "large", "xlarge"].includes(str(so.fontScale)) ? so.fontScale : ds.fontScale) as typeof ds.fontScale,
    showGeneralTimer: bool(so.showGeneralTimer, ds.showGeneralTimer),
    generalLimitMin: num(so.generalLimitMin, 0, 0, 1000),
    activeTimers,
    presentation: pres,
  };
  const ao = obj(r.audio);
  const sm = obj(ao.sfxMap);
  const sfxMap = { ...da.sfxMap };
  for (const k of Object.keys(sfxMap) as (keyof typeof sfxMap)[]) {
    const e = obj(sm[k]);
    sfxMap[k] = { enabled: bool(e.enabled, sfxMap[k].enabled), sound: str(e.sound, sfxMap[k].sound) };
  }
  const audio = {
    ...da,
    master: num(ao.master, da.master, 0, 1),
    music: num(ao.music, da.music, 0, 1),
    sfx: num(ao.sfx, da.sfx, 0, 1),
    muted: bool(ao.muted, false),
    loop: bool(ao.loop, true),
    musicDuringSpeaking: bool(ao.musicDuringSpeaking, false),
    musicBetweenStages: bool(ao.musicBetweenStages, true),
    playlist: Array.isArray(ao.playlist) ? (ao.playlist as unknown[]).filter((x): x is string => typeof x === "string") : [],
    introTrackId: typeof ao.introTrackId === "string" ? ao.introTrackId : null,
    outroTrackId: typeof ao.outroTrackId === "string" ? ao.outroTrackId : null,
    stageTracks: Object.fromEntries(Object.entries(obj(ao.stageTracks)).filter(([, v]) => typeof v === "string")) as Record<string, string>,
    sfxMap,
  };
  const status: DebateStatus = (["draft", "ready", "in_progress", "completed"] as const).includes(r.status as DebateStatus)
    ? (r.status as DebateStatus)
    : "draft";
  return {
    id: str(r.id) || uid("d"),
    title: str(r.title, "Untitled"),
    description: str(r.description),
    status,
    createdAt: num(r.createdAt, Date.now()),
    updatedAt: num(r.updatedAt, Date.now()),
    groups,
    participants,
    stages,
    settings,
    audio,
  };
}

export const EXPORT_APP = "debatool";

export function exportDebateJson(d: Debate): string {
  return JSON.stringify({ app: EXPORT_APP, version: 1, debate: d }, null, 2);
}

/** Parses an exported file. Throws on invalid input. */
export function importDebateJson(text: string): Debate {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("json");
  }
  const o = obj(data);
  const inner = o.app === EXPORT_APP ? o.debate : data;
  const d = normalizeDebate(inner);
  if (!d) throw new Error("shape");
  return cloneDebate(d, d.title);
}

/* ---------- templates ---------- */

export function getTemplates(): Template[] {
  const list = parse<Template[]>(lsGet(K_TEMPLATES), []);
  return Array.isArray(list) ? list : [];
}
export function useTemplates(): Template[] {
  const raw = useLS(K_TEMPLATES);
  return useMemo(() => getTemplates(), [raw]);
}
export function saveTemplate(d: Debate, name: string): boolean {
  const t: Template = { id: uid("t"), name, createdAt: Date.now(), data: structuredClone(d) };
  return lsSet(K_TEMPLATES, JSON.stringify([t, ...getTemplates()]));
}
export function deleteTemplate(id: string) {
  lsSet(K_TEMPLATES, JSON.stringify(getTemplates().filter((t) => t.id !== id)));
}

/* ---------- sessions ---------- */

export function getSessions(): Session[] {
  const list = parse<Session[]>(lsGet(K_SESSIONS), []);
  return Array.isArray(list) ? list : [];
}
export function useSessions(): Session[] {
  const raw = useLS(K_SESSIONS);
  return useMemo(() => getSessions(), [raw]);
}
export function addSession(s: Session) {
  lsSet(K_SESSIONS, JSON.stringify([s, ...getSessions()]));
}
export function deleteSession(id: string) {
  lsSet(K_SESSIONS, JSON.stringify(getSessions().filter((s) => s.id !== id)));
}

/* ---------- live state ---------- */

export function getLive(id: string): Live | null {
  const l = parse<Live | null>(lsGet(K_LIVE(id)), null);
  return l && Array.isArray(l.turns) ? l : null;
}
export function setLive(id: string, l: Live | null) {
  lsSet(K_LIVE(id), l ? JSON.stringify(l) : null);
}
export function useLive(id: string): Live | null {
  const raw = useLS(K_LIVE(id));
  return useMemo(() => {
    const l = parse<Live | null>(raw, null);
    return l && Array.isArray(l.turns) ? l : null;
  }, [raw]);
}
