"use client";

import { useEffect } from "react";
import { Music, Pause, Play, SkipBack, SkipForward, Volume2, VolumeX } from "lucide-react";
import { Card, IconBtn } from "@/components/ui";
import { useT } from "@/i18n";
import { audioEngine, useAudioEngine } from "@/lib/audio";
import { patchDebate } from "@/lib/storage";
import type { AudioSettings, Debate } from "@/lib/types";

export function useAudioConfig(debate: Debate) {
  const a = debate.audio;
  useEffect(() => {
    audioEngine.configure({ master: a.master, music: a.music, sfx: a.sfx, muted: a.muted, loop: a.loop });
  }, [a.master, a.music, a.sfx, a.muted, a.loop]);
  useEffect(() => {
    void audioEngine.refreshLibrary();
  }, []);
}

export function LiveAudioPanel({ debate }: { debate: Debate }) {
  const t = useT();
  const eng = useAudioEngine();
  const a = debate.audio;
  const set = (p: Partial<AudioSettings>) => patchDebate(debate.id, (d) => ({ ...d, audio: { ...d.audio, ...p } }));
  const current = eng.currentId ? eng.trackName(eng.currentId) : "";

  const toggle = async () => {
    await audioEngine.unlock();
    if (eng.playing) audioEngine.pause();
    else if (eng.currentId) await audioEngine.resume();
    else await audioEngine.playQueue(a.playlist);
  };

  const slider = (label: string, value: number, key: "master" | "music" | "sfx") => (
    <label className="flex items-center gap-2 text-xs text-muted">
      <span className="w-14 shrink-0">{label}</span>
      <input type="range" min={0} max={1} step={0.01} value={value} onChange={(e) => set({ [key]: Number(e.target.value) })} className="h-1.5 w-full" aria-label={label} />
      <span className="w-8 text-right tabular-nums">{Math.round(value * 100)}</span>
    </label>
  );

  return (
    <Card className="space-y-3 p-3">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <Music size={15} />
          {t("audio")}
        </h3>
        <IconBtn label={a.muted ? t("unmute") : t("mute")} onClick={() => set({ muted: !a.muted })} className={a.muted ? "!text-danger" : ""}>
          {a.muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
        </IconBtn>
      </div>
      <div className="flex items-center gap-1">
        <IconBtn label={t("prevTrack")} onClick={() => void audioEngine.prev()} disabled={!eng.queue.length}>
          <SkipBack size={16} />
        </IconBtn>
        <button
          type="button"
          onClick={toggle}
          aria-label={eng.playing ? t("pauseMusic") : t("playMusic")}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-accent text-accentfg"
        >
          {eng.playing ? <Pause size={16} /> : <Play size={16} />}
        </button>
        <IconBtn label={t("nextTrack")} onClick={() => void audioEngine.next()} disabled={!eng.queue.length}>
          <SkipForward size={16} />
        </IconBtn>
        <div className="ml-2 min-w-0 flex-1 text-xs">
          <p className="truncate font-medium">{current || t("noTrack")}</p>
          <p className="truncate text-muted">
            {eng.error === "blocked" ? t("audioBlocked") : eng.error === "load" ? t("audioLoadError") : eng.playing ? t("playing") : eng.autoPaused ? t("musicAutoPaused") : t("stopped")}
          </p>
        </div>
      </div>
      <div className="space-y-1.5">
        {slider(t("volMaster"), a.master, "master")}
        {slider(t("volMusic"), a.music, "music")}
        {slider(t("volSfx"), a.sfx, "sfx")}
      </div>
    </Card>
  );
}
