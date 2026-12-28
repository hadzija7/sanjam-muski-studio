import { useMemo, useState } from "react";
import { ArrowRight, Check, Clock, Download, MessageCircle, Phone, UserRound } from "lucide-react";
import { PUBLIC_BARBERS } from "../data/barbers";
import { SERVICES, STUDIO, type Locale, type ServiceItem } from "../data/studio";
import { ANY_BARBER, AnyBarberScheduler, BarberPicker, CalEmbedPanel } from "./CalBooking";

interface BookingRecord {
  id: string;
  serviceId: string;
  dateIso: string;
  time: string;
  name: string;
  phone: string;
  note: string;
}

const STORAGE_KEY = "sanjam_studio_bookings_v1";

function loadBookings(): BookingRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveBookings(items: BookingRecord[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}

function getNextOpenDays(count: number): Date[] {
  const days: Date[] = [];
  const cursor = new Date();
  cursor.setHours(12, 0, 0, 0);

  // If it's past closing time today, start from tomorrow
  const now = new Date();
  const isSat = now.getDay() === 6;
  if ((isSat && now.getHours() >= 13) || (!isSat && now.getHours() >= 18)) {
    cursor.setDate(cursor.getDate() + 1);
  }

  while (days.length < count) {
    if (cursor.getDay() !== 0) {
      days.push(new Date(cursor));
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
}

function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getTimeSlotsForDate(date: Date): string[] {
  const isSat = date.getDay() === 6;
  const endHour = isSat ? 14 : 19;
  const slots: string[] = [];
  for (let h = 9; h < endHour; h++) {
    slots.push(`${String(h).padStart(2, "0")}:00`);
    slots.push(`${String(h).padStart(2, "0")}:30`);
  }
  return slots;
}

function formatDayLabel(date: Date, locale: Locale): { weekday: string; dayNum: string; month: string } {
  const loc = locale === "sr" ? "sr-Latn-RS" : "en-US";
  const weekday = date.toLocaleDateString(loc, { weekday: "short" });
  const dayNum = String(date.getDate());
  const month = date.toLocaleDateString(loc, { month: "short" });
  return { weekday, dayNum, month };
}

function downloadIcs(booking: BookingRecord, service: ServiceItem, locale: Locale) {
  const [y, m, d] = booking.dateIso.split("-").map(Number);
  const [hh, mm] = booking.time.split(":").map(Number);
  const start = new Date(y, m - 1, d, hh, mm, 0);
  const end = new Date(start.getTime() + service.durationMin * 60_000);

  const fmt = (dt: Date) =>
    `${dt.getFullYear()}${String(dt.getMonth() + 1).padStart(2, "0")}${String(dt.getDate()).padStart(2, "0")}T${String(dt.getHours()).padStart(2, "0")}${String(dt.getMinutes()).padStart(2, "0")}00`;

  const title = `${STUDIO.name} — ${service[locale].name}`;
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Sanja M Muski Studio//Booking//SR",
    "BEGIN:VEVENT",
    `UID:${booking.id}@sanjammuskistudio`,
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:${title}`,
    `LOCATION:${STUDIO.address}`,
    `DESCRIPTION:${booking.name} (${booking.phone})${booking.note ? ` — ${booking.note}` : ""}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `sanja-m-termin-${booking.dateIso}-${booking.time.replace(":", "")}.ics`;
  a.click();
  URL.revokeObjectURL(url);
}

interface BookingSectionProps {
  locale: Locale;
  selectedServiceId: string;
  onSelectService: (serviceId: string) => void;
}

export function BookingSection({
  locale,
  selectedServiceId,
  onSelectService,
}: BookingSectionProps) {
  const openDays = useMemo(() => getNextOpenDays(10), []);
  const [selectedDateIso, setSelectedDateIso] = useState<string>(() => toIsoDate(openDays[0]));
  const [selectedTime, setSelectedTime] = useState<string>("10:00");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [bookings, setBookings] = useState<BookingRecord[]>(() => loadBookings());
  const [confirmed, setConfirmed] = useState<BookingRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const hasBarberChoice = PUBLIC_BARBERS.length > 1;
  const [barberId, setBarberId] = useState<string>(() => (hasBarberChoice ? "" : (PUBLIC_BARBERS[0]?.id ?? "")));

  const selectedService =
    SERVICES.find((s) => s.id === selectedServiceId) ?? SERVICES[0];

  const selectedDate =
    openDays.find((d) => toIsoDate(d) === selectedDateIso) ?? openDays[0];

  const timeSlots = useMemo(() => getTimeSlotsForDate(selectedDate), [selectedDate]);

  const takenSlots = useMemo(() => {
    return new Set(
      bookings
        .filter((b) => b.dateIso === selectedDateIso)
        .map((b) => b.time),
    );
  }, [bookings, selectedDateIso]);

  const handleDateChange = (iso: string) => {
    setSelectedDateIso(iso);
    const nextDate = openDays.find((d) => toIsoDate(d) === iso) ?? openDays[0];
    const slots = getTimeSlotsForDate(nextDate);
    if (!slots.includes(selectedTime)) {
      setSelectedTime(slots[0] ?? "09:00");
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim() || !phone.trim()) {
      setError(
        locale === "sr"
          ? "Unesite ime i broj telefona da biste zakazali termin."
          : "Please enter your name and phone number to confirm.",
      );
      return;
    }
    if (takenSlots.has(selectedTime)) {
      setError(
        locale === "sr"
          ? "Izabrani termin je već rezervisan. Molimo izaberite drugo vreme."
          : "That slot is already taken. Please select another time.",
      );
      return;
    }

    const record: BookingRecord = {
      id: `sm-${Date.now()}`,
      serviceId: selectedService.id,
      dateIso: selectedDateIso,
      time: selectedTime,
      name: name.trim(),
      phone: phone.trim(),
      note: note.trim(),
    };
    const next = [record, ...bookings];
    setBookings(next);
    saveBookings(next);
    setConfirmed(record);
    setName("");
    setPhone("");
    setNote("");
  };

  const hasCal = PUBLIC_BARBERS.length > 0;
  const selectedBarber = PUBLIC_BARBERS.find((b) => b.id === barberId);
  const step = (n: number, sr: string, en: string) =>
    `${String(n + (hasBarberChoice ? 1 : 0)).padStart(2, "0")} · ${locale === "sr" ? sr : en}`;

  const whatsappText = confirmed
    ? encodeURIComponent(
        locale === "sr"
          ? `Zdravo! Zakazao sam termin u Sanja M Muški Studio:\nUsluga: ${selectedService.sr.name}\nDatum: ${confirmed.dateIso} u ${confirmed.time}\nIme: ${confirmed.name} (${confirmed.phone})${confirmed.note ? `\nNapomena: ${confirmed.note}` : ""}`
          : `Hi! I booked an appointment at Sanja M Muški Studio:\nService: ${selectedService.en.name}\nDate: ${confirmed.dateIso} at ${confirmed.time}\nName: ${confirmed.name} (${confirmed.phone})`,
      )
    : "";

  return (
    <section
      id="zakazivanje"
      className="scroll-mt-20 border-t border-white/[0.12] px-5 py-16 sm:px-6 sm:py-24 md:px-12 lg:px-16 lg:py-32"
    >
      <div className="mx-auto max-w-[1360px]">
        <div className="mb-14 flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
          <div>
            <p className="text-[12px] font-medium uppercase tracking-[0.22em] text-[#B7BDC8]">
              {locale === "sr" ? "ZAKAZIVANJE ®" : "BOOKING ®"}
            </p>
            <h2 className="mt-4 text-4xl font-medium tracking-[-0.035em] text-[#F7F8FA] sm:text-5xl lg:text-6xl">
              {locale === "sr" ? "Zakažite svoj termin" : "Book your appointment"}
            </h2>
          </div>
          <p className="max-w-md text-[15px] leading-relaxed text-[#B7BDC8]">
            {locale === "sr"
              ? hasBarberChoice
                ? "Izaberite frizera, uslugu i slobodan termin. Ako vam je svejedno, izaberite „Bilo koji slobodan” i dodelićemo vam frizera koji je slobodan u to vreme."
                : "Izaberite uslugu, dan i slobodan termin. Bez čekanja u salonu — potvrdu možete sačuvati u kalendar ili poslati direktno na WhatsApp."
              : hasBarberChoice
                ? "Choose your barber, service and an open time. No preference? Pick “Any available” and we'll match you with whoever is free."
                : "Choose your service, day, and open time slot. Zero waiting at the studio — add it straight to your calendar or confirm via WhatsApp."}
          </p>
        </div>

        {hasBarberChoice && (
          <BarberPicker
            barbers={PUBLIC_BARBERS}
            value={barberId}
            onChange={setBarberId}
            locale={locale}
            label={locale === "sr" ? "01 · Izaberite frizera" : "01 · Choose your barber"}
          />
        )}

        {/* Service selector pills */}
        <div className="mb-10">
          <label
            htmlFor="booking-service-select"
            className="mb-3 block text-[11px] font-medium uppercase tracking-[0.2em] text-[#8C93A0]"
          >
            {step(1, "Izaberite uslugu", "Select service")}
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {SERVICES.map((service) => {
              const active = service.id === selectedService.id;
              return (
                <button
                  key={service.id}
                  type="button"
                  onClick={() => {
                    onSelectService(service.id);
                    setConfirmed(null);
                  }}
                  className={`group flex items-start justify-between gap-4 border p-5 text-left transition-all ${
                    active
                      ? "border-[#F7F8FA] bg-white/[0.06]"
                      : "border-white/[0.12] bg-[#111111] hover:border-white/30"
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2.5">
                      <span className="text-[11px] font-medium tracking-[0.15em] text-[#8C93A0]">
                        {service.number}
                      </span>
                      <span className="text-[16px] font-medium text-[#F7F8FA]">
                        {service[locale].name}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center gap-3 text-[13px] text-[#B7BDC8]">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-[#8C93A0]" />
                        {service.durationMin} min
                      </span>
                      <span className="text-white/25">·</span>
                      <span>{service.priceRange}</span>
                    </div>
                  </div>
                  <span
                    className={`mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                      active
                        ? "border-[#F7F8FA] bg-[#F7F8FA] text-[#0A0A0A]"
                        : "border-white/25 text-transparent"
                    }`}
                  >
                    <Check className="h-3 w-3" />
                  </span>
                </button>
              );
            })}
          </div>
          {/* Hidden/accessible select kept synced for assistive tools & Website Assistant */}
          <select
            id="booking-service-select"
            name="service"
            aria-label={locale === "sr" ? "Usluga" : "Service"}
            value={selectedService.id}
            onChange={(e) => onSelectService(e.target.value)}
            className="sr-only"
          >
            {SERVICES.map((s) => (
              <option key={s.id} value={s.id}>
                {s[locale].name}
              </option>
            ))}
          </select>
        </div>

        {/* Live Cal.com booking when VITE_CAL_BARBERS / VITE_CAL_USERNAME is configured */}
        {hasCal ? (
          barberId === ANY_BARBER ? (
            <AnyBarberScheduler
              barbers={PUBLIC_BARBERS}
              service={selectedService}
              locale={locale}
              label={step(2, "Izaberite dan i vreme", "Pick date & time")}
            />
          ) : selectedBarber ? (
            <CalEmbedPanel
              username={selectedBarber.calUsername}
              service={selectedService}
              locale={locale}
              barberName={selectedBarber.name || undefined}
            />
          ) : (
            <div className="flex items-center gap-4 border border-dashed border-white/[0.18] bg-[#111111] px-5 py-8 text-[14px] text-[#B7BDC8] sm:px-8">
              <UserRound className="h-5 w-5 shrink-0 text-[#8C93A0]" />
              {locale === "sr"
                ? "Izaberite frizera iznad da biste videli slobodne termine."
                : "Choose a barber above to see available times."}
            </div>
          )
        ) : (
          /* Built-in editorial scheduler (Cal.com free-tier compatible) */
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Left: Date & Time picker */}
            <div className="border border-white/[0.12] bg-[#111111] p-5 sm:p-8 lg:col-span-7">
              <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#8C93A0]">
                {locale === "sr" ? "02 · Izaberite dan i vreme" : "02 · Pick date & time"}
              </p>

              {/* Day strip */}
              <div className="no-scrollbar mt-5 flex snap-x gap-2 overflow-x-auto pb-1 sm:grid sm:grid-cols-5 sm:overflow-visible sm:pb-0">
                {openDays.map((day) => {
                  const iso = toIsoDate(day);
                  const active = iso === selectedDateIso;
                  const { weekday, dayNum, month } = formatDayLabel(day, locale);
                  return (
                    <button
                      key={iso}
                      type="button"
                      onClick={() => handleDateChange(iso)}
                      className={`flex min-w-[66px] shrink-0 snap-start flex-col items-center border px-2 py-3 transition-colors sm:min-w-0 ${
                        active
                          ? "border-[#F7F8FA] bg-[#F7F8FA] text-[#0A0A0A]"
                          : "border-white/[0.12] bg-[#0A0A0A] text-[#F7F8FA] hover:border-white/30"
                      }`}
                    >
                      <span
                        className={`text-[10px] uppercase tracking-[0.12em] ${
                          active ? "text-[#0A0A0A]/70" : "text-[#8C93A0]"
                        }`}
                      >
                        {weekday}
                      </span>
                      <span className="mt-1 text-lg font-semibold leading-none">{dayNum}</span>
                      <span
                        className={`mt-1 text-[10px] ${
                          active ? "text-[#0A0A0A]/70" : "text-[#8C93A0]"
                        }`}
                      >
                        {month}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Time slots */}
              <div className="mt-7 sm:mt-8">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#8C93A0]">
                  <span>
                    {locale === "sr"
                      ? `Slobodni termini (${selectedDate.getDay() === 6 ? "Subota 09:00–14:00" : "Radni dan 09:00–19:00"})`
                      : `Available times (${selectedDate.getDay() === 6 ? "Saturday 09:00–14:00" : "Weekday 09:00–19:00"})`}
                  </span>
                  <span>Europe/Belgrade</span>
                </div>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {timeSlots.map((slot) => {
                    const taken = takenSlots.has(slot);
                    const active = selectedTime === slot && !taken;
                    return (
                      <button
                        key={slot}
                        type="button"
                        disabled={taken}
                        onClick={() => setSelectedTime(slot)}
                        className={`border py-2.5 text-[13px] font-medium transition-colors ${
                          taken
                            ? "cursor-not-allowed border-white/[0.06] bg-white/[0.02] text-white/25 line-through"
                            : active
                              ? "border-[#F7F8FA] bg-[#F7F8FA] text-[#0A0A0A]"
                              : "border-white/[0.12] bg-[#0A0A0A] text-[#F7F8FA] hover:border-white/35"
                        }`}
                      >
                        {slot}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right: Client details & confirmation */}
            <div className="flex flex-col justify-between border border-white/[0.12] bg-[#111111] p-5 sm:p-8 lg:col-span-5">
              {confirmed ? (
                <div>
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-white/[0.08] text-[#F7F8FA]">
                    <Check className="h-5 w-5" />
                  </div>
                  <h3 className="mt-5 text-2xl font-medium tracking-[-0.02em] text-[#F7F8FA]">
                    {locale === "sr" ? "Termin je zabeležen" : "Appointment reserved"}
                  </h3>
                  <p className="mt-2 text-[14px] leading-relaxed text-[#B7BDC8]">
                    {locale === "sr"
                      ? "Sačuvajte termin u kalendar ili pošaljite brzu potvrdu studiju na WhatsApp."
                      : "Save the appointment to your calendar or send a quick confirmation on WhatsApp."}
                  </p>

                  <dl className="mt-6 space-y-3 border-y border-white/[0.12] py-5 text-[14px]">
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#8C93A0]">{locale === "sr" ? "Usluga" : "Service"}</dt>
                      <dd className="font-medium text-[#F7F8FA]">{selectedService[locale].name}</dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#8C93A0]">{locale === "sr" ? "Datum i vreme" : "Date & time"}</dt>
                      <dd className="font-medium text-[#F7F8FA]">
                        {confirmed.dateIso} · {confirmed.time}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#8C93A0]">{locale === "sr" ? "Klijent" : "Client"}</dt>
                      <dd className="font-medium text-[#F7F8FA]">{confirmed.name}</dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#8C93A0]">{locale === "sr" ? "Lokacija" : "Location"}</dt>
                      <dd className="text-right font-medium text-[#F7F8FA]">{STUDIO.address}</dd>
                    </div>
                  </dl>

                  <div className="mt-6 flex flex-col gap-3">
                    <a
                      href={`${STUDIO.whatsappHref}?text=${whatsappText}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center justify-center gap-2.5 bg-[#F7F8FA] px-5 py-3.5 text-[14px] font-medium text-[#0A0A0A] transition-opacity hover:opacity-90"
                    >
                      <MessageCircle className="h-4 w-4" />
                      {locale === "sr" ? "Potvrdi putem WhatsApp-a" : "Confirm via WhatsApp"}
                    </a>
                    <button
                      type="button"
                      onClick={() => downloadIcs(confirmed, selectedService, locale)}
                      className="inline-flex items-center justify-center gap-2.5 border border-white/20 px-5 py-3 text-[14px] font-medium text-[#F7F8FA] transition-colors hover:border-white/50"
                    >
                      <Download className="h-4 w-4" />
                      {locale === "sr" ? "Dodaj u kalendar (.ics)" : "Add to calendar (.ics)"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmed(null)}
                      className="mt-1 text-center text-[13px] text-[#8C93A0] hover:text-[#F7F8FA]"
                    >
                      {locale === "sr" ? "Zakaži još jedan termin" : "Book another appointment"}
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="flex h-full flex-col justify-between">
                  <div>
                    <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#8C93A0]">
                      {locale === "sr" ? "03 · Vaši podaci" : "03 · Your details"}
                    </p>

                    <div className="mt-4 flex items-center justify-between border border-white/[0.1] bg-[#0A0A0A] px-4 py-3 text-[13px]">
                      <span className="text-[#B7BDC8]">{selectedService[locale].name}</span>
                      <span className="font-medium text-[#F7F8FA]">
                        {selectedDateIso} · {selectedTime}
                      </span>
                    </div>

                    <div className="mt-5 space-y-4">
                      <div>
                        <label
                          htmlFor="client-name"
                          className="mb-1.5 block text-[12px] uppercase tracking-[0.14em] text-[#B7BDC8]"
                        >
                          {locale === "sr" ? "Ime i prezime" : "Full name"}
                        </label>
                        <input
                          id="client-name"
                          name="name"
                          type="text"
                          required
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder={locale === "sr" ? "Marko Petrović" : "Alex Novak"}
                          className="w-full border border-white/[0.16] bg-[#0A0A0A] px-4 py-3 text-[16px] text-[#F7F8FA] placeholder:text-white/25 focus:border-[#F7F8FA] focus:outline-none sm:text-[15px]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="client-phone"
                          className="mb-1.5 block text-[12px] uppercase tracking-[0.14em] text-[#B7BDC8]"
                        >
                          {locale === "sr" ? "Broj telefona" : "Phone number"}
                        </label>
                        <input
                          id="client-phone"
                          name="phone"
                          type="tel"
                          required
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="+381 6..."
                          className="w-full border border-white/[0.16] bg-[#0A0A0A] px-4 py-3 text-[16px] text-[#F7F8FA] placeholder:text-white/25 focus:border-[#F7F8FA] focus:outline-none sm:text-[15px]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="client-note"
                          className="mb-1.5 block text-[12px] uppercase tracking-[0.14em] text-[#B7BDC8]"
                        >
                          {locale === "sr" ? "Napomena (opciono)" : "Notes (optional)"}
                        </label>
                        <input
                          id="client-note"
                          name="note"
                          type="text"
                          value={note}
                          onChange={(e) => setNote(e.target.value)}
                          placeholder={
                            locale === "sr"
                              ? "npr. skin fade, dečije šišanje..."
                              : "e.g. skin fade, scissor trim..."
                          }
                          className="w-full border border-white/[0.16] bg-[#0A0A0A] px-4 py-3 text-[16px] text-[#F7F8FA] placeholder:text-white/25 focus:border-[#F7F8FA] focus:outline-none sm:text-[15px]"
                        />
                      </div>
                    </div>

                    {error && (
                      <p className="mt-4 text-[13px] text-red-400" role="alert">
                        {error}
                      </p>
                    )}
                  </div>

                  <div className="mt-7 space-y-3">
                    <button
                      type="submit"
                      className="flex w-full items-center justify-center gap-3 bg-[#F7F8FA] px-6 py-4 text-[14px] font-medium uppercase tracking-[0.12em] text-[#0A0A0A] transition-opacity hover:opacity-90"
                    >
                      {locale === "sr" ? "Potvrdi termin" : "Confirm booking"}
                      <ArrowRight className="h-4 w-4" />
                    </button>
                    <a
                      href={STUDIO.phoneHref}
                      className="flex w-full items-center justify-center gap-2 border border-white/[0.14] px-5 py-3 text-[13px] text-[#B7BDC8] transition-colors hover:border-white/35 hover:text-[#F7F8FA]"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      {locale === "sr"
                        ? `Ili pozovite direktno: ${STUDIO.phoneDisplay}`
                        : `Or call directly: ${STUDIO.phoneDisplay}`}
                    </a>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
