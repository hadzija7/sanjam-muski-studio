import { useState } from "react";
import { Ban, Globe, Pencil, Phone, PhoneCall, RotateCcw, UserX } from "lucide-react";
import { formatPhone } from "../../shared/phone";
import { formatDayLong } from "../../shared/time";
import type { Appointment, StaffConfig } from "../../shared/types";
import { staffApi } from "./api";
import { localDate, localTime } from "./schedule";
import { BigButton, Sheet } from "./ui";

interface AppointmentSheetProps {
  appointment: Appointment;
  config: StaffConfig;
  now: number;
  onClose: () => void;
  onEdit: () => void;
  onChanged: (message: string, updated?: Appointment) => void;
  onError: (err: unknown) => void;
}

export function AppointmentSheet({ appointment: a, config, now, onClose, onEdit, onChanged, onError }: AppointmentSheetProps) {
  const tz = config.timeZone;
  const [busy, setBusy] = useState<"cancel" | "noshow" | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const barber = config.barbers.find((b) => b.id === a.barberId);
  const cancelled = a.status === "cancelled";
  const started = new Date(a.start).getTime() <= now;

  const run = async (kind: "cancel" | "noshow", action: () => Promise<void>) => {
    setBusy(kind);
    try {
      await action();
    } catch (err) {
      onError(err);
    } finally {
      setBusy(null);
    }
  };

  const rows: [string, string][] = [
    ["Usluga", a.serviceName],
    ...(barber ? ([["Frizer", barber.name]] as [string, string][]) : []),
    ["Zakazano", a.source === "phone" ? "Telefonom (osoblje)" : "Online (sajt / Cal.com)"],
    ...(a.email ? ([["Email", a.email]] as [string, string][]) : []),
    ...(a.note ? ([["Napomena", a.note]] as [string, string][]) : []),
  ];

  return (
    <Sheet
      title={`${localTime(a.start, tz)}–${localTime(a.end, tz)}`}
      subtitle={formatDayLong(localDate(a.start, tz))}
      onClose={onClose}
      footer={
        cancelled ? (
          <p className="py-2 text-center text-[15px] text-[#8C93A0]">Ovaj termin je otkazan.</p>
        ) : confirmCancel ? (
          <div className="space-y-3">
            <p className="text-[16px] text-[#F7F8FA]">Sigurno otkazati termin za {a.name}?</p>
            <div className="grid grid-cols-2 gap-3">
              <BigButton variant="ghost" onClick={() => setConfirmCancel(false)}>
                Ne
              </BigButton>
              <BigButton
                variant="danger"
                busy={busy === "cancel"}
                icon={<Ban className="h-5 w-5" />}
                onClick={() =>
                  run("cancel", async () => {
                    await staffApi.cancel(a.uid, a.barberId);
                    onChanged(`Termin otkazan — ${a.name}`);
                  })
                }
              >
                Da, otkaži
              </BigButton>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {started || !a.serviceId ? (
              <p className="col-span-2 text-center text-[14px] text-[#8C93A0]">
                {started
                  ? "Termin je počeo, pa ne može da se menja (Cal.com ne prima termine u prošlosti)."
                  : "Usluga ovog termina nije povezana sa aplikacijom — izmenite ga u Cal.com-u."}
              </p>
            ) : (
              <BigButton className="col-span-2" icon={<Pencil className="h-5 w-5" />} onClick={onEdit}>
                Izmeni termin
              </BigButton>
            )}
            {a.status === "no_show" ? (
              <BigButton
                variant="ghost"
                busy={busy === "noshow"}
                icon={<RotateCcw className="h-5 w-5" />}
                onClick={() =>
                  run("noshow", async () => {
                    const updated = await staffApi.setNoShow(a.uid, a.barberId, false);
                    onChanged(`${a.name} je ipak došao`, updated);
                  })
                }
              >
                Ipak je došao
              </BigButton>
            ) : (
              <BigButton
                variant="ghost"
                busy={busy === "noshow"}
                disabled={!started}
                title={started ? undefined : "Može tek kada termin počne"}
                icon={<UserX className="h-5 w-5" />}
                onClick={() =>
                  run("noshow", async () => {
                    const updated = await staffApi.setNoShow(a.uid, a.barberId, true);
                    onChanged(`Označeno: ${a.name} nije došao`, updated);
                  })
                }
              >
                Nije došao
              </BigButton>
            )}
            <BigButton variant="danger" icon={<Ban className="h-5 w-5" />} onClick={() => setConfirmCancel(true)}>
              Otkaži
            </BigButton>
          </div>
        )
      }
    >
      <div className="flex items-center gap-3">
        <h3 className={`text-[30px] font-medium leading-tight tracking-[-0.03em] ${cancelled ? "line-through opacity-60" : ""}`}>
          {a.name}
        </h3>
        {a.source === "phone" ? (
          <PhoneCall className="h-5 w-5 text-[#8C93A0]" aria-label="Telefonom" />
        ) : (
          <Globe className="h-5 w-5 text-[#8C93A0]" aria-label="Online" />
        )}
      </div>
      {a.status === "no_show" && (
        <p className="mt-3 inline-block border border-[#E57373]/60 px-3 py-1 text-[13px] font-medium uppercase tracking-[0.12em] text-[#F2A3A3]">
          Nije došao
        </p>
      )}
      {a.status === "pending" && (
        <p className="mt-3 inline-block border border-[#D4B483]/60 px-3 py-1 text-[13px] font-medium uppercase tracking-[0.12em] text-[#E8D3AE]">
          Čeka potvrdu u Cal.com-u
        </p>
      )}

      {a.phone ? (
        <a
          href={`tel:${a.phone}`}
          className="mt-6 flex min-h-16 items-center justify-between gap-3 border border-white/[0.16] bg-[#111111] px-5 text-[20px] font-medium hover:border-white/40"
        >
          <span>{formatPhone(a.phone)}</span>
          <span className="inline-flex items-center gap-2 text-[15px] text-[#B7BDC8]">
            <Phone className="h-5 w-5" /> Pozovi
          </span>
        </a>
      ) : (
        <p className="mt-6 text-[15px] text-[#8C93A0]">Klijent nije ostavio broj telefona.</p>
      )}

      <dl className="mt-6 divide-y divide-white/[0.08] border-y border-white/[0.12]">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-6 py-4 text-[16px]">
            <dt className="text-[#8C93A0]">{k}</dt>
            <dd className="text-right font-medium text-[#F7F8FA]">{v}</dd>
          </div>
        ))}
      </dl>
    </Sheet>
  );
}
