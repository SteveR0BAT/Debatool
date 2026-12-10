"use client";

import { createContext, useContext, useEffect, useMemo, type ReactNode } from "react";
import { en } from "./en";
import { ru } from "./ru";
import { ka } from "./ka";
import type { Lang } from "@/lib/types";
import { usePrefs } from "@/lib/storage";

export type TKey = keyof typeof en;
export type TFunc = (key: TKey, vars?: Record<string, string | number>) => string;

const dicts: Record<Lang, Record<TKey, string>> = { en, ru, ka };

export const LANGS: { code: Lang; label: string }[] = [
  { code: "en", label: "English" },
  { code: "ru", label: "Русский" },
  { code: "ka", label: "ქართული" },
];

interface Ctx {
  lang: Lang;
  t: TFunc;
}

const I18nCtx = createContext<Ctx>({ lang: "en", t: (k) => en[k] });

export function I18nProvider({ children }: { children: ReactNode }) {
  const prefs = usePrefs();
  const lang = prefs.lang;
  const value = useMemo<Ctx>(() => {
    const d = dicts[lang] ?? en;
    const t: TFunc = (key, vars) => {
      let s = d[key] ?? en[key] ?? String(key);
      if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
      return s;
    };
    return { lang, t };
  }, [lang]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dataset.theme = prefs.theme;
  }, [lang, prefs.theme]);

  return <I18nCtx.Provider value={value}>{children}</I18nCtx.Provider>;
}

export function useT(): TFunc {
  return useContext(I18nCtx).t;
}

export function useLang(): Lang {
  return useContext(I18nCtx).lang;
}
