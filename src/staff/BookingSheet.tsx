import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Check, ChevronDown, LoaderCircle } from "lucide-react";
import { formatPhone, normalizePhone } from "../../shared/phone";
import { addDays, dayOfMonth, formatDayShort, openingHours, todayIso, weekdayShort } from "../../shared/time";
import type { Appointment, StaffConfig } from "../../shared/types";
import { ApiError, staffApi } from "./api";
import { localDate, localTime } from "./schedule";
import { BigButton, Chip, SectionLabel, Sheet } from "./ui";

export interface BookingPreset {
  barberId?: string;
  serviceId?: string;
  date?: string;
  time?: string;
}

interface BookingSheetProps {
  config: StaffConfig;
  preset?: BookingPreset;
  editing?: Appointment;
  knownClients: Map<string, string>;
  onClose: () => void;
  onSaved: (appt: Appointment) => void;
  onUnauthorized: () => void;
}

const DAYS_AHEAD = 21;

export function BookingSheet({ config, preset, editing, knownClients, onClose, onSaved, onUnauthorized }: BookingSheetProps) {
  const tz = config.timeZone;
  const today = todayIso(tz);
  const initialBarber =
    editing?.barberId ?? (preset?.barberId && config.barbers.some((b) => b.id === preset.barberId) ? preset.barberId : config.barbers[0].id);

  const [barberId, setBarberId] = useState(initialBarber);
  const barber = config.barbers.find((b) => b.id === barberId) ?? config.barbers[0];
  const services = config.services.filter((s) => barber.serviceIds.includes(s.id));
  const [serviceId, setServiceId] = useState(() => {
    const wanted = editing?.serviceId ?? preset?.serviceId;
    return wanted && barber.serviceIds.includes(wanted) ? wanted : (services[0]?.id ?? "");
  });
  const [date, setDate] = useState(() => (editing ? localDate(editing.start, tz) : preset?.date && preset.date >= today ? preset.date : today));
  const [time, setTime] = useState<string | null>(() => (editing ? localTime(editing.start, tz) : preset?.time ?? null));
  const [name, setName] = useState(editing?.name ?? "");
  const [phone, setPhone] = useState(editing?.phone ? formatPhone(editing.phone) : "");
  const [email, setEmail] = useState(editing?.email ?? "");
  const [note, setNote] = useState(editing?.note ?? "");
  const [showMore, setShowMore] = useState(Boolean(editing?.email || editing?.note));
  const [slots, setSlots] = useState<string[] | null>(null);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [slotsVersion, setSlotsVersion] = useState(0);
  const requestId = useRef(0);

  useEffect(() => {
    if (!barber.serviceIds.includes(serviceId)) setServiceId(services[0]?.id ?? "");
  }, [barber, serviceId, services]);

  useEffect(() => {
    if (!serviceId) return;
    const id = ++requestId.current;
    setSlots(null);
    setSlotsError(null);
    staffApi
      .slots({ barberId, serviceId, date, excludeUid: editing?.uid })
      .then((fetched) => {
        if (id !== requestId.current) return;
        const originalTime = editing && editing.barberId === barberId && localDate(editing.start, tz) === date ? localTime(editing.start, tz) : null;
        const list = originalTime && !fetched.includes(originalTime) ? [...fetched, originalTime].sort() : fetched;
        setSlots(list);
        setTime((t) => (t && list.includes(t) ? t : null));
      })
      .catch((err: unknown) => {
        if (id !== requestId.current) return;
        if (err instanceof ApiError && err.code === "unauthorized") onUnauthorized();
        setSlotsError(err instanceof Error ? err.message : "Greška pri učitavanju termina.");
        setSlots([]);
      });
  }, [barberId, serviceId, date, editing, tz, slotsVersion, onUnauthorized]);

  const days = useMemo(() => {
    const list: string[] = [];
    for (let i = 0; list.length < DAYS_AHEAD && i < DAYS_AHEAD + 7; i++) {
      const d = addDays(today, i);
      if (openingHours(d)) list.push(d);
    }
    if (!list.includes(date)) list.unshift(date);
    return list;
  }, [today, date]);

  const normalizedPhone = normalizePhone(phone);
  const service = config.services.find((s) => s.id === serviceId);
  const canSave = Boolean(serviceId && time && name.trim().length >= 2 && normalizedPhone);

  const onPhoneChange = (value: string) => {
    setPhone(value);
    const known = normalizePhone(value);
    if (known && !name.trim() && knownClients.has(known)) setName(knownClients.get(known)!);
  };

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    setError(null);
    if (!time) return setError("Izaberite vreme.");
    if (name.trim().length < 2) return setError("Unesite ime klijenta.");
    if (!normalizedPhone) return setError("Broj telefona nije ispravan (npr. 062 123 4567).");
    setSaving(true);
    const input = {
      barberId,
      serviceId,
      date,
      time,
      name: name.trim(),
      phone: normalizedPhone,
      email: email.trim() || undefined,
      note: note.trim() || undefined,
    };
    try {
      const saved = editing ? await staffApi.update(editing.uid, editing.barberId, editing.start, input) : await staffApi.create(input);
      onSaved(saved);
    } catch (err) {
      if (err instanceof ApiError && err.code === "unauthorized") onUnauthorized();
      if (err instanceof ApiError && err.code === "slot_taken") setSlotsVersion((v) => v + 1);
      setError(err instanceof Error ? err.message : "Čuvanje nije uspelo.");
      setSaving(false);
    }
  };

  const dayLabel = (d: string) => (d === today ? "Danas" : d === addDays(today, 1) ? "Sutra" : weekdayShort(d));

  return (
    <Sheet
      wide
      title={editing ? "Izmena termina" : "Novi termin"}
      subtitle={editing ? editing.name : "Telefonska rezervacija"}
      onClose={onClose}
      footer={
        <div className="space-y-3">
          {error && (
            <p role="alert" className="text-[15px] text-[#F2A3A3]">
              {error}
            </p>
          )}
          <div className="flex items-center gap-4">
            <p className="min-w-0 flex-1 text-[14px] leading-snug text-[#B7BDC8]">
              <span className="block truncate font-medium text-[#F7F8FA]">
                {formatDayShort(date)} · {time ?? "--:--"}
              </span>
              <span className="block truncate">
                {service?.name ?? "—"}
                {config.barbers.length > 1 ? ` · ${barber.name}` : ""}
              </span>
            </p>
            <BigButton
              busy={saving}
              disabled={!canSave}
              onClick={() => void submit()}
              icon={<Check className="h-5 w-5" strokeWidth={2.5} />}
              className="min-w-[180px] text-[16px] font-semibold"
            >
              {editing ? "Sačuvaj izmene" : "Zakaži"}
            </BigButton>
          </div>
        </div>
      }
    >
      <form onSubmit={submit} className="space-y-8">
        {config.barbers.length > 1 && (
          <section>
            <SectionLabel>Frizer</SectionLabel>
            <div className="flex flex-wrap gap-2">
              {config.barbers.map((b) => (
                <Chip key={b.id} active={b.id === barberId} onClick={() => setBarberId(b.id)} className="min-w-[120px]">
                  {b.name}
                </Chip>
              ))}
            </div>
          </section>
        )}

        <section>
          <SectionLabel>Usluga</SectionLabel>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {services.map((s) => (
              <Chip key={s.id} active={s.id === serviceId} onClick={() => setServiceId(s.id)} className="flex flex-col items-start justify-center px-3 py-2 text-left">
                <span className="text-[15px] leading-tight">{s.name}</span>
                <span className={`mt-0.5 text-[12px] font-normal ${s.id === serviceId ? "text-[#0A0A0A]/60" : "text-[#8C93A0]"}`}>
                  {s.durationMin} min
                </span>
              </Chip>
            ))}
          </div>
          {services.length === 0 && (
            <p className="text-[15px] text-[#F2A3A3]">Za ovog frizera nije povezana nijedna usluga u Cal.com-u.</p>
          )}
        </section>

        <section>
          <SectionLabel>Dan</SectionLabel>
          <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 pb-1 sm:-mx-7 sm:px-7">
            {days.map((d) => {
              const active = d === date;
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setDate(d)}
                  className={`flex min-h-[72px] min-w-[72px] shrink-0 flex-col items-center justify-center border px-2 ${
                    active ? "border-[#F7F8FA] bg-[#F7F8FA] text-[#0A0A0A]" : "border-white/[0.14] bg-[#0F0F0F] hover:border-white/35"
                  }`}
                >
                  <span className={`text-[12px] font-medium uppercase tracking-[0.1em] ${active ? "text-[#0A0A0A]/65" : "text-[#8C93A0]"}`}>
                    {dayLabel(d)}
                  </span>
                  <span className="mt-1 text-[22px] font-semibold leading-none">{dayOfMonth(d)}.</span>
                </button>
              );
            })}
          </div>
        </section>

        <section>
          <SectionLabel>Vreme</SectionLabel>
          {slots === null ? (
            <div className="flex min-h-14 items-center gap-3 text-[15px] text-[#8C93A0]">
              <LoaderCircle className="h-5 w-5 animate-spin" /> Proveravam slobodne termine…
            </div>
          ) : slotsError ? (
            <div className="flex flex-wrap items-center gap-3 text-[15px] text-[#F2A3A3]">
              {slotsError}
              <BigButton variant="ghost" onClick={() => setSlotsVersion((v) => v + 1)}>
                Pokušaj ponovo
              </BigButton>
            </div>
          ) : slots.length === 0 ? (
            <p className="border border-dashed border-white/[0.14] px-4 py-5 text-[15px] text-[#8C93A0]">
              Nema slobodnih termina za ovaj dan{config.barbers.length > 1 ? " kod ovog frizera" : ""}. Izaberite drugi dan
              {config.barbers.length > 1 ? " ili frizera" : ""}.
            </p>
          ) : (
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6" role="group" aria-label="Slobodni termini">
              {slots.map((s) => (
                <Chip key={s} active={s === time} onClick={() => setTime(s)} className="px-0 text-[17px] tabular-nums">
                  {s}
                </Chip>
              ))}
            </div>
          )}
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="booking-phone" className="mb-2 block text-[12px] uppercase tracking-[0.14em] text-[#B7BDC8]">
              Telefon
            </label>
            <input
              id="booking-phone"
              type="tel"
              inputMode="tel"
              autoComplete="off"
              value={phone}
              onChange={(e) => onPhoneChange(e.target.value)}
              placeholder="06x xxx xxxx"
              className="min-h-16 w-full border border-white/[0.16] bg-[#0F0F0F] px-4 text-[20px] tabular-nums text-[#F7F8FA] placeholder:text-white/25 focus:border-[#F7F8FA] focus:outline-none"
            />
            {phone && !normalizedPhone && <p className="mt-1.5 text-[13px] text-[#F2A3A3]">Proverite broj</p>}
          </div>
          <div>
            <label htmlFor="booking-name" className="mb-2 block text-[12px] uppercase tracking-[0.14em] text-[#B7BDC8]">
              Ime klijenta
            </label>
            <input
              id="booking-name"
              type="text"
              autoComplete="off"
              autoCapitalize="words"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Marko Petrović"
              className="min-h-16 w-full border border-white/[0.16] bg-[#0F0F0F] px-4 text-[20px] text-[#F7F8FA] placeholder:text-white/25 focus:border-[#F7F8FA] focus:outline-none"
            />
          </div>
        </section>

        <section>
          <button
            type="button"
            onClick={() => setShowMore((v) => !v)}
            aria-expanded={showMore}
            className="flex min-h-12 items-center gap-2 text-[15px] text-[#B7BDC8] hover:text-[#F7F8FA]"
          >
            <ChevronDown className={`h-5 w-5 transition-transform ${showMore ? "rotate-180" : ""}`} />
            Email i napomena (opciono)
          </button>
          {showMore && (
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <input
                type="email"
                inputMode="email"
                aria-label="Email (za podsetnik)"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email (za podsetnik)"
                className="min-h-14 w-full border border-white/[0.16] bg-[#0F0F0F] px-4 text-[17px] text-[#F7F8FA] placeholder:text-white/25 focus:border-[#F7F8FA] focus:outline-none"
              />
              <input
                type="text"
                aria-label="Napomena"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Napomena (npr. skin fade)"
                className="min-h-14 w-full border border-white/[0.16] bg-[#0F0F0F] px-4 text-[17px] text-[#F7F8FA] placeholder:text-white/25 focus:border-[#F7F8FA] focus:outline-none"
              />
            </div>
          )}
        </section>
        <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
      </form>
    </Sheet>
  );
}
