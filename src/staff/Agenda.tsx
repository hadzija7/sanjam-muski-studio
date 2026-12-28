import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Globe, LogOut, Phone, PhoneCall, Plus, RefreshCw } from "lucide-react";
import { formatPhone } from "../../shared/phone";
import {
  addDays,
  dayOfMonth,
  formatDayLong,
  formatRange,
  openingHours,
  startOfWeek,
  todayIso,
  weekdayShort,
} from "../../shared/time";
import type { Appointment, StaffConfig } from "../../shared/types";
import { ApiError, staffApi } from "./api";
import { AppointmentSheet } from "./AppointmentSheet";
import { BookingSheet, type BookingPreset } from "./BookingSheet";
import { freeGaps, localDate, localTime } from "./schedule";
import { BigButton, Toast, barberColor } from "./ui";

type View = "day" | "week";

interface AgendaProps {
  config: StaffConfig;
  onSignedOut: () => void;
  onLogout: () => void;
}

const REFRESH_MS = 60_000;

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mql = window.matchMedia(query);
    const onChange = () => setMatches(mql.matches);
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, [query]);
  return matches;
}

function useStoredState<T extends string>(key: string, initial: T, allowed: readonly T[]): [T, (v: T) => void] {
  const [value, setValue] = useState<T>(() => {
    const stored = localStorage.getItem(key) as T | null;
    return stored && allowed.includes(stored) ? stored : initial;
  });
  const set = useCallback(
    (v: T) => {
      setValue(v);
      localStorage.setItem(key, v);
    },
    [key],
  );
  return [value, set];
}

function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

export function Agenda({ config, onSignedOut, onLogout }: AgendaProps) {
  const tz = config.timeZone;
  const now = useNow();
  const today = todayIso(tz, now);
  const barberIds = useMemo(() => ["all", ...config.barbers.map((b) => b.id)] as const, [config.barbers]);
  const [view, setView] = useStoredState<View>("osoblje.view", "day", ["day", "week"]);
  const [barberFilter, setBarberFilter] = useStoredState<string>(
    "osoblje.barber",
    config.barbers.length > 1 ? "all" : config.barbers[0]?.id ?? "all",
    barberIds,
  );
  const [date, setDate] = useState(today);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Appointment | null>(null);
  const [booking, setBooking] = useState<{ preset?: BookingPreset; editing?: Appointment } | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: "ok" | "error" } | null>(null);
  const isWide = useMediaQuery("(min-width: 768px)");

  const range = useMemo(() => {
    if (view === "day") return { from: date, to: date };
    const from = startOfWeek(date);
    return { from, to: addDays(from, 6) };
  }, [view, date]);

  const handleError = useCallback(
    (err: unknown) => {
      if (err instanceof ApiError && err.code === "unauthorized") onSignedOut();
      return err instanceof Error ? err.message : "Došlo je do greške.";
    },
    [onSignedOut],
  );

  const listRequestId = useRef(0);
  const refresh = useCallback(
    async (quiet = false) => {
      const id = ++listRequestId.current;
      if (!quiet) setLoading(true);
      try {
        const list = await staffApi.list(range.from, range.to);
        if (id !== listRequestId.current) return;
        setAppointments(list);
        setLoadError(null);
      } catch (err) {
        if (id !== listRequestId.current) return;
        setLoadError(handleError(err));
      } finally {
        if (id === listRequestId.current) setLoading(false);
      }
    },
    [range.from, range.to, handleError],
  );

  const scrolledFor = useRef<string | null>(null);
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [date, view]);
  useEffect(() => {
    if (loading || view !== "day" || date !== today || scrolledFor.current === date) return;
    scrolledFor.current = date;
    const marker = document.querySelector<HTMLElement>("[data-now-marker]");
    if (marker) window.scrollTo({ top: Math.max(0, marker.getBoundingClientRect().top + window.scrollY - 360) });
  }, [loading, view, date, today]);

  useEffect(() => {
    void refresh();
    const t = setInterval(() => void refresh(true), REFRESH_MS);
    const onVisible = () => document.visibilityState === "visible" && void refresh(true);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  const barberIndex = useMemo(() => new Map(config.barbers.map((b, i) => [b.id, i])), [config.barbers]);
  const barberName = useCallback((id: string) => config.barbers.find((b) => b.id === id)?.name ?? "", [config.barbers]);
  const visibleBarbers = barberFilter === "all" ? config.barbers : config.barbers.filter((b) => b.id === barberFilter);
  const visible = appointments.filter((a) => barberFilter === "all" || a.barberId === barberFilter);
  const knownClients = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of appointments) if (a.phone && a.name) map.set(a.phone, a.name);
    return map;
  }, [appointments]);

  const step = (dir: -1 | 1) => setDate(addDays(date, dir * (view === "day" ? 1 : 7)));
  const title = view === "day" ? formatDayLong(date) : formatRange(range.from, range.to);
  const isToday = view === "day" ? date === today : range.from <= today && today <= range.to;

  const onSaved = (appt: Appointment, verb: string) => {
    setBooking(null);
    setSelected(null);
    const local = localDate(appt.start, tz);
    setToast({ message: `${verb}: ${formatDayLong(local)} u ${localTime(appt.start, tz)} — ${appt.name}`, tone: "ok" });
    if (local < range.from || local > range.to) setDate(local);
    else void refresh(true);
  };

  return (
    <div className="min-h-dvh pb-32">
      <header className="relative z-30 md:sticky md:top-0 border-b border-white/[0.12] bg-[#0A0A0A]/95 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <img src="/logo.png" alt="" className="h-11 w-11 shrink-0 rounded-full bg-[#111318] object-contain" />
            <div className="min-w-0 leading-tight">
              <p className="text-[15px] font-semibold tracking-[-0.01em]">Termini</p>
              <p className="truncate text-[11px] uppercase tracking-[0.18em] text-[#8C93A0]">Sanja M Muški Studio</p>
            </div>
            {config.mode === "mock" && (
              <span className="ml-1 hidden border border-[#D4B483]/50 bg-[#D4B483]/10 px-2.5 py-1 text-[11px] font-medium uppercase tracking-[0.14em] text-[#E8D3AE] sm:inline">
                Demo
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void refresh()}
              aria-label="Osveži"
              className="flex h-14 w-14 items-center justify-center border border-white/[0.14] hover:border-white/40"
            >
              <RefreshCw className={`h-5 w-5 ${loading ? "animate-spin" : ""}`} />
            </button>
            <button
              type="button"
              onClick={onLogout}
              aria-label="Odjava"
              className="flex h-14 items-center gap-2 border border-white/[0.14] px-4 text-[14px] text-[#B7BDC8] hover:border-white/40 hover:text-[#F7F8FA]"
            >
              <LogOut className="h-5 w-5" />
              <span className="hidden sm:inline">Odjava</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 px-4 pb-3 sm:px-6">
          <button
            type="button"
            onClick={() => setDate(today)}
            className={`min-h-14 border px-5 text-[15px] font-medium ${
              isToday ? "border-white/[0.14] text-[#8C93A0]" : "border-[#F7F8FA] text-[#F7F8FA]"
            }`}
          >
            Danas
          </button>
          <button
            type="button"
            onClick={() => step(-1)}
            aria-label={view === "day" ? "Prethodni dan" : "Prethodna nedelja"}
            className="flex h-14 w-14 items-center justify-center border border-white/[0.14] hover:border-white/40"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
          <button
            type="button"
            onClick={() => step(1)}
            aria-label={view === "day" ? "Sledeći dan" : "Sledeća nedelja"}
            className="flex h-14 w-14 items-center justify-center border border-white/[0.14] hover:border-white/40"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
          <h1 className="order-last w-full pt-1 text-[22px] font-medium tracking-[-0.02em] sm:order-none sm:w-auto sm:flex-1 sm:px-3 sm:pt-0 sm:text-[26px]">
            {title}
          </h1>
          <div className="ml-auto flex border border-white/[0.14] sm:ml-0" role="group" aria-label="Prikaz">
            {(["day", "week"] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={view === v}
                onClick={() => setView(v)}
                className={`min-h-14 px-5 text-[15px] font-medium ${
                  view === v ? "bg-[#F7F8FA] text-[#0A0A0A]" : "text-[#B7BDC8] hover:text-[#F7F8FA]"
                }`}
              >
                {v === "day" ? "Dan" : "Nedelja"}
              </button>
            ))}
          </div>
        </div>

        {config.barbers.length > 1 && (
          <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pb-3 sm:px-6" role="group" aria-label="Frizer">
            {[{ id: "all", name: "Svi frizeri" }, ...config.barbers].map((b) => {
              const active = barberFilter === b.id;
              const count = appointments.filter(
                (a) => a.status !== "cancelled" && (b.id === "all" || a.barberId === b.id),
              ).length;
              return (
                <button
                  key={b.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setBarberFilter(b.id)}
                  className={`flex min-h-12 shrink-0 items-center gap-2.5 border px-4 text-[15px] font-medium ${
                    active ? "border-[#F7F8FA] bg-white/[0.08] text-[#F7F8FA]" : "border-white/[0.12] text-[#B7BDC8]"
                  }`}
                >
                  {b.id !== "all" && (
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: barberColor(barberIndex.get(b.id) ?? 0) }} />
                  )}
                  {b.name}
                  <span className="text-[13px] text-[#8C93A0]">{count}</span>
                </button>
              );
            })}
          </div>
        )}
      </header>

      {config.mode === "mock" && (
        <p className="border-b border-[#D4B483]/25 bg-[#D4B483]/[0.07] px-4 py-2.5 text-[13px] text-[#E8D3AE] sm:px-6">
          Demo režim: prikazani su izmišljeni termini. Kada se poveže Cal.com, ovde će biti pravi termini sa sajta i telefona.
        </p>
      )}

      <main className="px-4 pt-5 sm:px-6">
        {loadError && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border border-[#E57373]/50 bg-[#2A1212] px-4 py-3 text-[15px] text-[#F7D6D6]">
            <span>{loadError}</span>
            <BigButton variant="ghost" onClick={() => void refresh()}>
              Pokušaj ponovo
            </BigButton>
          </div>
        )}

        {view === "day" ? (
          <DayView
            date={date}
            tz={tz}
            now={now}
            appointments={visible}
            barbers={visibleBarbers}
            showColumns={isWide && visibleBarbers.length > 1}
            barberIndex={barberIndex}
            barberName={barberName}
            showBarber={config.barbers.length > 1}
            loading={loading}
            onSelect={setSelected}
            onAddAt={(preset) => setBooking({ preset })}
          />
        ) : (
          <WeekView
            from={range.from}
            tz={tz}
            today={today}
            appointments={visible.filter((a) => a.status !== "cancelled")}
            barberIndex={barberIndex}
            columns={isWide}
            onSelect={setSelected}
            onOpenDay={(d) => {
              setDate(d);
              setView("day");
            }}
          />
        )}
      </main>

      <button
        type="button"
        onClick={() =>
          setBooking({
            preset: {
              barberId: barberFilter !== "all" ? barberFilter : undefined,
              date: date >= today ? date : today,
            },
          })
        }
        className="fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] right-4 z-30 flex min-h-[68px] items-center gap-3 bg-[#F7F8FA] px-7 text-[17px] font-semibold text-[#0A0A0A] shadow-[0_12px_40px_rgba(0,0,0,0.6)] active:scale-[0.98] sm:right-6"
      >
        <Plus className="h-6 w-6" strokeWidth={2.5} />
        Novi termin
      </button>

      {selected && (
        <AppointmentSheet
          appointment={selected}
          config={config}
          now={now}
          onClose={() => setSelected(null)}
          onEdit={() => {
            setBooking({ editing: selected });
            setSelected(null);
          }}
          onChanged={(message, updated) => {
            setToast({ message, tone: "ok" });
            setSelected(updated ?? null);
            void refresh(true);
          }}
          onError={(err) => setToast({ message: handleError(err), tone: "error" })}
        />
      )}

      {booking && (
        <BookingSheet
          config={config}
          preset={booking.preset}
          editing={booking.editing}
          knownClients={knownClients}
          onClose={() => setBooking(null)}
          onSaved={(appt) => onSaved(appt, booking.editing ? "Termin izmenjen" : "Termin zakazan")}
          onUnauthorized={onSignedOut}
        />
      )}

      {toast && <Toast message={toast.message} tone={toast.tone} onDone={() => setToast(null)} />}
    </div>
  );
}

interface DayViewProps {
  date: string;
  tz: string;
  now: number;
  appointments: Appointment[];
  barbers: StaffConfig["barbers"];
  showColumns: boolean;
  showBarber: boolean;
  barberIndex: Map<string, number>;
  barberName: (id: string) => string;
  loading: boolean;
  onSelect: (a: Appointment) => void;
  onAddAt: (preset: BookingPreset) => void;
}

function DayView(props: DayViewProps) {
  const { date, appointments, barbers, showColumns } = props;
  const hours = openingHours(date);
  const active = appointments.filter((a) => a.status !== "cancelled");
  const phoneCount = active.filter((a) => a.source === "phone").length;

  return (
    <>
      <p className="mb-4 text-[14px] text-[#8C93A0]">
        {hours ? `Radno vreme ${hours.open}–${hours.close}` : "Nedelja — studio ne radi"}
        {" · "}
        {active.length} {active.length === 1 ? "termin" : "termina"}
        {phoneCount > 0 && ` · ${phoneCount} telefonom`}
      </p>
      {showColumns ? (
        <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(${barbers.length}, minmax(0, 1fr))` }}>
          {barbers.map((b) => (
            <section key={b.id} aria-label={b.name}>
              <h2 className="mb-3 flex items-center gap-2.5 border-b border-white/[0.12] pb-3 text-[17px] font-medium">
                <span className="h-3 w-3 rounded-full" style={{ background: barberColor(props.barberIndex.get(b.id) ?? 0) }} />
                {b.name}
                <span className="text-[14px] font-normal text-[#8C93A0]">
                  {appointments.filter((a) => a.barberId === b.id && a.status !== "cancelled").length}
                </span>
              </h2>
              <DayList {...props} appointments={appointments.filter((a) => a.barberId === b.id)} barberId={b.id} showBarber={false} />
            </section>
          ))}
        </div>
      ) : (
        <DayList {...props} barberId={barbers.length === 1 ? barbers[0].id : undefined} />
      )}
    </>
  );
}

function DayList({
  date,
  tz,
  now,
  appointments,
  barberId,
  showBarber,
  barberIndex,
  barberName,
  loading,
  onSelect,
  onAddAt,
}: DayViewProps & { barberId?: string }) {
  const sorted = [...appointments].sort((a, b) => a.start.localeCompare(b.start));
  const gaps = barberId ? freeGaps(appointments, date, tz, now) : [];
  type Row = { kind: "appt"; at: string; appt: Appointment } | { kind: "gap"; at: string; start: string; end: string } | { kind: "now"; at: string };
  const rows: Row[] = [
    ...sorted.map((appt) => ({ kind: "appt" as const, at: localTime(appt.start, tz), appt })),
    ...gaps.map((g) => ({ kind: "gap" as const, at: g.start, start: g.start, end: g.end })),
  ];
  const nowLocal = localDate(new Date(now).toISOString(), tz) === date ? localTime(new Date(now).toISOString(), tz) : null;
  if (nowLocal && rows.length) rows.push({ kind: "now", at: nowLocal });
  rows.sort((a, b) => a.at.localeCompare(b.at) || (a.kind === "now" ? -1 : b.kind === "now" ? 1 : 0));

  if (loading && sorted.length === 0) {
    return (
      <div className="space-y-3" aria-busy="true">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-[88px] animate-pulse border border-white/[0.08] bg-white/[0.03]" />
        ))}
      </div>
    );
  }

  if (rows.length === 0) {
    return <p className="border border-dashed border-white/[0.14] px-4 py-10 text-center text-[16px] text-[#8C93A0]">Nema termina.</p>;
  }

  return (
    <ol className="space-y-2.5">
      {rows.map((row) => {
        if (row.kind === "now") {
          return (
            <li key="now" data-now-marker className="flex items-center gap-3 py-1 text-[12px] font-semibold uppercase tracking-[0.16em] text-[#E57373]">
              <span className="h-px flex-1 bg-[#E57373]/60" />
              Sada {row.at}
              <span className="h-px flex-1 bg-[#E57373]/60" />
            </li>
          );
        }
        if (row.kind === "gap") {
          return (
            <li key={`gap-${row.start}`}>
              <button
                type="button"
                onClick={() => onAddAt({ barberId, date, time: row.start })}
                className="flex min-h-14 w-full items-center justify-between gap-3 border border-dashed border-white/[0.14] px-4 text-left text-[15px] text-[#8C93A0] hover:border-white/35 hover:text-[#F7F8FA]"
              >
                <span>
                  Slobodno <span className="font-medium text-[#B7BDC8]">{row.start}–{row.end}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 text-[14px]">
                  <Plus className="h-4 w-4" /> Dodaj
                </span>
              </button>
            </li>
          );
        }
        return (
          <li key={row.appt.uid}>
            <AppointmentCard
              appt={row.appt}
              tz={tz}
              past={new Date(row.appt.end).getTime() < now}
              barberLabel={showBarber ? barberName(row.appt.barberId) : undefined}
              color={barberColor(barberIndex.get(row.appt.barberId) ?? 0)}
              onClick={() => onSelect(row.appt)}
            />
          </li>
        );
      })}
    </ol>
  );
}

const STATUS_BADGE: Record<Exclude<Appointment["status"], "confirmed">, { label: string; cls: string }> = {
  cancelled: { label: "Otkazan", cls: "border-white/20 text-[#8C93A0]" },
  no_show: { label: "Nije došao", cls: "border-[#E57373]/60 text-[#F2A3A3]" },
  pending: { label: "Čeka potvrdu", cls: "border-[#D4B483]/60 text-[#E8D3AE]" },
};

function AppointmentCard({
  appt,
  tz,
  past,
  barberLabel,
  color,
  onClick,
}: {
  appt: Appointment;
  tz: string;
  past: boolean;
  barberLabel?: string;
  color: string;
  onClick: () => void;
}) {
  const cancelled = appt.status === "cancelled";
  const badge = appt.status === "confirmed" ? null : STATUS_BADGE[appt.status];
  return (
    <div
      className={`relative flex border bg-[#111111] transition-colors hover:border-white/35 ${
        cancelled ? "border-white/[0.06] opacity-45" : "border-white/[0.12]"
      } ${past && !cancelled ? "opacity-70" : ""}`}
    >
      <span className="w-1.5 shrink-0" style={{ background: color }} aria-hidden />
      <button type="button" onClick={onClick} className="flex min-h-[88px] min-w-0 flex-1 items-stretch gap-4 py-3 pl-4 pr-2 text-left">
        <span className="flex w-[64px] shrink-0 flex-col pt-0.5">
          <span className={`text-[22px] font-semibold leading-none tracking-[-0.02em] ${cancelled ? "line-through" : ""}`}>
            {localTime(appt.start, tz)}
          </span>
          <span className="mt-1.5 text-[13px] text-[#8C93A0]">{localTime(appt.end, tz)}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className={`truncate text-[18px] font-medium ${cancelled ? "line-through" : ""}`}>{appt.name}</span>
            {appt.source === "phone" ? (
              <PhoneCall className="h-4 w-4 shrink-0 text-[#8C93A0]" aria-label="Zakazano telefonom" />
            ) : (
              <Globe className="h-4 w-4 shrink-0 text-[#8C93A0]" aria-label="Zakazano online" />
            )}
          </span>
          <span className="mt-1 block truncate text-[15px] text-[#B7BDC8]">
            {appt.serviceName}
            {barberLabel && <span className="text-[#8C93A0]"> · {barberLabel}</span>}
          </span>
          {badge && (
            <span className={`mt-2 inline-block border px-2 py-0.5 text-[12px] font-medium uppercase tracking-[0.12em] ${badge.cls}`}>
              {badge.label}
            </span>
          )}
        </span>
      </button>
      {appt.phone && !cancelled && (
        <a
          href={`tel:${appt.phone}`}
          aria-label={`Pozovi ${appt.name}`}
          className="flex w-[76px] shrink-0 flex-col items-center justify-center gap-1 border-l border-white/[0.08] text-[11px] text-[#8C93A0] hover:text-[#F7F8FA] lg:w-auto lg:min-w-[150px] lg:flex-row lg:gap-2 lg:px-4 lg:text-[15px] lg:text-[#B7BDC8]"
        >
          <Phone className="h-5 w-5" />
          <span className="hidden lg:inline">{formatPhone(appt.phone)}</span>
          <span className="lg:hidden">Pozovi</span>
        </a>
      )}
    </div>
  );
}

function WeekView({
  from,
  tz,
  today,
  appointments,
  barberIndex,
  columns,
  onSelect,
  onOpenDay,
}: {
  from: string;
  tz: string;
  today: string;
  appointments: Appointment[];
  barberIndex: Map<string, number>;
  columns: boolean;
  onSelect: (a: Appointment) => void;
  onOpenDay: (date: string) => void;
}) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i)).filter(
    (d) => openingHours(d) || appointments.some((a) => localDate(a.start, tz) === d),
  );
  return (
    <div className={columns ? "grid gap-3" : "space-y-5"} style={columns ? { gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` } : undefined}>
      {days.map((d) => {
        const items = appointments.filter((a) => localDate(a.start, tz) === d).sort((a, b) => a.start.localeCompare(b.start));
        const isToday = d === today;
        return (
          <section key={d} className="min-w-0">
            <button
              type="button"
              onClick={() => onOpenDay(d)}
              className={`mb-2 flex min-h-14 w-full items-center justify-between gap-2 border px-3 text-left ${
                isToday ? "border-[#F7F8FA] bg-[#F7F8FA] text-[#0A0A0A]" : "border-white/[0.12] bg-[#111111]"
              }`}
            >
              <span className="flex items-baseline gap-2">
                <span className={`text-[12px] uppercase tracking-[0.14em] ${isToday ? "text-[#0A0A0A]/70" : "text-[#8C93A0]"}`}>
                  {weekdayShort(d)}
                </span>
                <span className="text-[20px] font-semibold leading-none">{dayOfMonth(d)}.</span>
              </span>
              <span className={`text-[13px] ${isToday ? "text-[#0A0A0A]/70" : "text-[#8C93A0]"}`}>{items.length}</span>
            </button>
            <ul className="space-y-1.5">
              {items.length === 0 && <li className="px-1 py-3 text-[14px] text-[#5F6570]">Slobodno</li>}
              {items.map((a) => (
                <li key={a.uid}>
                  <button
                    type="button"
                    onClick={() => onSelect(a)}
                    className={`flex min-h-12 w-full items-start gap-2 border border-white/[0.08] bg-[#111111] px-2.5 py-2 text-left hover:border-white/30 ${
                      a.status === "no_show" ? "opacity-60" : ""
                    }`}
                  >
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: barberColor(barberIndex.get(a.barberId) ?? 0) }} />
                    <span className="min-w-0">
                      <span className="block text-[14px] font-semibold">{localTime(a.start, tz)}</span>
                      <span className="block truncate text-[14px] text-[#D6DAE0]">{a.name}</span>
                      <span className="block truncate text-[12px] text-[#8C93A0]">{a.serviceName}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
