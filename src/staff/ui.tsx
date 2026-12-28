import { useEffect, type ButtonHTMLAttributes, type ReactNode } from "react";
import { LoaderCircle, X } from "lucide-react";

export const BARBER_COLORS = ["#F7F8FA", "#D4B483", "#8FB8DE", "#9ED2A4", "#E59A9A", "#C3A6E0"];

export function barberColor(index: number): string {
  return BARBER_COLORS[index % BARBER_COLORS.length];
}

type Variant = "primary" | "ghost" | "danger" | "quiet";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-[#F7F8FA] text-[#0A0A0A] hover:opacity-90 disabled:opacity-40",
  ghost: "border border-white/[0.18] text-[#F7F8FA] hover:border-white/45 disabled:opacity-40",
  danger: "border border-[#E57373]/60 text-[#F2A3A3] hover:border-[#E57373] hover:bg-[#E57373]/10 disabled:opacity-40",
  quiet: "text-[#B7BDC8] hover:text-[#F7F8FA] disabled:opacity-40",
};

interface BigButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  busy?: boolean;
  icon?: ReactNode;
}

export function BigButton({ variant = "primary", busy, icon, children, className = "", disabled, ...rest }: BigButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled || busy}
      className={`inline-flex min-h-14 items-center justify-center gap-2.5 px-5 text-[15px] font-medium tracking-[0.02em] transition-all active:scale-[0.98] ${VARIANTS[variant]} ${className}`}
      {...rest}
    >
      {busy ? <LoaderCircle className="h-5 w-5 animate-spin" /> : icon}
      {children}
    </button>
  );
}

interface ChipProps {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
  className?: string;
  disabled?: boolean;
  ariaLabel?: string;
}

export function Chip({ active, onClick, children, className = "", disabled, ariaLabel }: ChipProps) {
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={onClick}
      className={`min-h-14 border px-4 text-[15px] font-medium transition-colors active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-30 ${
        active
          ? "border-[#F7F8FA] bg-[#F7F8FA] text-[#0A0A0A]"
          : "border-white/[0.14] bg-[#0F0F0F] text-[#F7F8FA] hover:border-white/35"
      } ${className}`}
    >
      {children}
    </button>
  );
}

export function SectionLabel({ children }: { children: ReactNode }) {
  return <p className="mb-3 text-[11px] font-medium uppercase tracking-[0.2em] text-[#8C93A0]">{children}</p>;
}

interface SheetProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}

/** Full-screen on phones, right-hand panel on tablets. */
export function Sheet({ title, subtitle, onClose, children, footer, wide }: SheetProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-40 flex justify-end" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="Zatvori" className="absolute inset-0 bg-black/70 backdrop-blur-[2px]" onClick={onClose} />
      <div
        className={`relative flex h-full w-full flex-col border-l border-white/[0.12] bg-[#0A0A0A] shadow-2xl ${
          wide ? "md:max-w-[640px]" : "md:max-w-[520px]"
        }`}
      >
        <header className="flex items-start justify-between gap-4 border-b border-white/[0.12] px-5 pb-4 pt-[max(1rem,env(safe-area-inset-top))] sm:px-7">
          <div className="min-w-0 pt-1">
            <h2 className="text-[22px] font-medium tracking-[-0.02em] text-[#F7F8FA]">{title}</h2>
            {subtitle && <p className="mt-1 text-[14px] text-[#B7BDC8]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Zatvori"
            className="flex h-14 w-14 shrink-0 items-center justify-center border border-white/[0.14] text-[#F7F8FA] hover:border-white/40"
          >
            <X className="h-6 w-6" />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-6 sm:px-7">{children}</div>
        {footer && (
          <footer className="border-t border-white/[0.12] bg-[#0A0A0A] px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 sm:px-7">
            {footer}
          </footer>
        )}
      </div>
    </div>
  );
}

export function Toast({ message, tone, onDone }: { message: string; tone: "ok" | "error"; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, tone === "ok" ? 3200 : 6000);
    return () => clearTimeout(t);
  }, [message, tone, onDone]);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(6.5rem+env(safe-area-inset-bottom))] z-50 flex justify-center px-4">
      <div
        role="status"
        className={`pointer-events-auto max-w-lg border px-5 py-4 text-[15px] shadow-2xl ${
          tone === "ok" ? "border-white/25 bg-[#F7F8FA] text-[#0A0A0A]" : "border-[#E57373]/70 bg-[#2A1212] text-[#F7D6D6]"
        }`}
      >
        {message}
      </div>
    </div>
  );
}
