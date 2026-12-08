import type { ReactNode } from "react";
import { Link } from "react-router";

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/" className="inline-flex items-center gap-2 text-ink no-underline">
      <svg width="22" height="22" viewBox="0 0 32 32" fill="none" aria-hidden>
        <rect x="3" y="3" width="26" height="26" rx="4" stroke="currentColor" strokeWidth="2" />
        <path d="M20 3v8h9" stroke="currentColor" strokeWidth="2" />
        <path
          d="M10 21.5V12h7.2c2.4 0 3.8 1.2 3.8 3.1 0 1.9-1.4 3.1-3.8 3.1H10"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      </svg>
      {compact ? null : (
        <span className="font-reading text-xl tracking-[0.16em]">PLOM</span>
      )}
    </Link>
  );
}

export function Splash({ label }: { label: string }) {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center bg-paper">
      <p className="font-reading text-2xl tracking-[0.16em] text-ink">PLOM</p>
      <p className="mt-3 text-sm text-muted">{label}</p>
    </div>
  );
}

export function SetupScreen({ message }: { message: string }) {
  return (
    <main className="mx-auto flex min-h-svh max-w-lg items-center px-6">
      <div>
        <p className="font-reading text-3xl tracking-[0.16em]">PLOM</p>
        <p className="mt-6 text-sm leading-relaxed text-muted">{message}</p>
      </div>
    </main>
  );
}

export function Banner({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">
      {children}
    </p>
  );
}
