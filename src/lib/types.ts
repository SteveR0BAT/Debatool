export type Lang = "en" | "ru" | "ka";
export type Theme = "dark" | "light";

export type StageType =
  | "opening"
  | "main"
  | "response"
  | "rebuttal"
  | "cross"
  | "qa"
  | "closing"
  | "free"
  | "moderator"
  | "prep"
  | "custom";

export const STAGE_TYPES: StageType[] = [
  "opening",
  "main",
  "response",
  "rebuttal",
  "cross",
  "qa",
  "closing",
  "free",
  "moderator",
  "prep",
  "custom",
];

export type TimerKind = "speaker" | "response" | "cross" | "general" | "prep";
export const TIMER_KINDS: TimerKind[] = ["speaker", "response", "cross", "general", "prep"];

export interface Group {
  id: string;
  name: string;
  color: string;
  logo?: string;
  description: string;
}

export interface Participant {
  id: string;
  groupId: string;
  name: string;
  title: string;
  description: string;
  photo?: string;
}

export interface Stage {
  id: string;
  name: string;
  type: StageType;
  groupId: string | null;
  participantId: string | null;
  timed: boolean;
  durationSec: number;
  timerMode: "down" | "up";
  timerKind: TimerKind;
  autoStart: boolean;
  manualAdvance: boolean;
  response: boolean;
  responseRounds: number;
  responseDurationSec: number;
  responseParticipantId: string | null;
  instructions: string;
}

export type TimeFormat = "mmss" | "compact" | "seconds";
export type FontScale = "normal" | "large" | "xlarge";

export interface PresentationSettings {
  showTitle: boolean;
  showGroups: boolean;
  showSpeaker: boolean;
  showStage: boolean;
  showNext: boolean;
  showProgress: boolean;
  showPhotos: boolean;
  showGeneral: boolean;
  showInstructions: boolean;
}

export interface DebateSettings {
  mode: "manual" | "auto";
  warnings: number[];
  warnVisual: boolean;
  warnSound: boolean;
  expireBehavior: "stop" | "overtime";
  expireSound: boolean;
  autoAdvanceDelaySec: number;
  timeStep: number;
  timeFormat: TimeFormat;
  fontScale: FontScale;
  showGeneralTimer: boolean;
  generalLimitMin: number;
  activeTimers: Record<TimerKind, boolean>;
  presentation: PresentationSettings;
}

export type SfxEvent =
  | "debateStart"
  | "speakerStart"
  | "warning"
  | "expire"
  | "transition"
  | "pause"
  | "resume"
  | "end";
export const SFX_EVENTS: SfxEvent[] = [
  "debateStart",
  "speakerStart",
  "warning",
  "expire",
  "transition",
  "pause",
  "resume",
  "end",
];

export interface AudioSettings {
  master: number;
  music: number;
  sfx: number;
  muted: boolean;
  loop: boolean;
  musicDuringSpeaking: boolean;
  musicBetweenStages: boolean;
  playlist: string[];
  introTrackId: string | null;
  outroTrackId: string | null;
  stageTracks: Record<string, string>;
  sfxMap: Record<SfxEvent, { enabled: boolean; sound: string }>;
}

export type DebateStatus = "draft" | "ready" | "in_progress" | "completed";

export interface Debate {
  id: string;
  title: string;
  description: string;
  status: DebateStatus;
  createdAt: number;
  updatedAt: number;
  groups: Group[];
  participants: Participant[];
  stages: Stage[];
  settings: DebateSettings;
  audio: AudioSettings;
}

export interface Template {
  id: string;
  name: string;
  createdAt: number;
  data: Debate;
}

export interface Turn {
  id: string;
  stageId: string;
  kind: "main" | "response";
  name: string;
  type: StageType;
  timerKind: TimerKind;
  groupId: string | null;
  participantId: string | null;
  timed: boolean;
  durationSec: number;
  timerMode: "down" | "up";
  autoStart: boolean;
  manualAdvance: boolean;
  instructions: string;
}

export interface TimerState {
  run: "idle" | "running" | "paused";
  since: number | null;
  acc: number;
  adj: number;
}

export interface Rec {
  turnId: string;
  status: "pending" | "active" | "done" | "skipped";
  speakerMs: number;
  overtimeMs: number;
  participantId: string | null;
  groupId: string | null;
}

export interface Live {
  debateId: string;
  phase: "ready" | "running" | "ended";
  mode: "manual" | "auto";
  turns: Turn[];
  index: number;
  timer: TimerState;
  general: { since: number | null; acc: number };
  paused: boolean;
  wasRunning: boolean;
  records: Record<string, Rec>;
  returnIndex: number | null;
  startedAt: number | null;
  endedAt: number | null;
}

export interface SessionRow {
  turnName: string;
  groupName: string;
  groupColor: string;
  speaker: string;
  limitSec: number | null;
  speakerMs: number;
  overtimeMs: number;
  status: Rec["status"];
}

export interface Session {
  id: string;
  debateId: string;
  title: string;
  startedAt: number;
  endedAt: number;
  totalMs: number;
  groups: { name: string; color: string; participants: string[] }[];
  rows: SessionRow[];
  speakerTotals: { name: string; group: string; ms: number; overtimeMs: number }[];
}

export type ShortcutAction =
  | "toggle"
  | "next"
  | "prev"
  | "reset"
  | "addTime"
  | "subTime"
  | "skip"
  | "mute"
  | "pauseAll"
  | "music";

export const DEFAULT_SHORTCUTS: Record<ShortcutAction, string> = {
  toggle: " ",
  next: "n",
  prev: "p",
  reset: "r",
  addTime: "+",
  subTime: "-",
  skip: "s",
  mute: "m",
  pauseAll: "Escape",
  music: "k",
};

export interface Prefs {
  lang: Lang;
  theme: Theme;
  shortcuts: Record<ShortcutAction, string>;
}
