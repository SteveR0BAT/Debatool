"use client";

import { useRef, useState } from "react";
import { ArrowDown, ArrowUp, ListPlus, Pause, Play, Trash2, Upload, Volume2, VolumeX } from "lucide-react";
import { Btn, Card, Field, IconBtn, Select, Toggle } from "./ui";
import { GuardLink } from "./AppShell";
import { useAudioConfig } from "./live/LiveAudioPanel";
import { useT, type TKey } from "@/i18n";
import { addTrack, audioEngine, BUILTIN_SOUNDS, removeTrack, useAudioEngine } from "@/lib/audio";
import { patchDebate, useDebate } from "@/lib/storage";
import { SFX_EVENTS, type AudioSettings, type Debate } from "@/lib/types";
import { move } from "@/lib/util";

export function AudioStudio({ id }: { id: string }) {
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
  return <Studio debate={debate} />;
}

function Studio({ debate }: { debate: Debate }) {
  const t = useT();
  const eng = useAudioEngine();
  const a = debate.audio;
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useAudioConfig(debate);

  const set = (p: Partial<AudioSettings>) => patchDebate(debate.id, (d) => ({ ...d, audio: { ...d.audio, ...p } }));
  const trackName = (tid: string) => eng.library.find((x) => x.id === tid)?.name ?? t("missingTrack");

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    setErr("");
    try {
      for (const f of Array.from(files)) {
        if (!f.type.startsWith("audio/") && !/\.(mp3|wav|ogg|m4a|aac|flac|webm)$/i.test(f.name)) {
          setErr(t("notAudio", { name: f.name }));
          continue;
        }
        await addTrack(f);
      }
      await audioEngine.refreshLibrary();
    } catch {
      setErr(t("uploadFail"));
    }
    setBusy(false);
  }

  async function del(tid: string) {
    await removeTrack(tid);
    if (audioEngine.currentId === tid) audioEngine.stop();
    await audioEngine.refreshLibrary();
    set({
      playlist: a.playlist.filter((x) => x !== tid),
      introTrackId: a.introTrackId === tid ? null : a.introTrackId,
      outroTrackId: a.outroTrackId === tid ? null : a.outroTrackId,
      stageTracks: Object.fromEntries(Object.entries(a.stageTracks).filter(([, v]) => v !== tid)),
    });
  }

  const preview = async (tid: string) => {
    await audioEngine.unlock();
    if (audioEngine.playing && audioEngine.currentId === tid) audioEngine.pause();
    else await audioEngine.playQueue([tid], 0, 0, true);
  };

  const trackOptions = (
    <>
      <option value="">{t("none")}</option>
      {eng.library.map((x) => (
        <option key={x.id} value={x.id}>
          {x.name}
        </option>
      ))}
    </>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">{t("audioStudio")}</h1>
          <p className="text-sm text-muted">{debate.title} — {t("audioAutosave")}</p>
        </div>
        <div className="flex items-center gap-2">
          <Btn onClick={() => set({ muted: !a.muted })} variant={a.muted ? "danger" : "secondary"}>
            {a.muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            {a.muted ? t("unmute") : t("mute")}
          </Btn>
          {eng.playing && (
            <Btn onClick={() => audioEngine.stop()}>
              <Pause size={16} />
              {t("stopMusic")}
            </Btn>
          )}
        </div>
      </div>

      {!eng.unlocked && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-warn/50 bg-warn/10 p-3 text-sm">
          <span>{t("audioUnlockHint")}</span>
          <Btn variant="warn" size="sm" onClick={() => void audioEngine.unlock()}>
            {t("enableAudio")}
          </Btn>
        </div>
      )}
      {(eng.error === "blocked" || eng.error === "load") && <div className="rounded-md border border-danger/50 bg-danger/10 p-3 text-sm text-danger">{eng.error === "blocked" ? t("audioBlocked") : t("audioLoadError")}</div>}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="space-y-3 p-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">{t("library")}</h2>
            <input ref={fileRef} type="file" accept="audio/*" multiple hidden onChange={(e) => { void upload(e.target.files); e.target.value = ""; }} />
            <Btn size="sm" variant="primary" onClick={() => fileRef.current?.click()} disabled={busy}>
              <Upload size={14} />
              {t("uploadAudio")}
            </Btn>
          </div>
          <p className="text-xs text-muted">{t("libraryHint")}</p>
          {err && <p className="text-sm text-danger">{err}</p>}
          {eng.library.length === 0 && <p className="rounded-md border border-dashed border-line p-4 text-center text-sm text-muted">{t("noTracks")}</p>}
          <ul className="space-y-1">
            {eng.library.map((x) => (
              <li key={x.id} className="flex items-center gap-1 rounded-md border border-line bg-canvas/50 px-2 py-1.5">
                <IconBtn label={eng.playing && eng.currentId === x.id ? t("pauseMusic") : t("playMusic")} onClick={() => void preview(x.id)}>
                  {eng.playing && eng.currentId === x.id ? <Pause size={15} /> : <Play size={15} />}
                </IconBtn>
                <span className="min-w-0 flex-1 truncate text-sm">{x.name}</span>
                <span className="text-xs text-muted">{(x.size / 1024 / 1024).toFixed(1)} MB</span>
                <IconBtn label={t("addToPlaylist")} onClick={() => set({ playlist: [...a.playlist, x.id] })}>
                  <ListPlus size={16} />
                </IconBtn>
                <IconBtn label={t("delete")} onClick={() => void del(x.id)}>
                  <Trash2 size={15} />
                </IconBtn>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="space-y-3 p-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">{t("playlist")}</h2>
            <Btn size="sm" onClick={async () => { await audioEngine.unlock(); await audioEngine.playQueue(a.playlist); }} disabled={!a.playlist.length}>
              <Play size={14} />
              {t("playPlaylist")}
            </Btn>
          </div>
          {a.playlist.length === 0 && <p className="rounded-md border border-dashed border-line p-4 text-center text-sm text-muted">{t("playlistEmpty")}</p>}
          <ol className="space-y-1">
            {a.playlist.map((tid, i) => (
              <li key={tid + i} className="flex items-center gap-1 rounded-md border border-line bg-canvas/50 px-2 py-1.5">
                <span className="w-5 text-center text-xs text-muted">{i + 1}</span>
                <span className={`min-w-0 flex-1 truncate text-sm ${eng.currentId === tid && eng.playing ? "font-semibold text-accent" : ""}`}>{trackName(tid)}</span>
                <IconBtn label={t("moveUp")} disabled={i === 0} onClick={() => set({ playlist: move(a.playlist, i, i - 1) })}>
                  <ArrowUp size={15} />
                </IconBtn>
                <IconBtn label={t("moveDown")} disabled={i === a.playlist.length - 1} onClick={() => set({ playlist: move(a.playlist, i, i + 1) })}>
                  <ArrowDown size={15} />
                </IconBtn>
                <IconBtn label={t("remove")} onClick={() => set({ playlist: a.playlist.filter((_, k) => k !== i) })}>
                  <Trash2 size={15} />
                </IconBtn>
              </li>
            ))}
          </ol>
          <div className="grid gap-x-6 border-t border-line pt-2 md:grid-cols-2">
            <Toggle checked={a.loop} onChange={(v) => set({ loop: v })} label={t("loopMusic")} />
            <Toggle checked={a.musicBetweenStages} onChange={(v) => set({ musicBetweenStages: v })} label={t("musicBetween")} hint={t("musicBetweenHint")} />
            <Toggle checked={a.musicDuringSpeaking} onChange={(v) => set({ musicDuringSpeaking: v })} label={t("musicDuring")} hint={t("musicDuringHint")} />
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <Field label={t("introTrack")}>
              <Select value={a.introTrackId ?? ""} onChange={(e) => set({ introTrackId: e.target.value || null })}>{trackOptions}</Select>
            </Field>
            <Field label={t("outroTrack")}>
              <Select value={a.outroTrackId ?? ""} onChange={(e) => set({ outroTrackId: e.target.value || null })}>{trackOptions}</Select>
            </Field>
          </div>
        </Card>

        <Card className="space-y-3 p-4">
          <h2 className="font-semibold">{t("sfxTitle")}</h2>
          <p className="text-xs text-muted">{t("sfxHint")}</p>
          <ul className="space-y-2">
            {SFX_EVENTS.map((ev) => {
              const c = a.sfxMap[ev];
              return (
                <li key={ev} className="flex flex-wrap items-center gap-2 rounded-md border border-line bg-canvas/50 p-2">
                  <label className="flex min-w-40 flex-1 items-center gap-2 text-sm">
                    <input type="checkbox" checked={c.enabled} onChange={(e) => set({ sfxMap: { ...a.sfxMap, [ev]: { ...c, enabled: e.target.checked } } })} className="h-4 w-4 accent-[var(--accent)]" />
                    {t(("sfx_" + ev) as TKey)}
                  </label>
                  <Select
                    value={c.sound}
                    disabled={!c.enabled}
                    onChange={(e) => set({ sfxMap: { ...a.sfxMap, [ev]: { ...c, sound: e.target.value } } })}
                    className="!h-9 !w-48"
                    aria-label={t(("sfx_" + ev) as TKey)}
                  >
                    <optgroup label={t("builtinSounds")}>
                      {BUILTIN_SOUNDS.map((b) => (
                        <option key={b} value={"builtin:" + b}>
                          {t(("snd_" + b) as TKey)}
                        </option>
                      ))}
                    </optgroup>
                    {eng.library.length > 0 && (
                      <optgroup label={t("library")}>
                        {eng.library.map((x) => (
                          <option key={x.id} value={"track:" + x.id}>
                            {x.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </Select>
                  <IconBtn label={t("preview")} onClick={() => audioEngine.preview(c.sound)} disabled={!c.enabled}>
                    <Play size={15} />
                  </IconBtn>
                </li>
              );
            })}
          </ul>
        </Card>

        <div className="space-y-4">
          <Card className="space-y-3 p-4">
            <h2 className="font-semibold">{t("volumes")}</h2>
            {(
              [
                ["master", t("volMaster")],
                ["music", t("volMusic")],
                ["sfx", t("volSfx")],
              ] as const
            ).map(([k, label]) => (
              <label key={k} className="flex items-center gap-3 text-sm">
                <span className="w-28 shrink-0 text-muted">{label}</span>
                <input type="range" min={0} max={1} step={0.01} value={a[k]} onChange={(e) => set({ [k]: Number(e.target.value) })} className="w-full" />
                <span className="w-9 text-right tabular-nums">{Math.round(a[k] * 100)}</span>
              </label>
            ))}
          </Card>

          <Card className="space-y-3 p-4">
            <h2 className="font-semibold">{t("stageTracks")}</h2>
            <p className="text-xs text-muted">{t("stageTracksHint")}</p>
            {debate.stages.length === 0 && <p className="text-sm text-muted">{t("noStages")}</p>}
            <ul className="space-y-2">
              {debate.stages.map((s, i) => (
                <li key={s.id} className="flex items-center gap-2">
                  <span className="w-6 text-center text-xs text-muted">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate text-sm">{s.name}</span>
                  <Select
                    value={a.stageTracks[s.id] ?? ""}
                    onChange={(e) => {
                      const next = { ...a.stageTracks };
                      if (e.target.value) next[s.id] = e.target.value;
                      else delete next[s.id];
                      set({ stageTracks: next });
                    }}
                    className="!h-9 !w-48"
                    aria-label={s.name}
                  >
                    {trackOptions}
                  </Select>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
