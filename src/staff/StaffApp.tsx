import { useCallback, useEffect, useState } from "react";
import { LoaderCircle, RefreshCw } from "lucide-react";
import type { SessionResponse } from "../../shared/types";
import { staffApi } from "./api";
import { Agenda } from "./Agenda";
import { LoginScreen } from "./LoginScreen";
import { BigButton } from "./ui";

export function StaffApp() {
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setSession(await staffApi.session());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Greška pri učitavanju.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const signedOut = useCallback(() => {
    setSession((prev) => ({ ...prev, authenticated: false, config: undefined }));
  }, []);

  if (error) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-6 text-center">
        <p className="max-w-md text-[17px] text-[#B7BDC8]">{error}</p>
        <BigButton variant="ghost" icon={<RefreshCw className="h-5 w-5" />} onClick={() => void load()}>
          Pokušaj ponovo
        </BigButton>
      </main>
    );
  }

  if (!session) {
    return (
      <main className="flex min-h-dvh items-center justify-center">
        <LoaderCircle className="h-8 w-8 animate-spin text-[#8C93A0]" aria-label="Učitavanje" />
      </main>
    );
  }

  if (!session.authenticated || !session.config) {
    return <LoginScreen demoPassword={session.demoPassword} disabled={session.loginDisabled} onSignedIn={load} />;
  }

  return (
    <Agenda
      config={session.config}
      onSignedOut={signedOut}
      onLogout={async () => {
        await staffApi.logout().catch(() => undefined);
        signedOut();
      }}
    />
  );
}
