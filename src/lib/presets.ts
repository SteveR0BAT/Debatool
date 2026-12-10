import type {
  AudioSettings,
  Debate,
  DebateSettings,
  Group,
  Participant,
  Stage,
  StageType,
  TimerKind,
} from "./types";
import { SFX_EVENTS } from "./types";
import { uid } from "./util";

export type PresetKey = "custom" | "oxford" | "parliamentary" | "school" | "university" | "presidential";
export const PRESET_KEYS: PresetKey[] = ["university", "oxford", "parliamentary", "school", "presidential", "custom"];

export const GROUP_COLORS = ["#3b82f6", "#f97316", "#22c55e", "#a855f7", "#ec4899", "#eab308", "#14b8a6", "#ef4444"];

export function defaultSettings(): DebateSettings {
  return {
    mode: "manual",
    warnings: [60, 30, 10],
    warnVisual: true,
    warnSound: true,
    expireBehavior: "overtime",
    expireSound: true,
    autoAdvanceDelaySec: 3,
    timeStep: 30,
    timeFormat: "mmss",
    fontScale: "normal",
    showGeneralTimer: true,
    generalLimitMin: 0,
    activeTimers: { speaker: true, response: true, cross: true, general: true, prep: true },
    presentation: {
      showTitle: true,
      showGroups: true,
      showSpeaker: true,
      showStage: true,
      showNext: true,
      showProgress: true,
      showPhotos: true,
      showGeneral: false,
      showInstructions: false,
    },
  };
}

export function defaultAudio(): AudioSettings {
  const sfxMap = {} as AudioSettings["sfxMap"];
  const defaults: Record<string, string> = {
    debateStart: "builtin:gong",
    speakerStart: "builtin:beep",
    warning: "builtin:tick",
    expire: "builtin:bell",
    transition: "builtin:chime",
    pause: "builtin:doubleBeep",
    resume: "builtin:beep",
    end: "builtin:gong",
  };
  for (const e of SFX_EVENTS) sfxMap[e] = { enabled: true, sound: defaults[e] };
  return {
    master: 0.8,
    music: 0.5,
    sfx: 0.8,
    muted: false,
    loop: true,
    musicDuringSpeaking: false,
    musicBetweenStages: true,
    playlist: [],
    introTrackId: null,
    outroTrackId: null,
    stageTracks: {},
    sfxMap,
  };
}

type TIn = (key: never, vars?: Record<string, string | number>) => string;
type T = (key: string, vars?: Record<string, string | number>) => string;

interface Spec {
  type: StageType;
  g: number | null; // group index
  min: number;
  resp?: number; // response minutes
  timed?: boolean;
  kind?: TimerKind;
}

const SPECS: Record<PresetKey, Spec[]> = {
  custom: [
    { type: "opening", g: 0, min: 2 },
    { type: "opening", g: 1, min: 2 },
    { type: "free", g: null, min: 5 },
    { type: "closing", g: 0, min: 1 },
    { type: "closing", g: 1, min: 1 },
  ],
  oxford: [
    { type: "opening", g: 0, min: 7 },
    { type: "opening", g: 1, min: 7 },
    { type: "rebuttal", g: 0, min: 3 },
    { type: "rebuttal", g: 1, min: 3 },
    { type: "qa", g: null, min: 8, kind: "cross" },
    { type: "closing", g: 1, min: 2 },
    { type: "closing", g: 0, min: 2 },
  ],
  parliamentary: [
    { type: "main", g: 0, min: 7 },
    { type: "main", g: 1, min: 7 },
    { type: "main", g: 0, min: 7 },
    { type: "main", g: 1, min: 7 },
    { type: "closing", g: 1, min: 4 },
    { type: "closing", g: 0, min: 4 },
  ],
  school: [
    { type: "opening", g: 0, min: 2 },
    { type: "opening", g: 1, min: 2 },
    { type: "rebuttal", g: 0, min: 2 },
    { type: "rebuttal", g: 1, min: 2 },
    { type: "cross", g: null, min: 3, kind: "cross" },
    { type: "closing", g: 0, min: 1 },
    { type: "closing", g: 1, min: 1 },
  ],
  university: [
    { type: "opening", g: 0, min: 3 },
    { type: "response", g: 1, min: 3 },
    { type: "main", g: 1, min: 5 },
    { type: "response", g: 0, min: 2 },
    { type: "rebuttal", g: 0, min: 3 },
    { type: "rebuttal", g: 1, min: 3 },
    { type: "cross", g: null, min: 5, kind: "cross" },
    { type: "closing", g: 0, min: 2 },
    { type: "closing", g: 1, min: 2 },
  ],
  presidential: [
    { type: "opening", g: 0, min: 2 },
    { type: "opening", g: 1, min: 2 },
    { type: "main", g: 0, min: 2, resp: 1 },
    { type: "main", g: 1, min: 2, resp: 1 },
    { type: "main", g: 0, min: 2, resp: 1 },
    { type: "main", g: 1, min: 2, resp: 1 },
    { type: "closing", g: 0, min: 1 },
    { type: "closing", g: 1, min: 1 },
  ],
};

export function newGroup(index: number, name: string): Group {
  return { id: uid("g"), name, color: GROUP_COLORS[index % GROUP_COLORS.length], description: "" };
}

export function newParticipant(groupId: string, name: string): Participant {
  return { id: uid("p"), groupId, name, title: "", description: "" };
}

export function newStage(partial: Partial<Stage> & { name: string }): Stage {
  return {
    id: uid("st"),
    type: "custom",
    groupId: null,
    participantId: null,
    timed: true,
    durationSec: 180,
    timerMode: "down",
    timerKind: "speaker",
    autoStart: false,
    manualAdvance: false,
    response: false,
    responseRounds: 1,
    responseDurationSec: 60,
    responseParticipantId: null,
    instructions: "",
    ...partial,
  };
}

export function createDebate(preset: PresetKey, tIn: TIn, title: string, description = ""): Debate {
  const t = tIn as unknown as T;
  const now = Date.now();
  const groups: Group[] = [newGroup(0, t("groupA")), newGroup(1, t("groupB"))];
  groups[0].description = t("sideProposition");
  groups[1].description = t("sideOpposition");
  const participants: Participant[] = [];
  groups.forEach((g, gi) => {
    for (let i = 1; i <= 3; i++) participants.push(newParticipant(g.id, t("participantN", { n: i })));
    void gi;
  });
  const counters = groups.map(() => 0);
  const stages: Stage[] = SPECS[preset].map((s) => {
    let participantId: string | null = null;
    let groupId: string | null = null;
    let responseParticipantId: string | null = null;
    if (s.g != null) {
      groupId = groups[s.g].id;
      const mine = participants.filter((p) => p.groupId === groupId);
      participantId = mine[counters[s.g] % mine.length].id;
      counters[s.g]++;
    }
    const timerKind: TimerKind = s.kind ?? (s.type === "response" ? "response" : "speaker");
    if (s.resp && s.g != null) {
      const opp = participants.filter((p) => p.groupId === groups[(s.g! + 1) % 2].id);
      responseParticipantId = opp[0]?.id ?? null;
    }
    return newStage({
      name: t("st_" + s.type),
      type: s.type,
      groupId,
      participantId,
      durationSec: s.min * 60,
      timerKind,
      timed: s.timed ?? true,
      response: !!s.resp,
      responseDurationSec: (s.resp ?? 1) * 60,
      responseParticipantId,
    });
  });
  return {
    id: uid("d"),
    title,
    description,
    status: "draft",
    createdAt: now,
    updatedAt: now,
    groups,
    participants,
    stages,
    settings: defaultSettings(),
    audio: defaultAudio(),
  };
}
