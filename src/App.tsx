import { useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Clock,
  Download,
  MapPin,
  Menu,
  Phone,
  Plus,
  Star,
  X,
} from "lucide-react";
import {
  CLOSING_IMAGE,
  FAQS,
  GALLERY_IMAGES,
  HERO_IMAGE,
  REVIEWS,
  SERVICES,
  STATS,
  STUDIO,
  type Locale,
} from "./data/studio";
import { StudioLogo } from "./components/StudioLogo";
import { BookingSection } from "./components/BookingSection";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export default function App() {
  const [locale, setLocale] = useState<Locale>("sr");
  const [menuOpen, setMenuOpen] = useState(false);
  const [selectedServiceId, setSelectedServiceId] = useState<string>(SERVICES[0].id);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [showIosHint, setShowIosHint] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    setIsStandalone(standalone);
    setIsIos(/iphone|ipad|ipod/i.test(navigator.userAgent));

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => {
      setIsStandalone(true);
      setInstallPrompt(null);
    };
    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (installPrompt) {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setInstallPrompt(null);
      }
      return;
    }
    if (isIos) {
      setShowIosHint((prev) => !prev);
    }
  };

  const canOfferInstall = !isStandalone && (Boolean(installPrompt) || isIos);

  const jumpToBooking = (serviceId?: string) => {
    if (serviceId) setSelectedServiceId(serviceId);
    setMenuOpen(false);
    const el = document.getElementById("zakazivanje");
    el?.scrollIntoView({ behavior: "smooth" });
  };

  const navLinks = [
    { href: "#galerija", sr: "Galerija", en: "Gallery" },
    { href: "#usluge", sr: "Usluge", en: "Services" },
    { href: "#o-studiju", sr: "O studiju", en: "About" },
    { href: "#utisci", sr: "Utisci", en: "Reviews" },
    { href: "#zakazivanje", sr: "Zakazivanje", en: "Book" },
    { href: "#faq", sr: "FAQ", en: "FAQ" },
  ];

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-[#F7F8FA]">
      {/* Fixed Minimalist Navigation (Creative Space 75 style) */}
      <nav className="fixed inset-x-0 top-0 z-50 border-b border-white/[0.08] bg-[#0A0A0A]/85 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="mx-auto flex h-18 max-w-[1440px] items-center justify-between px-5 sm:h-20 sm:px-6 md:px-12 lg:px-16">
          <a href="#top" aria-label={STUDIO.name}>
            <StudioLogo />
          </a>

          <div className="hidden items-center gap-8 lg:flex">
            {navLinks.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="text-[13px] font-medium tracking-[0.04em] text-[#B7BDC8] transition-colors hover:text-[#F7F8FA]"
              >
                {item[locale]}
              </a>
            ))}
          </div>

          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setLocale((prev) => (prev === "sr" ? "en" : "sr"))}
              className="border border-white/15 px-2.5 py-1 text-[11px] font-medium uppercase tracking-[0.14em] text-[#B7BDC8] transition-colors hover:border-white/40 hover:text-[#F7F8FA]"
              aria-label="Switch language"
            >
              {locale === "sr" ? "EN" : "SR"}
            </button>

            <button
              type="button"
              onClick={() => jumpToBooking()}
              className="hidden items-center gap-2 border border-white/25 bg-white/[0.04] px-4 py-2 text-[12px] font-medium uppercase tracking-[0.14em] text-[#F7F8FA] transition-colors hover:bg-[#F7F8FA] hover:text-[#0A0A0A] sm:inline-flex"
            >
              {locale === "sr" ? "Zakaži termin" : "Book now"}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              className="flex h-10 w-10 items-center justify-center text-[#F7F8FA] lg:hidden"
              aria-label="Toggle menu"
              aria-expanded={menuOpen}
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </nav>

      {/* Mobile Fullscreen Menu */}
      {menuOpen && (
        <div className="fixed inset-0 z-40 flex flex-col justify-between overflow-y-auto bg-[#0A0A0A] px-5 pb-[max(2rem,env(safe-area-inset-bottom))] pt-24 sm:px-6 sm:pt-28 lg:hidden">
          <div className="flex flex-col border-t border-white/[0.12]">
            {navLinks.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className="flex items-center justify-between border-b border-white/[0.12] py-4 text-xl font-normal tracking-[-0.02em] text-[#F7F8FA] sm:py-5 sm:text-2xl"
              >
                <span>{item[locale]}</span>
                <ArrowUpRight className="h-5 w-5 text-[#8C93A0]" />
              </a>
            ))}
          </div>
          <div className="mt-8 space-y-3">
            <button
              type="button"
              onClick={() => jumpToBooking()}
              className="flex w-full items-center justify-center gap-3 bg-[#F7F8FA] py-4 text-[13px] font-medium uppercase tracking-[0.14em] text-[#0A0A0A]"
            >
              {locale === "sr" ? "Zakaži termin" : "Book appointment"}
              <ArrowRight className="h-4 w-4" />
            </button>
            {canOfferInstall && (
              <div>
                <button
                  type="button"
                  onClick={handleInstallClick}
                  className="flex w-full items-center justify-center gap-2.5 border border-white/20 py-3.5 text-[12px] font-medium uppercase tracking-[0.14em] text-[#F7F8FA]"
                >
                  <Download className="h-4 w-4" />
                  {locale === "sr" ? "Sačuvaj kao aplikaciju" : "Add to Home Screen"}
                </button>
                {showIosHint && (
                  <p className="mt-2 text-center text-[12px] text-[#B7BDC8]">
                    {locale === "sr"
                      ? "U Safari-ju dodirnite Share (↑) pa „Add to Home Screen”."
                      : "In Safari, tap Share (↑) then “Add to Home Screen”."}
                  </p>
                )}
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-[13px] text-[#B7BDC8]">
              <span>{STUDIO.address}</span>
              <a href={STUDIO.phoneHref} className="text-[#F7F8FA]">
                {STUDIO.phoneDisplay}
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Editorial Full-Bleed Hero (Creative Space 75 layout & rhythm) */}
      <header
        id="top"
        className="relative flex min-h-[100svh] flex-col justify-between overflow-hidden px-5 pb-10 pt-24 sm:px-6 sm:pb-12 sm:pt-28 md:px-12 lg:px-16 lg:pb-16"
      >
        <div className="absolute inset-0 z-0">
          <img
            src={HERO_IMAGE}
            alt={STUDIO.name}
            className="h-full w-full object-cover object-center grayscale contrast-110 brightness-[0.42]"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#0A0A0A]/75 via-[#0A0A0A]/35 to-[#0A0A0A]" />
        </div>

        <div className="relative z-10 mx-auto flex w-full max-w-[1360px] flex-1 flex-col justify-between">
          {/* Monumental stacked display headline */}
          <div className="pt-4 sm:pt-8 md:pt-14">
            <div className="mb-6 inline-flex items-center gap-2 border border-white/20 bg-black/40 px-3 py-1.5 text-[10px] font-medium uppercase tracking-[0.15em] text-[#F7F8FA] backdrop-blur-sm sm:mb-8 sm:gap-2.5 sm:px-3.5 sm:text-[11px] sm:tracking-[0.18em]">
              <Star className="h-3 w-3 shrink-0 fill-[#F7F8FA] text-[#F7F8FA]" />
              <span>
                {locale === "sr"
                  ? `${STUDIO.rating} Google (${STUDIO.reviewCount} recenzija) · Novi Sad`
                  : `${STUDIO.ratingEn} Google (${STUDIO.reviewCount} reviews) · Novi Sad`}
              </span>
            </div>

            <h1 className="max-w-4xl pt-2 text-[clamp(2.15rem,8.2vw,5.75rem)] font-semibold uppercase leading-[1.1] tracking-[-0.04em] text-[#F7F8FA]">
              {locale === "sr" ? (
                <>
                  MUŠKO ŠIŠANJE
                  <br />
                  FADE &amp; BRADA
                  <br />
                  STUDIO
                </>
              ) : (
                <>
                  MEN&apos;S HAIR
                  <br />
                  FADE &amp; BEARD
                  <br />
                  STUDIO
                </>
              )}
            </h1>
          </div>

          {/* Bottom row: floating light pill left + editorial intro & CTA right */}
          <div className="mt-10 flex flex-col justify-between gap-8 sm:mt-16 sm:gap-10 lg:flex-row lg:items-end">
            <a
              href="#galerija"
              className="group inline-flex w-fit items-center gap-4 rounded-xl bg-[#F7F8FA] p-2 pr-6 text-[#0A0A0A] shadow-2xl transition-transform hover:scale-[1.02]"
            >
              <img
                src={GALLERY_IMAGES[0].src}
                alt={GALLERY_IMAGES[0].altSr}
                className="h-14 w-20 rounded-lg object-cover grayscale transition-all group-hover:grayscale-0"
              />
              <span className="text-[14px] font-medium tracking-[-0.01em]">
                {locale === "sr" ? "Pogledaj studio" : "Explore studio"}
              </span>
            </a>

            <div className="max-w-xl">
              <p className="text-[17px] font-light leading-[1.6] text-[#F7F8FA]/90 md:text-[20px]">
                {locale === "sr"
                  ? "Sanja M Muški Studio u Kosančić Ivana 24 u Novom Sadu. Precizno muško šišanje, skin fade, uređivanje brade i domaćinska atmosfera — ocenjeno sa 5,0 na Google-u."
                  : "Sanja M Men's Studio at Kosančić Ivana 24 in Novi Sad. Precision haircuts, skin fades, beard grooming, and a welcoming local atmosphere — rated 5.0 on Google."}
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-8">
                <button
                  type="button"
                  onClick={() => jumpToBooking()}
                  className="editorial-cta text-[16px]"
                >
                  <span>{locale === "sr" ? "Zakaži termin" : "Book appointment"}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <a
                  href={STUDIO.phoneHref}
                  className="text-[14px] text-[#B7BDC8] transition-colors hover:text-[#F7F8FA]"
                >
                  {STUDIO.phoneDisplay}
                </a>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main>
        {/* #BehindTheScenes Horizontal Editorial Marquee */}
        <section id="galerija" className="scroll-mt-20 border-t border-white/[0.12] py-16 sm:py-20 lg:py-28">
          <div className="mx-auto mb-10 flex max-w-[1360px] flex-wrap items-end justify-between gap-6 px-5 sm:mb-12 sm:px-6 md:px-12 lg:px-16">
            <div>
              <p className="text-[12px] font-medium uppercase tracking-[0.22em] text-[#B7BDC8]">
                {locale === "sr" ? "GALERIJA ®" : "GALLERY ®"}
              </p>
              <h2 className="mt-3 text-3xl font-medium tracking-[-0.03em] text-[#F7F8FA] sm:text-5xl">
                #BehindTheScenes
              </h2>
            </div>
            <a
              href={STUDIO.instagramUrl}
              target="_blank"
              rel="noreferrer"
              className="editorial-cta"
            >
              <span>{STUDIO.instagramHandle}</span>
              <ArrowUpRight className="h-4 w-4" />
            </a>
          </div>

          <div className="overflow-hidden">
            <div className="marquee-track gap-4 px-4">
              {[...GALLERY_IMAGES, ...GALLERY_IMAGES].map((img, idx) => (
                <div
                  key={`${img.src}-${idx}`}
                  className="group relative h-[320px] w-[260px] shrink-0 overflow-hidden bg-[#141414] sm:h-[380px] sm:w-[320px]"
                >
                  <img
                    src={img.src}
                    alt={locale === "sr" ? img.altSr : img.altEn}
                    loading="lazy"
                    className="h-full w-full object-cover grayscale transition-all duration-700 group-hover:scale-105 group-hover:grayscale-0"
                  />
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* USLUGE ® — Creative Space 75 numbered hairline list */}
        <section
          id="usluge"
          className="scroll-mt-20 border-t border-white/[0.12] px-5 py-16 sm:px-6 sm:py-24 md:px-12 lg:px-16 lg:py-32"
        >
          <div className="mx-auto max-w-[1360px]">
            <div className="mb-14 flex flex-col justify-between gap-8 md:flex-row md:items-end">
              <div>
                <p className="text-[12px] font-medium uppercase tracking-[0.22em] text-[#B7BDC8]">
                  {locale === "sr" ? "USLUGE ®" : "SERVICES ®"}
                </p>
                <h2 className="mt-4 text-4xl font-medium tracking-[-0.035em] text-[#F7F8FA] sm:text-5xl lg:text-6xl">
                  {locale === "sr" ? "Sve na jednom mestu" : "Everything in one chair"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => jumpToBooking()}
                className="editorial-cta w-fit uppercase tracking-[0.12em]"
              >
                <span>{locale === "sr" ? "ZAKAŽITE TERMIN" : "BOOK APPOINTMENT"}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            <div className="border-t border-white/[0.14]">
              {SERVICES.map((service) => (
                <button
                  key={service.id}
                  type="button"
                  onClick={() => jumpToBooking(service.id)}
                  className="group grid w-full grid-cols-1 items-baseline gap-4 border-b border-white/[0.14] py-9 text-left transition-colors hover:bg-white/[0.02] md:grid-cols-12 md:gap-8 md:px-3"
                >
                  <span className="text-[13px] font-light tracking-[0.12em] text-[#8C93A0] md:col-span-1">
                    {service.number}
                  </span>
                  <div className="md:col-span-5">
                    <h3 className="text-2xl font-normal tracking-[-0.025em] text-[#F7F8FA] transition-transform duration-300 group-hover:translate-x-1.5 sm:text-3xl">
                      {service[locale].name}
                    </h3>
                    <span className="mt-2 inline-flex items-center gap-3 text-[13px] text-[#8C93A0]">
                      <span>{service.durationMin} min</span>
                      <span>·</span>
                      <span>{service.priceRange}</span>
                    </span>
                  </div>
                  <p className="text-[15px] font-light leading-relaxed text-[#B7BDC8] md:col-span-5">
                    {service[locale].description}
                  </p>
                  <span className="hidden justify-end text-[#8C93A0] transition-colors group-hover:text-[#F7F8FA] md:col-span-1 md:flex">
                    <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
                  </span>
                </button>
              ))}
            </div>

            {/* Two-column Featured Booking Cards (matching Creative Space 75 split cards) */}
            <div className="mt-16 grid grid-cols-1 gap-6 md:grid-cols-2">
              <div className="group relative flex min-h-[380px] flex-col justify-between overflow-hidden border border-white/[0.14] bg-[#111111] p-8 sm:p-10">
                <img
                  src={GALLERY_IMAGES[0].src}
                  alt={SERVICES[0][locale].name}
                  loading="lazy"
                  className="absolute inset-0 h-full w-full object-cover opacity-30 grayscale transition-all duration-700 group-hover:scale-105 group-hover:opacity-40"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0A] via-[#0A0A0A]/70 to-transparent" />
                <div className="relative z-10 flex items-center justify-between text-[12px] uppercase tracking-[0.18em] text-[#B7BDC8]">
                  <span>{locale === "sr" ? "NAJTRAŽENIJE" : "MOST POPULAR"}</span>
                  <span>30–40 min</span>
                </div>
                <div className="relative z-10 mt-20">
                  <h3 className="text-3xl font-medium tracking-[-0.03em] text-[#F7F8FA]">
                    {locale === "sr" ? "Muško šišanje & Fade" : "Men's Cut & Fade"}
                  </h3>
                  <p className="mt-3 max-w-md text-[15px] font-light text-[#B7BDC8]">
                    {locale === "sr"
                      ? "Klasično šišanje ili precizan skin fade sa pranjem i stilizovanjem. Orijentaciono 1.000–1.600 RSD."
                      : "Classic scissor cut or sharp skin fade with wash and styling. Typically 1,000–1,600 RSD."}
                  </p>
                  <button
                    type="button"
                    onClick={() => jumpToBooking("fade-skin-fade")}
                    className="editorial-cta mt-6"
                  >
                    <span>{locale === "sr" ? "Rezerviši termin" : "Book this service"}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="group relative flex min-h-[380px] flex-col justify-between overflow-hidden border border-white/[0.14] bg-[#111111] p-8 sm:p-10">
                <img
                  src={GALLERY_IMAGES[2].src}
                  alt={SERVICES[2][locale].name}
                  loading="lazy"
                  className="absolute inset-0 h-full w-full object-cover opacity-30 grayscale transition-all duration-700 group-hover:scale-105 group-hover:opacity-40"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0A] via-[#0A0A0A]/70 to-transparent" />
                <div className="relative z-10 flex items-center justify-between text-[12px] uppercase tracking-[0.18em] text-[#B7BDC8]">
                  <span>{locale === "sr" ? "KOMPLETAN TRETMAN" : "FULL GROOMING"}</span>
                  <span>50 min</span>
                </div>
                <div className="relative z-10 mt-20">
                  <h3 className="text-3xl font-medium tracking-[-0.03em] text-[#F7F8FA]">
                    {locale === "sr" ? "Šišanje + Uređivanje brade" : "Haircut + Beard"}
                  </h3>
                  <p className="mt-3 max-w-md text-[15px] font-light text-[#B7BDC8]">
                    {locale === "sr"
                      ? "Sve u jednom terminu — šišanje, oblikovanje brade, čiste konture i završna nega. Orijentaciono 1.600–2.000 RSD."
                      : "All in one visit — tailored haircut, beard shaping, clean line-up, and finishing care. Typically 1,600–2,000 RSD."}
                  </p>
                  <button
                    type="button"
                    onClick={() => jumpToBooking("sisanje-i-brada")}
                    className="editorial-cta mt-6"
                  >
                    <span>{locale === "sr" ? "Rezerviši termin" : "Book this service"}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* O STUDIJU ® — Monumental Editorial Stat Blocks */}
        <section
          id="o-studiju"
          className="scroll-mt-20 border-t border-white/[0.12] px-5 py-16 sm:px-6 sm:py-24 md:px-12 lg:px-16 lg:py-32"
        >
          <div className="mx-auto max-w-[1360px]">
            <p className="text-[12px] font-medium uppercase tracking-[0.22em] text-[#B7BDC8]">
              {locale === "sr" ? "O STUDIJU ®" : "ABOUT THE STUDIO ®"}
            </p>
            <h2 className="mt-4 max-w-3xl text-4xl font-medium tracking-[-0.035em] text-[#F7F8FA] sm:text-5xl lg:text-6xl">
              {locale === "sr"
                ? "Precizan zanat. Domaćinska atmosfera."
                : "Sharp craft. Welcoming atmosphere."}
            </h2>

            <div className="mt-16 grid grid-cols-1 border-t border-white/[0.14] md:grid-cols-2">
              {STATS.map((stat, idx) => (
                <div
                  key={stat.valueSr}
                  className={`border-b border-white/[0.14] py-12 ${
                    idx % 2 === 0 ? "md:border-r md:pr-12" : "md:pl-12"
                  }`}
                >
                  <div className="text-4xl font-medium tracking-[-0.04em] text-[#F7F8FA] sm:text-6xl">
                    {locale === "sr" ? stat.valueSr : stat.valueEn}
                  </div>
                  <div className="mt-5 text-[18px] font-medium text-[#F7F8FA]">
                    {locale === "sr" ? stat.titleSr : stat.titleEn}
                  </div>
                  <p className="mt-2.5 max-w-md text-[15px] font-light leading-relaxed text-[#B7BDC8]">
                    {locale === "sr" ? stat.descSr : stat.descEn}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* REKLI SU O NAMA ® — Real Google Reviews */}
        <section
          id="utisci"
          className="scroll-mt-20 border-t border-white/[0.12] px-5 py-16 sm:px-6 sm:py-24 md:px-12 lg:px-16 lg:py-32"
        >
          <div className="mx-auto max-w-[1360px]">
            <div className="mb-14 flex flex-col justify-between gap-6 md:flex-row md:items-end">
              <div>
                <p className="text-[12px] font-medium uppercase tracking-[0.22em] text-[#B7BDC8]">
                  {locale === "sr" ? "UTISCI ®" : "TESTIMONIALS ®"}
                </p>
                <h2 className="mt-4 text-4xl font-medium tracking-[-0.035em] text-[#F7F8FA] sm:text-5xl lg:text-6xl">
                  {locale === "sr" ? "Rekli su o nama" : "What clients say"}
                </h2>
              </div>
              <a
                href={STUDIO.mapsUrl}
                target="_blank"
                rel="noreferrer"
                className="editorial-cta w-fit"
              >
                <span>
                  {locale === "sr"
                    ? `Svih ${STUDIO.reviewCount} Google recenzija`
                    : `All ${STUDIO.reviewCount} Google reviews`}
                </span>
                <ArrowUpRight className="h-4 w-4" />
              </a>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {REVIEWS.map((review) => (
                <article
                  key={review.author}
                  className="flex flex-col justify-between border border-white/[0.12] bg-[#111111] p-7"
                >
                  <p className="text-[16px] font-light leading-[1.65] text-[#F7F8FA]">
                    „{review.text}”
                  </p>
                  <div className="mt-8 border-t border-white/[0.1] pt-4">
                    <div className="text-[15px] font-medium text-[#F7F8FA]">{review.author}</div>
                    <div className="mt-1 text-[12px] tracking-[0.08em] text-[#8C93A0]">
                      {review.meta}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ZAKAZIVANJE ® — Cal.com / Built-in Interactive Scheduler */}
        <BookingSection
          locale={locale}
          selectedServiceId={selectedServiceId}
          onSelectService={setSelectedServiceId}
        />

        {/* FAQ ® */}
        <section
          id="faq"
          className="scroll-mt-20 border-t border-white/[0.12] px-5 py-16 sm:px-6 sm:py-24 md:px-12 lg:px-16 lg:py-32"
        >
          <div className="mx-auto grid max-w-[1360px] grid-cols-1 gap-12 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <p className="text-[12px] font-medium uppercase tracking-[0.22em] text-[#B7BDC8]">
                FAQ ®
              </p>
              <h2 className="mt-4 text-4xl font-medium tracking-[-0.035em] text-[#F7F8FA] sm:text-5xl">
                {locale === "sr" ? "Često postavljana pitanja" : "Frequently asked questions"}
              </h2>
            </div>

            <div className="border-t border-white/[0.14] lg:col-span-8">
              {FAQS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.sr.q} className="border-b border-white/[0.14]">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="flex w-full items-center justify-between gap-6 py-7 text-left"
                    >
                      <span className="text-lg font-normal text-[#F7F8FA] sm:text-xl">
                        {item[locale].q}
                      </span>
                      <Plus
                        className={`h-5 w-5 shrink-0 text-[#B7BDC8] transition-transform duration-300 ${
                          isOpen ? "rotate-45 text-[#F7F8FA]" : ""
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <p className="pb-7 pr-8 text-[15px] font-light leading-relaxed text-[#B7BDC8]">
                        {item[locale].a}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Location & Hours */}
        <section className="border-t border-white/[0.12] px-5 py-16 sm:px-6 sm:py-24 md:px-12 lg:px-16">
          <div className="mx-auto grid max-w-[1360px] grid-cols-1 gap-10 lg:grid-cols-12">
            <div className="flex flex-col justify-between lg:col-span-5">
              <div>
                <p className="text-[12px] font-medium uppercase tracking-[0.22em] text-[#B7BDC8]">
                  {locale === "sr" ? "LOKACIJA & KONTAKT ®" : "LOCATION & CONTACT ®"}
                </p>
                <h2 className="mt-4 text-4xl font-medium tracking-[-0.035em] text-[#F7F8FA]">
                  Kosančić Ivana 24
                </h2>
                <p className="mt-3 text-[15px] font-light text-[#B7BDC8]">
                  {STUDIO.neighborhood}
                </p>
              </div>

              <div className="mt-10 space-y-6 border-t border-white/[0.14] pt-8">
                <div className="flex items-start gap-4">
                  <Clock className="mt-1 h-4 w-4 shrink-0 text-[#8C93A0]" />
                  <div className="w-full space-y-2 text-[14px]">
                    {STUDIO.hours.map((row) => (
                      <div key={row.daySr} className="flex justify-between gap-4">
                        <span className="text-[#B7BDC8]">
                          {locale === "sr" ? row.daySr : row.dayEn}
                        </span>
                        <span className="font-medium text-[#F7F8FA]">
                          {locale === "en" && row.timeEn ? row.timeEn : row.time}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-4 text-[14px]">
                  <Phone className="h-4 w-4 shrink-0 text-[#8C93A0]" />
                  <a
                    href={STUDIO.phoneHref}
                    className="font-medium text-[#F7F8FA] hover:underline"
                  >
                    {STUDIO.phoneDisplay}
                  </a>
                </div>

                <div className="flex items-center gap-4 text-[14px]">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-4 w-4 shrink-0 text-[#8C93A0]"
                    aria-hidden="true"
                  >
                    <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                    <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
                  </svg>
                  <a
                    href={STUDIO.instagramUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-[#F7F8FA] hover:underline"
                  >
                    {STUDIO.instagramHandle}
                  </a>
                </div>

                <div className="pt-2">
                  <a
                    href={STUDIO.mapsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="editorial-cta"
                  >
                    <MapPin className="h-4 w-4" />
                    <span>{locale === "sr" ? "Otvori u Google Mapama" : "Open in Google Maps"}</span>
                    <ArrowUpRight className="h-4 w-4" />
                  </a>
                </div>
              </div>
            </div>

            <div className="min-h-[300px] overflow-hidden border border-white/[0.14] bg-[#111111] sm:min-h-[380px] lg:col-span-7">
              <iframe
                title="Sanja M Muški Studio — Google Maps"
                src={STUDIO.mapsEmbedUrl}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                className="h-full min-h-[300px] w-full grayscale invert-[0.9] contrast-[1.08] sm:min-h-[380px]"
              />
            </div>
          </div>
        </section>

        {/* Full-bleed Closing Banner (Creative Space 75 "Vidimo se u studiju.") */}
        <section className="relative overflow-hidden border-t border-white/[0.12] px-5 py-20 sm:px-6 sm:py-28 md:px-12 lg:px-16 lg:py-40">
          <img
            src={CLOSING_IMAGE}
            alt=""
            loading="lazy"
            className="absolute inset-0 h-full w-full object-cover grayscale brightness-[0.3]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0A] via-[#0A0A0A]/50 to-[#0A0A0A]/70" />
          <div className="relative z-10 mx-auto max-w-[1360px]">
            <h2 className="max-w-3xl text-4xl font-medium tracking-[-0.04em] text-[#F7F8FA] sm:text-7xl">
              {locale === "sr" ? "Vidimo se u studiju." : "See you at the studio."}
            </h2>
            <p className="mt-6 max-w-lg text-[17px] font-light leading-relaxed text-[#B7BDC8]">
              {locale === "sr"
                ? "Od klasičnog šišanja do besprekornog fade-a i sređene brade — svratite u Kosančić Ivana 24 i izađite sa frizurom koja stoji kako treba."
                : "From classic cuts to clean fades and sharp beards — drop by Kosančić Ivana 24 and walk out looking your best."}
            </p>
            <div className="mt-10">
              <button
                type="button"
                onClick={() => jumpToBooking()}
                className="editorial-cta text-[17px]"
              >
                <span>{locale === "sr" ? "Zakaži termin" : "Book appointment"}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Minimalist Footer */}
      <footer className="border-t border-white/[0.12] px-5 py-12 pb-[max(3rem,env(safe-area-inset-bottom))] sm:px-6 md:px-12 lg:px-16">
        <div className="mx-auto flex max-w-[1360px] flex-col items-start justify-between gap-8 md:flex-row md:items-center">
          <StudioLogo />
          <div className="flex flex-wrap items-center gap-x-8 gap-y-3 text-[13px] text-[#8C93A0]">
            <span>{STUDIO.address}</span>
            <a href={STUDIO.phoneHref} className="hover:text-[#F7F8FA]">
              {STUDIO.phoneDisplay}
            </a>
            <a
              href={STUDIO.instagramUrl}
              target="_blank"
              rel="noreferrer"
              className="hover:text-[#F7F8FA]"
            >
              Instagram
            </a>
            <a
              href={STUDIO.mapsUrl}
              target="_blank"
              rel="noreferrer"
              className="hover:text-[#F7F8FA]"
            >
              Google Maps
            </a>
            {canOfferInstall && (
              <button
                type="button"
                onClick={handleInstallClick}
                className="inline-flex items-center gap-1.5 text-[#F7F8FA] underline-offset-4 hover:underline"
              >
                <Download className="h-3.5 w-3.5" />
                {locale === "sr" ? "Instaliraj aplikaciju" : "Install app"}
              </button>
            )}
          </div>
          <p className="text-[12px] text-[#767D89]">
            © {new Date().getFullYear()} {STUDIO.name}
          </p>
        </div>
        {showIosHint && (
          <p className="mx-auto mt-4 max-w-[1360px] text-[12px] text-[#B7BDC8]">
            {locale === "sr"
              ? "iPhone / Safari: dodirnite Share (↑) u donjoj traci pa izaberite „Add to Home Screen”."
              : "iPhone / Safari: tap Share (↑) in the bottom bar, then choose “Add to Home Screen”."}
          </p>
        )}
      </footer>
    </div>
  );
}
