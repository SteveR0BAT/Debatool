"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Gauge, Hammer, Radio, Music2, History, MonitorPlay, Sun, Moon, Keyboard, LayoutDashboard } from "lucide-react";
import { LANGS, useLang, useT } from "@/i18n";
import { setPrefs, useDebate, usePrefs } from "@/lib/storage";
import { isDirty } from "@/lib/dirty";
import { ShortcutsModal } from "./ShortcutsModal";
import type { Lang } from "@/lib/types";

export function GuardLink({ href, children, className, title }: { href: string; children: ReactNode; className?: string; title?: string }) {
  const t = useT();
  return (
    <Link
      href={href}
      title={title}
      className={className}
      onClick={(e) => {
        if (isDirty() && !window.confirm(t("unsavedConfirm"))) e.preventDefault();
      }}
    >
      {children}
    </Link>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const t = useT();
  const lang = useLang();
  const prefs = usePrefs();
  const [sc, setSc] = useState(false);
  const m = pathname.match(/^\/debate\/([^/]+)/);
  const id = m?.[1] ?? "";
  const { debate } = useDebate(id);

  useEffect(() => {
    const h = () => setSc(true);
    window.addEventListener("debatool:shortcuts", h);
    return () => window.removeEventListener("debatool:shortcuts", h);
  }, []);

  if (pathname.startsWith("/present")) return <>{children}</>;

  const tabs = id
    ? [
        { href: `/debate/${id}/builder`, label: t("navBuilder"), icon: Hammer },
        { href: `/debate/${id}/live`, label: t("navLive"), icon: Radio },
        { href: `/debate/${id}/audio`, label: t("navAudio"), icon: Music2 },
        { href: `/debate/${id}/history`, label: t("navHistory"), icon: History },
      ]
    : [];

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b border-line bg-panel/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2">
          <GuardLink href="/" className="flex items-center gap-2 font-bold tracking-tight">
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-accent text-accentfg">
              <Gauge size={18} />
            </span>
            <span className="text-lg">Debatool</span>
          </GuardLink>
          <nav className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
            <GuardLink
              href="/"
              className={`flex h-9 items-center gap-2 rounded-md px-3 text-sm ${pathname === "/" ? "bg-panel2 text-fg" : "text-muted hover:text-fg"}`}
            >
              <LayoutDashboard size={16} />
              <span className="hidden sm:inline">{t("navDashboard")}</span>
            </GuardLink>
            {id && debate && <span className="mx-1 hidden max-w-48 truncate text-sm text-muted md:inline">/ {debate.title}</span>}
            {tabs.map((tab) => {
              const active = pathname.startsWith(tab.href);
              return (
                <GuardLink
                  key={tab.href}
                  href={tab.href}
                  className={`flex h-9 items-center gap-2 rounded-md px-3 text-sm ${active ? "bg-accent/15 text-accent" : "text-muted hover:text-fg"}`}
                >
                  <tab.icon size={16} />
                  <span className="hidden sm:inline">{tab.label}</span>
                </GuardLink>
              );
            })}
            {id && (
              <button
                type="button"
                onClick={() => window.open(`/present/${id}`, `debatool-present-${id}`)}
                className="flex h-9 items-center gap-2 rounded-md px-3 text-sm text-muted hover:text-fg"
              >
                <MonitorPlay size={16} />
                <span className="hidden sm:inline">{t("navPresent")}</span>
              </button>
            )}
          </nav>
          <div className="flex items-center gap-1.5">
            <select
              aria-label={t("language")}
              value={lang}
              onChange={(e) => setPrefs({ lang: e.target.value as Lang })}
              className="h-9 rounded-md border border-line bg-canvas px-2 text-sm"
            >
              {LANGS.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              title={t("theme")}
              aria-label={t("theme")}
              onClick={() => setPrefs({ theme: prefs.theme === "dark" ? "light" : "dark" })}
              className="flex h-9 w-9 items-center justify-center rounded-md border border-line text-muted hover:text-fg"
            >
              {prefs.theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            <button
              type="button"
              title={t("shortcuts")}
              aria-label={t("shortcuts")}
              onClick={() => setSc(true)}
              className="flex h-9 w-9 items-center justify-center rounded-md border border-line text-muted hover:text-fg"
            >
              <Keyboard size={16} />
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[1600px] flex-1 px-3 py-4">{children}</main>
      <ShortcutsModal open={sc} onClose={() => setSc(false)} />
    </div>
  );
}
