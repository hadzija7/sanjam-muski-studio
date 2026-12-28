import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowLeft, Calendar, Check, ExternalLink, LoaderCircle, Phone, Shuffle } from "lucide-react";
import { addDays, SHOP_TIME_ZONE, todayIso } from "../../shared/time";
import type { PublicBarber } from "../data/barbers";
import { STUDIO, type Locale, type ServiceItem } from "../data/studio";
import { calBookingUrl, chooseBarber, fetchPublicSlots, mergeAvailability, type DaySlots } from "../lib/calAvailability";

export const ANY_BARBER = "any";
const DAYS_AHEAD = 14;

const T = {
  sr: {
    anyName: "Bilo koji slobodan",
    anyHint: "Prvi slobodan frizer u vreme koje izaberete",
    barberHint: "Frizer",
    openTab: "Otvori u novom tabu",
    pickDay: "Izaberite dan",
    pickTime: "Izaberite vreme",
    loading: "Učitavamo slobodne termine…",
    noSlots: "Trenutno nema slobodnih termina za ovu uslugu u naredne dve nedelje.",
    loadError: "Slobodni termini trenutno ne mogu da se učitaju. Izaberite frizera iznad ili nas pozovite.",
    assigned: "Vaš frizer",
    change: "Promeni vreme",
    call: "Pozovite",
  },
  en: {
    anyName: "Any available",
    anyHint: "The first free barber at the time you pick",
    barberHint: "Barber",
    openTab: "Open in new tab",
    pickDay: "Pick a day",
    pickTime: "Pick a time",
    loading: "Loading available times…",
    noSlots: "No free times for this service in the next two weeks.",
    loadError: "Available times can't be loaded right now. Pick a barber above or give us a call.",
    assigned: "Your barber",
    change: "Change time",
    call: "Call",
  },
} as const;

function dayParts(dateIso: string, locale: Locale) {
  const date = new Date(`${dateIso}T12:00:00Z`);
  const loc = locale === "sr" ? "sr-Latn-RS" : "en-US";
  return {
    weekday: date.toLocaleDateString(loc, { weekday: "short", timeZone: "UTC" }),
    dayNum: String(date.getUTCDate()),
    month: date.toLocaleDateString(loc, { month: "short", timeZone: "UTC" }),
    long: capitalize(date.toLocaleDateString(loc, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })),
  };
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

interface BarberPickerProps {
  barbers: PublicBarber[];
  value: string;
  onChange: (id: string) => void;
  locale: Locale;
  label: string;
}

export function BarberPicker({ barbers, value, onChange, locale, label }: BarberPickerProps) {
  const t = T[locale];
  const options = [
    ...barbers.map((b) => ({ id: b.id, name: b.name, hint: t.barberHint, badge: <span>{initials(b.name)}</span> })),
    { id: ANY_BARBER, name: t.anyName, hint: t.anyHint, badge: <Shuffle className="h-4 w-4" /> },
  ];
  return (
    <div className="mb-10">
      <p id="booking-barber-label" className="mb-3 block text-[11px] font-medium uppercase tracking-[0.2em] text-[#8C93A0]">
        {label}
      </p>
      <div role="radiogroup" aria-labelledby="booking-barber-label" className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {options.map((option) => {
          const active = option.id === value;
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(option.id)}
              className={`flex min-h-[76px] items-center gap-3.5 border p-4 text-left transition-all sm:p-5 ${
                option.id === ANY_BARBER ? "col-span-2 lg:col-span-1" : ""
              } ${active ? "border-[#F7F8FA] bg-white/[0.06]" : "border-white/[0.12] bg-[#111111] hover:border-white/30"}`}
            >
              <span
                aria-hidden="true"
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border text-[14px] font-semibold tracking-[0.04em] ${
                  active ? "border-[#F7F8FA] bg-[#F7F8FA] text-[#0A0A0A]" : "border-white/25 text-[#F7F8FA]"
                }`}
              >
                {option.badge}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-medium text-[#F7F8FA]">{option.name}</span>
                <span className="mt-0.5 block text-[12.5px] leading-snug text-[#8C93A0]">{option.hint}</span>
              </span>
              <span
                aria-hidden="true"
                className={`hidden h-5 w-5 shrink-0 items-center justify-center rounded-full border sm:flex ${
                  active ? "border-[#F7F8FA] bg-[#F7F8FA] text-[#0A0A0A]" : "border-white/25 text-transparent"
                }`}
              >
                <Check className="h-3 w-3" />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface CalEmbedPanelProps {
  username: string;
  service: ServiceItem;
  locale: Locale;
  barberName?: string;
  startUtc?: string;
  toolbar?: ReactNode;
}

export function CalEmbedPanel({ username, service, locale, barberName, startUtc, toolbar }: CalEmbedPanelProps) {
  const embedUrl = calBookingUrl(username, service.calSlug, { embed: true, startUtc });
  const directUrl = calBookingUrl(username, service.calSlug, { startUtc });
  return (
    <div className="border border-white/[0.14] bg-[#111111]">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-b border-white/[0.12] px-5 py-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3 text-[13px] text-[#B7BDC8]">
          <Calendar className="h-4 w-4 shrink-0 text-[#F7F8FA]" />
          <span className="min-w-0">
            Cal.com ·{" "}
            {barberName && (
              <>
                <strong className="text-[#F7F8FA]">{barberName}</strong> ·{" "}
              </>
            )}
            <strong className="text-[#F7F8FA]">{service[locale].name}</strong>
          </span>
        </div>
        <div className="flex items-center gap-5">
          {toolbar}
          <a
            href={directUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 text-[13px] text-[#F7F8FA] underline-offset-4 hover:underline"
          >
            {T[locale].openTab}
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
      <iframe
        key={embedUrl}
        title={`Cal.com — ${barberName ? `${barberName} — ` : ""}${service[locale].name}`}
        src={embedUrl}
        className="h-[620px] w-full bg-[#0A0A0A] sm:h-[680px]"
      />
    </div>
  );
}

type Availability =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; perBarber: { barberId: string; days: DaySlots }[] };

interface AnyBarberSchedulerProps {
  barbers: PublicBarber[];
  service: ServiceItem;
  locale: Locale;
  label: string;
}

export function AnyBarberScheduler({ barbers, service, locale, label }: AnyBarberSchedulerProps) {
  const t = T[locale];
  const [availability, setAvailability] = useState<Availability>({ status: "loading" });
  const [date, setDate] = useState<string | null>(null);
  const [chosen, setChosen] = useState<{ barberId: string; startUtc: string } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const from = todayIso(SHOP_TIME_ZONE);
    const to = addDays(from, DAYS_AHEAD - 1);
    setAvailability({ status: "loading" });
    setChosen(null);
    Promise.allSettled(
      barbers.map(async (b) => ({
        barberId: b.id,
        days: await fetchPublicSlots(b.calUsername, service.calSlug, from, to, { signal: controller.signal }),
      })),
    ).then((results) => {
      if (controller.signal.aborted) return;
      const perBarber = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
      setAvailability(perBarber.length > 0 ? { status: "ready", perBarber } : { status: "error" });
    });
    return () => controller.abort();
  }, [barbers, service.calSlug]);

  const merged = useMemo(
    () => (availability.status === "ready" ? mergeAvailability(availability.perBarber) : {}),
    [availability],
  );
  const days = Object.keys(merged).filter((d) => merged[d].length > 0);
  const activeDate = date && merged[date]?.length ? date : (days[0] ?? null);

  if (chosen && availability.status === "ready") {
    const barber = barbers.find((b) => b.id === chosen.barberId) ?? barbers[0];
    return (
      <div>
        <div className="mb-3 flex items-center justify-between gap-3 border border-white/[0.14] bg-white/[0.04] px-5 py-4">
          <p className="text-[14px] text-[#B7BDC8]">
            {t.assigned}: <strong className="text-[16px] font-medium text-[#F7F8FA]">{barber.name}</strong>
          </p>
          <button
            type="button"
            onClick={() => setChosen(null)}
            className="inline-flex min-h-11 items-center gap-2 border border-white/20 px-4 text-[13px] font-medium text-[#F7F8FA] transition-colors hover:border-white/50"
          >
            <ArrowLeft className="h-4 w-4" />
            {t.change}
          </button>
        </div>
        <CalEmbedPanel username={barber.calUsername} service={service} locale={locale} barberName={barber.name} startUtc={chosen.startUtc} />
      </div>
    );
  }

  return (
    <div className="border border-white/[0.12] bg-[#111111] p-5 sm:p-8">
      <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#8C93A0]">{label}</p>

      {availability.status === "loading" && (
        <p className="mt-6 flex items-center gap-3 text-[14px] text-[#B7BDC8]" role="status">
          <LoaderCircle className="h-4 w-4 animate-spin" />
          {t.loading}
        </p>
      )}

      {(availability.status === "error" || (availability.status === "ready" && days.length === 0)) && (
        <div className="mt-6 space-y-4">
          <p className="text-[14px] leading-relaxed text-[#B7BDC8]" role="alert">
            {availability.status === "error" ? t.loadError : t.noSlots}
          </p>
          <a
            href={STUDIO.phoneHref}
            className="inline-flex min-h-11 items-center gap-2 border border-white/20 px-4 text-[13px] font-medium text-[#F7F8FA] hover:border-white/50"
          >
            <Phone className="h-4 w-4" />
            {t.call} {STUDIO.phoneDisplay}
          </a>
        </div>
      )}

      {availability.status === "ready" && activeDate && (
        <>
          <p className="mt-5 text-[12px] text-[#8C93A0]">{t.pickDay}</p>
          <div className="no-scrollbar mt-2 flex snap-x gap-2 overflow-x-auto pb-1">
            {days.map((iso) => {
              const active = iso === activeDate;
              const { weekday, dayNum, month } = dayParts(iso, locale);
              return (
                <button
                  key={iso}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setDate(iso)}
                  className={`flex min-w-[66px] shrink-0 snap-start flex-col items-center border px-2 py-3 transition-colors ${
                    active
                      ? "border-[#F7F8FA] bg-[#F7F8FA] text-[#0A0A0A]"
                      : "border-white/[0.12] bg-[#0A0A0A] text-[#F7F8FA] hover:border-white/30"
                  }`}
                >
                  <span className={`text-[10px] uppercase tracking-[0.12em] ${active ? "text-[#0A0A0A]/70" : "text-[#8C93A0]"}`}>
                    {weekday}
                  </span>
                  <span className="mt-1 text-lg font-semibold leading-none">{dayNum}</span>
                  <span className={`mt-1 text-[10px] ${active ? "text-[#0A0A0A]/70" : "text-[#8C93A0]"}`}>{month}</span>
                </button>
              );
            })}
          </div>

          <div className="mb-3 mt-7 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#8C93A0]">
            <span>
              {t.pickTime} · {dayParts(activeDate, locale).long}
            </span>
            <span>Europe/Belgrade</span>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-8">
            {merged[activeDate].map((slot) => (
              <button
                key={slot.startUtc}
                type="button"
                onClick={() =>
                  setChosen({ barberId: chooseBarber(slot, availability.perBarber, activeDate), startUtc: slot.startUtc })
                }
                className="min-h-11 border border-white/[0.12] bg-[#0A0A0A] py-2.5 text-[14px] font-medium text-[#F7F8FA] transition-colors hover:border-[#F7F8FA] hover:bg-[#F7F8FA] hover:text-[#0A0A0A]"
              >
                {slot.time}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
