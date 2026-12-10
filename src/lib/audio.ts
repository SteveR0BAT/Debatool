"use client";

import { useSyncExternalStore } from "react";
import { uid } from "./util";

/* ---------- IndexedDB track library ---------- */

export interface TrackMeta {
  id: string;
  name: string;
  mime: string;
  size: number;
  createdAt: number;
}

const DB_NAME = "debatool-audio";
const STORE = "tracks";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(STORE, { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const r = fn(t.objectStore(STORE));
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      }),
  );
}

export async function listTracks(): Promise<TrackMeta[]> {
  try {
    const all = await tx<{ id: string; name: string; mime: string; size: number; createdAt: number }[]>("readonly", (s) => s.getAll());
    return all
      .map((x) => ({ id: x.id, name: x.name, mime: x.mime, size: x.size, createdAt: x.createdAt }))
      .sort((a, b) => a.createdAt - b.createdAt);
  } catch {
    return [];
  }
}

export async function addTrack(file: File): Promise<TrackMeta> {
  const meta: TrackMeta = {
    id: uid("a"),
    name: file.name.replace(/\.[^.]+$/, ""),
    mime: file.type,
    size: file.size,
    createdAt: Date.now(),
  };
  await tx("readwrite", (s) => s.put({ ...meta, blob: file }));
  return meta;
}

export async function removeTrack(id: string): Promise<void> {
  await tx("readwrite", (s) => s.delete(id));
}

async function getBlob(id: string): Promise<Blob | null> {
  try {
    const r = await tx<{ blob: Blob } | undefined>("readonly", (s) => s.get(id));
    return r?.blob ?? null;
  } catch {
    return null;
  }
}

/* ---------- built-in synthesized sounds ---------- */

export const BUILTIN_SOUNDS = ["bell", "beep", "doubleBeep", "gong", "chime", "buzzer", "tick"] as const;

/* ---------- engine ---------- */

class AudioEngine {
  ctx: AudioContext | null = null;
  unlocked = false;
  master = 0.8;
  music = 0.5;
  sfxVol = 0.8;
  muted = false;
  loop = true;
  el: HTMLAudioElement | null = null;
  queue: string[] = [];
  qi = -1;
  playing = false;
  library: TrackMeta[] = [];
  error: string | null = null;
  autoPaused = false;
  wrapIndex = 0;
  once = false;
  private urls = new Map<string, string>();
  private listeners = new Set<() => void>();
  private version = 0;

  subscribe = (cb: () => void) => {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  };
  getVersion = () => this.version;
  private emit() {
    this.version++;
    this.listeners.forEach((l) => l());
  }

  private ensureEl(): HTMLAudioElement | null {
    if (typeof window === "undefined") return null;
    if (!this.el) {
      const el = new Audio();
      el.preload = "auto";
      el.addEventListener("ended", () => {
        void this.advance(true);
      });
      el.addEventListener("pause", () => {
        if (this.playing && !el.ended) {
          this.playing = false;
          this.emit();
        }
      });
      el.addEventListener("play", () => {
        this.playing = true;
        this.emit();
      });
      el.addEventListener("error", () => {
        this.error = "load";
        this.playing = false;
        this.emit();
      });
      this.el = el;
      this.applyVolume();
    }
    return this.el;
  }

  async unlock() {
    if (typeof window === "undefined") return;
    try {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!this.ctx) this.ctx = new AC();
      if (this.ctx.state === "suspended") await this.ctx.resume();
      const buf = this.ctx.createBuffer(1, 1, 22050);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.ctx.destination);
      src.start(0);
      this.ensureEl();
      this.unlocked = this.ctx.state === "running";
    } catch {
      this.unlocked = false;
    }
    this.emit();
  }

  configure(o: { master: number; music: number; sfx: number; muted: boolean; loop: boolean }) {
    this.master = o.master;
    this.music = o.music;
    this.sfxVol = o.sfx;
    this.muted = o.muted;
    this.loop = o.loop;
    this.applyVolume();
    this.emit();
  }

  private applyVolume() {
    if (this.el) {
      this.el.volume = this.muted ? 0 : Math.min(1, Math.max(0, this.master * this.music));
      this.el.loop = this.loop && !this.once && this.queue.length === 1;
    }
  }

  async refreshLibrary() {
    this.library = await listTracks();
    this.emit();
  }

  trackName(id: string | null | undefined): string {
    return this.library.find((t) => t.id === id)?.name ?? "";
  }

  get currentId(): string | null {
    return this.qi >= 0 ? (this.queue[this.qi] ?? null) : null;
  }

  private async urlFor(id: string): Promise<string | null> {
    const cached = this.urls.get(id);
    if (cached) return cached;
    const blob = await getBlob(id);
    if (!blob) return null;
    const url = URL.createObjectURL(blob);
    this.urls.set(id, url);
    return url;
  }

  async playQueue(ids: string[], start = 0, wrapIndex = 0, once = false) {
    if (!this.library.length) await this.refreshLibrary();
    this.wrapIndex = wrapIndex;
    this.once = once;
    this.queue = ids.filter((id) => this.library.some((t) => t.id === id));
    this.qi = this.queue.length ? Math.min(start, this.queue.length - 1) : -1;
    this.autoPaused = false;
    await this.playCurrent();
  }

  private async playCurrent() {
    const el = this.ensureEl();
    const id = this.currentId;
    if (!el || !id) {
      this.playing = false;
      this.emit();
      return;
    }
    const url = await this.urlFor(id);
    if (!url) {
      this.error = "load";
      this.playing = false;
      this.emit();
      return;
    }
    this.error = null;
    el.src = url;
    this.applyVolume();
    try {
      await el.play();
    } catch {
      this.error = "blocked";
      this.playing = false;
    }
    this.emit();
  }

  private async advance(fromEnd: boolean) {
    if (!this.queue.length) return;
    let n = this.qi + 1;
    if (n >= this.queue.length) {
      if (fromEnd && (!this.loop || this.once)) {
        this.playing = false;
        this.emit();
        return;
      }
      n = this.wrapIndex < this.queue.length ? this.wrapIndex : 0;
    }
    this.qi = n;
    await this.playCurrent();
  }

  async next() {
    this.autoPaused = false;
    await this.advance(false);
  }

  async prev() {
    if (!this.queue.length) return;
    this.autoPaused = false;
    this.qi = (this.qi - 1 + this.queue.length) % this.queue.length;
    await this.playCurrent();
  }

  async resume() {
    const el = this.ensureEl();
    if (!el) return;
    this.autoPaused = false;
    if (!el.src || this.currentId == null) return;
    try {
      await el.play();
      this.error = null;
    } catch {
      this.error = "blocked";
    }
    this.emit();
  }

  pause(auto = false) {
    if (this.el && !this.el.paused) {
      this.autoPaused = auto;
      this.el.pause();
    }
    this.playing = false;
    this.emit();
  }

  stop() {
    if (this.el) {
      this.el.pause();
      this.el.removeAttribute("src");
      this.el.load();
    }
    this.queue = [];
    this.qi = -1;
    this.playing = false;
    this.autoPaused = false;
    this.emit();
  }

  /* --- sound effects --- */

  async sfx(spec: string | undefined | null) {
    if (!spec || this.muted) return;
    const vol = this.master * this.sfxVol;
    if (vol <= 0) return;
    try {
      if (spec.startsWith("builtin:")) {
        this.synth(spec.slice(8), vol);
      } else if (spec.startsWith("track:")) {
        const url = await this.urlFor(spec.slice(6));
        if (!url) return;
        const a = new Audio(url);
        a.volume = Math.min(1, vol);
        await a.play();
      }
    } catch {
      this.error = "blocked";
      this.emit();
    }
  }

  preview(spec: string) {
    void this.unlock().then(() => this.sfx(spec));
  }

  private synth(name: string, vol: number) {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
    }
    const ctx = this.ctx;
    if (ctx.state === "suspended") void ctx.resume();
    const t0 = ctx.currentTime + 0.01;
    const tone = (freq: number, start: number, dur: number, type: OscillatorType, gain: number, decay = true) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t0 + start);
      const peak = Math.max(0.0001, gain * vol);
      g.gain.setValueAtTime(0.0001, t0 + start);
      g.gain.exponentialRampToValueAtTime(peak, t0 + start + 0.01);
      if (decay) g.gain.exponentialRampToValueAtTime(0.0001, t0 + start + dur);
      else {
        g.gain.setValueAtTime(peak, t0 + start + dur - 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + start + dur);
      }
      o.connect(g).connect(ctx.destination);
      o.start(t0 + start);
      o.stop(t0 + start + dur + 0.05);
    };
    switch (name) {
      case "bell":
        tone(880, 0, 1.4, "sine", 0.5);
        tone(1760, 0, 0.9, "sine", 0.2);
        tone(2640, 0, 0.5, "sine", 0.1);
        break;
      case "beep":
        tone(1000, 0, 0.18, "square", 0.18, false);
        break;
      case "doubleBeep":
        tone(900, 0, 0.12, "square", 0.16, false);
        tone(900, 0.2, 0.12, "square", 0.16, false);
        break;
      case "gong":
        tone(110, 0, 2.6, "sine", 0.6);
        tone(165, 0, 2.2, "sine", 0.3);
        tone(277, 0, 1.6, "triangle", 0.15);
        break;
      case "chime":
        tone(660, 0, 0.5, "sine", 0.3);
        tone(880, 0.15, 0.5, "sine", 0.3);
        tone(1320, 0.3, 0.8, "sine", 0.3);
        break;
      case "buzzer":
        tone(140, 0, 0.7, "sawtooth", 0.3, false);
        break;
      case "tick":
      default:
        tone(1500, 0, 0.06, "square", 0.12, false);
        tone(1500, 0.12, 0.06, "square", 0.12, false);
        break;
    }
  }
}

export const audioEngine = new AudioEngine();

/** Subscribes a component to audio engine state changes. */
export function useAudioEngine(): AudioEngine {
  useSyncExternalStore(audioEngine.subscribe, audioEngine.getVersion, () => 0);
  return audioEngine;
}
