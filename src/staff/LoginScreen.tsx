import { useState, type FormEvent } from "react";
import { ArrowRight, Lock } from "lucide-react";
import { StudioLogo } from "../components/StudioLogo";
import { staffApi } from "./api";
import { BigButton } from "./ui";

interface LoginScreenProps {
  demoPassword?: string;
  disabled?: boolean;
  onSignedIn: () => void | Promise<void>;
}

export function LoginScreen({ demoPassword, disabled, onSignedIn }: LoginScreenProps) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!password.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await staffApi.login(password);
      await onSignedIn();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Prijava nije uspela.");
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-dvh items-center justify-center px-5 py-10">
      <form onSubmit={submit} className="w-full max-w-md border border-white/[0.12] bg-[#111111] p-7 sm:p-10">
        <StudioLogo />
        <p className="mt-10 text-[12px] font-medium uppercase tracking-[0.22em] text-[#B7BDC8]">Termini · Osoblje</p>
        <h1 className="mt-3 text-4xl font-medium tracking-[-0.035em] text-[#F7F8FA]">Prijava</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-[#B7BDC8]">
          Unesite lozinku studija. Tablet ostaje prijavljen 30 dana.
        </p>

        <label htmlFor="staff-password" className="mt-8 block text-[12px] uppercase tracking-[0.14em] text-[#B7BDC8]">
          Lozinka
        </label>
        <div className="mt-2 flex items-center gap-3 border border-white/[0.16] bg-[#0A0A0A] px-4 focus-within:border-[#F7F8FA]">
          <Lock className="h-5 w-5 shrink-0 text-[#8C93A0]" />
          <input
            id="staff-password"
            type="password"
            autoComplete="current-password"
            autoFocus
            disabled={disabled}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="min-h-16 w-full bg-transparent text-[20px] text-[#F7F8FA] placeholder:text-white/25 focus:outline-none"
            placeholder="••••••"
          />
        </div>

        {error && (
          <p role="alert" className="mt-4 text-[15px] text-[#F2A3A3]">
            {error}
          </p>
        )}
        {disabled && (
          <p role="alert" className="mt-4 text-[15px] text-[#F2A3A3]">
            Prijava još nije podešena. Vlasnik treba da postavi lozinku (STAFF_PASSWORD).
          </p>
        )}
        {demoPassword && (
          <p className="mt-4 border border-[#D4B483]/40 bg-[#D4B483]/10 px-4 py-3 text-[14px] text-[#E8D3AE]">
            Demo režim — lozinka je <strong className="font-semibold">{demoPassword}</strong>
          </p>
        )}

        <BigButton
          type="submit"
          busy={busy}
          disabled={disabled || !password.trim()}
          className="mt-8 w-full uppercase tracking-[0.12em]"
        >
          Prijavi se
          <ArrowRight className="h-5 w-5" />
        </BigButton>
      </form>
    </main>
  );
}
