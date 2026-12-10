"use client";

import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { X, ImagePlus, Trash2, ChevronDown } from "lucide-react";
import { clamp, imageToDataUrl, initials } from "@/lib/util";
import { useT } from "@/i18n";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "success" | "warn";
type Size = "sm" | "md" | "lg" | "xl";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-accent text-accentfg hover:brightness-110",
  secondary: "bg-panel2 text-fg border border-line hover:border-muted",
  ghost: "text-muted hover:text-fg hover:bg-panel2",
  danger: "bg-danger text-white hover:brightness-110",
  success: "bg-ok text-white hover:brightness-110",
  warn: "bg-warn text-black hover:brightness-110",
};
const SIZES: Record<Size, string> = {
  sm: "h-8 px-2.5 text-sm gap-1.5",
  md: "h-10 px-3.5 text-sm gap-2",
  lg: "h-12 px-5 text-base gap-2",
  xl: "h-16 px-6 text-lg gap-3",
};

export function Btn({
  variant = "secondary",
  size = "md",
  className = "",
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }) {
  return (
    <button
      type={type}
      {...props}
      className={`inline-flex items-center justify-center rounded-md font-medium whitespace-nowrap transition-colors disabled:opacity-40 disabled:cursor-not-allowed select-none ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
    />
  );
}

export function IconBtn({
  label,
  className = "",
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      {...props}
      className={`inline-flex h-8 w-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-panel2 hover:text-fg disabled:opacity-30 disabled:cursor-not-allowed ${className}`}
    >
      {children}
    </button>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-lg border border-line bg-panel ${className}`}>{children}</div>;
}

export const inputCls =
  "h-10 w-full rounded-md border border-line bg-canvas px-3 text-sm text-fg placeholder:text-muted/70 focus:border-accent focus:outline-none disabled:opacity-50";

export function Field({ label, hint, children, className = "" }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-xs font-medium text-muted">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted/80">{hint}</span>}
    </label>
  );
}

export function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`${inputCls} ${props.className ?? ""}`} />;
}

export function TextArea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={`${inputCls} h-auto min-h-[72px] py-2 ${props.className ?? ""}`} />;
}

export function Select({ className = "", ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`${inputCls} pr-8 ${className}`} />;
}

export function Toggle({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string; disabled?: boolean }) {
  const id = useId();
  return (
    <div className={`flex items-start justify-between gap-3 py-1.5 ${disabled ? "opacity-50" : ""}`}>
      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer text-sm">
        <span className="block">{label}</span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? "bg-accent" : "bg-line"}`}
      >
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? "left-[22px]" : "left-0.5"}`} />
      </button>
    </div>
  );
}

export function Badge({ children, color, className = "" }: { children: ReactNode; color?: string; className?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium ${color ? "" : "bg-panel2 text-muted"} ${className}`}
      style={color ? { background: color + "26", color } : undefined}
    >
      {children}
    </span>
  );
}

export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const t = useT();
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", h, true);
    return () => window.removeEventListener("keydown", h, true);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className={`flex max-h-[92vh] w-full flex-col rounded-lg border border-line bg-panel shadow-2xl ${wide ? "max-w-3xl" : "max-w-md"}`}>
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 className="text-base font-semibold">{title}</h2>
          <IconBtn label={t("close")} onClick={onClose}>
            <X size={18} />
          </IconBtn>
        </div>
        <div className="overflow-y-auto p-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-4 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmModal({ open, title, message, confirmLabel, danger, onConfirm, onClose }: { open: boolean; title: string; message: string; confirmLabel: string; danger?: boolean; onConfirm: () => void; onClose: () => void }) {
  const t = useT();
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <Btn onClick={onClose}>{t("cancel")}</Btn>
          <Btn
            variant={danger ? "danger" : "primary"}
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            {confirmLabel}
          </Btn>
        </>
      }
    >
      <p className="text-sm text-muted">{message}</p>
    </Modal>
  );
}

export function Collapsible({ title, children, defaultOpen = false, right }: { title: string; children: ReactNode; defaultOpen?: boolean; right?: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-lg border border-line bg-panel">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm font-semibold">
        <span>{title}</span>
        <span className="flex items-center gap-2 text-muted">
          {right}
          <ChevronDown size={16} className={`transition-transform ${open ? "rotate-180" : ""}`} />
        </span>
      </button>
      {open && <div className="border-t border-line p-4">{children}</div>}
    </div>
  );
}

export function Avatar({ src, name, color, size = 40, square }: { src?: string; name: string; color?: string; size?: number; square?: boolean }) {
  const style = { width: size, height: size, fontSize: size * 0.38 };
  const radius = square ? "rounded-md" : "rounded-full";
  if (src)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={name} style={style} className={`${radius} shrink-0 object-cover`} />;
  return (
    <span style={{ ...style, background: (color ?? "#64748b") + "33", color: color ?? "var(--muted)" }} className={`${radius} inline-flex shrink-0 items-center justify-center font-semibold`}>
      {initials(name)}
    </span>
  );
}

export function ImagePicker({ value, onChange, label, name = "?", size = 48 }: { value?: string; onChange: (v: string | undefined) => void; label: string; name?: string; size?: number }) {
  const ref = useRef<HTMLInputElement>(null);
  const t = useT();
  return (
    <div className="flex items-center gap-2">
      <Avatar src={value} name={name} size={size} square />
      <input
        ref={ref}
        type="file"
        accept="image/*"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          try {
            onChange(await imageToDataUrl(f));
          } catch {
            alert(t("badImage"));
          }
        }}
      />
      <IconBtn label={label} onClick={() => ref.current?.click()}>
        <ImagePlus size={16} />
      </IconBtn>
      {value && (
        <IconBtn label={t("removeImage")} onClick={() => onChange(undefined)}>
          <Trash2 size={15} />
        </IconBtn>
      )}
    </div>
  );
}

/** Minutes + seconds input with validation. */
export function DurationInput({ value, onChange, disabled, max = 36000 }: { value: number; onChange: (sec: number) => void; disabled?: boolean; max?: number }) {
  const t = useT();
  const m = Math.floor(value / 60);
  const s = value % 60;
  const cls = "h-10 w-16 rounded-md border border-line bg-canvas px-2 text-center text-sm tabular-nums focus:border-accent focus:outline-none disabled:opacity-50";
  return (
    <div className="flex items-center gap-1.5">
      <input
        type="number"
        min={0}
        max={Math.floor(max / 60)}
        disabled={disabled}
        aria-label={t("minutes")}
        className={cls}
        value={m}
        onChange={(e) => onChange(clamp(Math.floor(Number(e.target.value) || 0) * 60 + s, 1, max))}
      />
      <span className="text-xs text-muted">{t("minShort")}</span>
      <input
        type="number"
        min={0}
        max={59}
        disabled={disabled}
        aria-label={t("seconds")}
        className={cls}
        value={s}
        onChange={(e) => onChange(clamp(m * 60 + clamp(Math.floor(Number(e.target.value) || 0), 0, 59), 1, max))}
      />
      <span className="text-xs text-muted">{t("secShort")}</span>
    </div>
  );
}
