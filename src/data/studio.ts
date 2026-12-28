export type Locale = "sr" | "en";

export interface ServiceItem {
  id: string;
  number: string;
  durationMin: number;
  priceRange: string;
  calSlug: string;
  sr: {
    name: string;
    description: string;
  };
  en: {
    name: string;
    description: string;
  };
}

export interface ReviewItem {
  author: string;
  rating: number;
  meta: string;
  text: string;
}

export interface FaqItem {
  sr: { q: string; a: string };
  en: { q: string; a: string };
}

export const STUDIO = {
  name: "Sanja M Muški Studio",
  shortName: "Sanja M",
  taglineSr: "Muški frizerski studio · Novi Sad",
  taglineEn: "Men's Hair Studio · Novi Sad",
  address: "Kosančić Ivana 24, 21000 Novi Sad",
  neighborhood: "Rotkvarija / Centar, Novi Sad",
  phoneDisplay: "+381 62 419 722",
  phoneHref: "tel:+38162419722",
  whatsappHref: "https://wa.me/38162419722",
  viberHref: "viber://chat?number=%2B38162419722",
  instagramHandle: "@sanjammuskistudio",
  instagramUrl: "https://www.instagram.com/sanjammuskistudio/",
  mapsUrl: "https://maps.app.goo.gl/xfSPANLiEn6698kJ8",
  mapsEmbedUrl:
    "https://www.google.com/maps?q=Sanja+M+Mu%C5%A1ki+Studio,+Kosan%C4%8Di%C4%87+Ivana+24,+Novi+Sad&output=embed",
  rating: "5,0",
  ratingEn: "5.0",
  reviewCount: 174,
  /**
   * Set VITE_CAL_USERNAME (e.g. "sanjammuskistudio") in Vercel env vars to
   * switch the booking panel directly to live Cal.com (free forever for
   * individuals — unlimited bookings, Google Calendar sync & instant email
   * confirmations). When unset, the built-in interactive scheduler runs.
   */
  calUsername: (import.meta.env?.VITE_CAL_USERNAME as string | undefined)?.trim() || "",
  hours: [
    { daySr: "Ponedeljak – Petak", dayEn: "Monday – Friday", time: "09:00 – 19:00" },
    { daySr: "Subota", dayEn: "Saturday", time: "09:00 – 14:00" },
    { daySr: "Nedelja", dayEn: "Sunday", time: "Zatvoreno", timeEn: "Closed" },
  ],
};

export const HERO_IMAGE =
  "https://images.unsplash.com/photo-1585747860715-2ba37e788b70?auto=format&fit=crop&w=1800&q=85";

export const CLOSING_IMAGE =
  "https://images.unsplash.com/photo-1503951914875-452162b0f3f1?auto=format&fit=crop&w=1800&q=85";

export const GALLERY_IMAGES = [
  {
    src: "https://images.unsplash.com/photo-1621605815971-fbc98d665033?auto=format&fit=crop&w=900&q=80",
    altSr: "Precizno muško šišanje i skin fade u studiju",
    altEn: "Precision men's haircut and skin fade",
  },
  {
    src: "https://images.unsplash.com/photo-1622286342621-4bd786c2447c?auto=format&fit=crop&w=900&q=80",
    altSr: "Detaljno oblikovanje fade prelaza mašinicom",
    altEn: "Detailed fade clipper work",
  },
  {
    src: "https://images.unsplash.com/photo-1599351431202-1e0f0137899a?auto=format&fit=crop&w=900&q=80",
    altSr: "Uređivanje brade i definisanje kontura",
    altEn: "Beard shaping and clean line-up",
  },
  {
    src: "https://images.unsplash.com/photo-1593702288056-7927b442d0fa?auto=format&fit=crop&w=900&q=80",
    altSr: "Klasično šišanje makazama",
    altEn: "Classic scissor cut",
  },
  {
    src: "https://images.unsplash.com/photo-1517832606299-7ae9b720a186?auto=format&fit=crop&w=900&q=80",
    altSr: "Alat i priprema u muškom frizerskom studiju",
    altEn: "Grooming tools in the studio",
  },
  {
    src: "https://images.unsplash.com/photo-1605497788044-5a32c7078486?auto=format&fit=crop&w=900&q=80",
    altSr: "Stilizovanje kose nakon šišanja",
    altEn: "Final hair styling",
  },
];

export const SERVICES: ServiceItem[] = [
  {
    id: "musko-sisanje",
    number: "01",
    durationMin: 30,
    priceRange: "1.000–1.500 RSD",
    calSlug: "musko-sisanje",
    sr: {
      name: "Muško šišanje",
      description:
        "Klasično i moderno šišanje makazama i mašinicom, prilagođeno obliku glave i prirodnom padu kose, uz pranje i završno stilizovanje.",
    },
    en: {
      name: "Men's Haircut",
      description:
        "Classic or modern scissor and clipper cut tailored to your head shape and natural hair growth, including wash and styling.",
    },
  },
  {
    id: "fade-skin-fade",
    number: "02",
    durationMin: 40,
    priceRange: "1.200–1.600 RSD",
    calSlug: "fade",
    sr: {
      name: "Fade & Skin Fade",
      description:
        "Precizni prelazi od nule, low, mid i high fade ili taper krojevi sa čistim konturama koje zadržavaju urednu formu nedeljama.",
    },
    en: {
      name: "Fade & Skin Fade",
      description:
        "Clean low, mid, high, or skin fade transitions and tapers with sharp linework that holds its shape for weeks.",
    },
  },
  {
    id: "sisanje-i-brada",
    number: "03",
    durationMin: 50,
    priceRange: "1.600–2.000 RSD",
    calSlug: "sisanje-i-brada",
    sr: {
      name: "Šišanje + Brada",
      description:
        "Kompletan tretman u jednom terminu — šišanje po izboru, oblikovanje i trimovanje brade, precizne linije i osvežavajuća nega.",
    },
    en: {
      name: "Haircut + Beard",
      description:
        "Full grooming session in one appointment — tailored haircut, beard shaping, crisp contours, and finishing care.",
    },
  },
  {
    id: "uredjivanje-brade",
    number: "04",
    durationMin: 20,
    priceRange: "600–900 RSD",
    calSlug: "brada",
    sr: {
      name: "Uređivanje brade",
      description:
        "Skraćivanje, simetrično oblikovanje i definisanje linija brade i brkova za uredan i prirodan izgled.",
    },
    en: {
      name: "Beard Grooming",
      description:
        "Trimming, symmetrical shaping, and crisp cheek and neck line definition for a sharp, natural finish.",
    },
  },
  {
    id: "decije-sisanje",
    number: "05",
    durationMin: 25,
    priceRange: "800–1.100 RSD",
    calSlug: "decije-sisanje",
    sr: {
      name: "Dečije šišanje",
      description:
        "Strpljiv, topao i prijatan pristup za najmlađe, u domaćinskoj atmosferi bez žurbe i stresa.",
    },
    en: {
      name: "Kids Haircut",
      description:
        "Patient, friendly cuts for younger clients in a relaxed, welcoming atmosphere with zero rush.",
    },
  },
  {
    id: "sisanje-masinicom",
    number: "06",
    durationMin: 20,
    priceRange: "800–1.100 RSD",
    calSlug: "masinica",
    sr: {
      name: "Šišanje mašinicom & Pranje",
      description:
        "Brzo i precizno šišanje mašinicom (jedna dužina ili na nulu), sa sređivanjem kontura i pranjem kose.",
    },
    en: {
      name: "Buzz Cut & Wash",
      description:
        "Fast, crisp all-over clipper cut with clean neckline detailing and a refreshing wash.",
    },
  },
];

export const STATS = [
  {
    valueSr: "5,0",
    valueEn: "5.0",
    titleSr: "Ocena na Google-u",
    titleEn: "Google Rating",
    descSr:
      "174 recenzije zadovoljnih klijenata — konstantna preciznost i posvećenost svakom detalju.",
    descEn:
      "174 client reviews — consistent precision, friendly service, and attention to every detail.",
  },
  {
    valueSr: "Kosančić Ivana 24",
    valueEn: "Kosančić Ivana 24",
    titleSr: "U blizini centra Novog Sada",
    titleEn: "Central Novi Sad",
    descSr:
      "Na par minuta od Bulevara oslobođenja, Futoške pijace i Novosadskog sajma — lako dostupno peške, kolima i gradskim prevozom.",
    descEn:
      "Minutes from Bulevar oslobođenja and Futoška pijaca — easy to reach on foot, by car, or public transit.",
  },
  {
    valueSr: "Pon–Sub",
    valueEn: "Mon–Sat",
    titleSr: "Prilagođeno radno vreme",
    titleEn: "Convenient Hours",
    descSr:
      "Radnim danima od 09:00 do 19:00 i subotom od 09:00 do 14:00. Nedeljom odmaramo.",
    descEn:
      "Monday to Friday 09:00–19:00 and Saturday 09:00–14:00. Closed on Sundays.",
  },
  {
    valueSr: "Odmah",
    valueEn: "Instant",
    titleSr: "Zakazivanje bez čekanja",
    titleEn: "Frictionless Booking",
    descSr:
      "Izaberite uslugu i slobodan termin online za 30 sekundi ili pozovite direktno na +381 62 419 722.",
    descEn:
      "Pick your service and slot online in 30 seconds, or call us directly at +381 62 419 722.",
  },
];

export const REVIEWS: ReviewItem[] = [
  {
    author: "Predrag Simović",
    rating: 5,
    meta: "Google recenzija ★★★★★",
    text: "Najbolji salon u gradu, fade urade odlično, koju god frizuru da hoćete uradiće brutalno!",
  },
  {
    author: "Milos Ljiljak",
    rating: 5,
    meta: "Google recenzija ★★★★★",
    text: "Vrhunski muški frizer, ljubazna, fina, osećaj kao kod kuće. Domaćinski. Prezadovoljan uslugom.",
  },
  {
    author: "Aleksandar Gabona",
    rating: 5,
    meta: "Google recenzija ★★★★★",
    text: "Sanja je najbolja frizerka u gradu, sve pohvale i preporuke!",
  },
  {
    author: "Jovan Repac",
    rating: 5,
    meta: "Google recenzija ★★★★★",
    text: "Ljubazni i profesionalni. Ošišali su mi sina izvrsno.",
  },
  {
    author: "Aleksandar Hadzibabic",
    rating: 5,
    meta: "Google recenzija ★★★★★",
    text: "Excellent barbers! My honest recommendation.",
  },
  {
    author: "Ivan Crnogorac",
    rating: 5,
    meta: "Google recenzija ★★★★★",
    text: "The best hairdresser for men in Novi Sad.",
  },
];

export const FAQS: FaqItem[] = [
  {
    sr: {
      q: "Da li je potrebno zakazivanje unapred?",
      a: "Preporučujemo zakazivanje termina unapred kako biste izbegli čekanje. Termin možete rezervisati online na ovoj stranici ili pozivom na +381 62 419 722.",
    },
    en: {
      q: "Do I need to book an appointment in advance?",
      a: "We recommend booking ahead so you never have to wait. Reserve online right here on the page or call +381 62 419 722.",
    },
  },
  {
    sr: {
      q: "Gde se tačno nalazite i kako najlakše doći?",
      a: "Nalazimo se na adresi Kosančić Ivana 24, Novi Sad (Rotkvarija / centar), odmah kod Bulevara oslobođenja i na par minuta od Futoške pijace. Autobuske linije 2, 3A, 4, 5, 6, 7A i 10 staju na 250 m od salona.",
    },
    en: {
      q: "Where are you located and how do I get there?",
      a: "We are at Kosančić Ivana 24, Novi Sad (Rotkvarija / Center), right off Bulevar oslobođenja and minutes from Futoška pijaca. Bus lines 2, 3A, 4, 5, 6, 7A, and 10 stop within 250 m.",
    },
  },
  {
    sr: {
      q: "Koje je radno vreme studija?",
      a: "Radimo od ponedeljka do petka od 09:00 do 19:00, i subotom od 09:00 do 14:00. Nedeljom salon ne radi.",
    },
    en: {
      q: "What are your opening hours?",
      a: "We are open Monday through Friday from 09:00 to 19:00, and Saturday from 09:00 to 14:00. Closed on Sundays.",
    },
  },
  {
    sr: {
      q: "Koliko se kreću cene usluga?",
      a: "Većina usluga se kreće u rasponu od 1.000 do 2.000 RSD u zavisnosti od izabranog tretmana (muško šišanje, skin fade, šišanje + brada). Tačan cenovnik je istaknut u salonu.",
    },
    en: {
      q: "What is the price range for haircuts?",
      a: "Most services fall between 1,000 and 2,000 RSD depending on the service (men's haircut, skin fade, or haircut + beard combo). Full pricing is posted in the studio.",
    },
  },
  {
    sr: {
      q: "Da li šišate i decu?",
      a: "Da! Radimo i dečije šišanje sa puno strpljenja i pažnje — mnogi roditelji dolaze zajedno sa sinovima.",
    },
    en: {
      q: "Do you offer kids haircuts?",
      a: "Yes! We welcome kids and take our time so every visit is comfortable and relaxed.",
    },
  },
];
