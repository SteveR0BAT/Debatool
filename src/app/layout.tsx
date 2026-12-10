import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { I18nProvider } from "@/i18n";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: "Debatool — debate control center",
  description:
    "Configure, run and present structured debates: speaking order, timers, audio and a presentation display in one place.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

const themeScript = `try{var p=JSON.parse(localStorage.getItem('debatool:prefs')||'{}');document.documentElement.dataset.theme=p.theme==='light'?'light':'dark';if(p.lang)document.documentElement.lang=p.lang;}catch(e){}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-screen bg-canvas text-fg antialiased">
        <I18nProvider>
          <AppShell>{children}</AppShell>
        </I18nProvider>
      </body>
    </html>
  );
}
