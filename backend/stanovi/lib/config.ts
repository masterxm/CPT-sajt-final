import type { Criteria } from "./types.js";

/**
 * Kriterijumi pretrage. Polje sa vrednošću `null` znači "nije bitno".
 */
export const criteria: Criteria = {
  minPrice: 100 as number | null, // ispod ovoga su skoro uvek greške ili cena po danu
  maxPrice: 400 as number | null,
  minM2: null as number | null,
  maxM2: null as number | null,
  minRooms: null as number | null,
  maxRooms: null as number | null,
  /** "yes" = namešten, "no" = prazan, "semi" = polunamešten */
  furnished: null as "yes" | "no" | "semi" | null,
  excludeGroundFloor: false,
  excludeAtticFloor: false,
  /** true = samo oglasi vlasnika (bez agencija) */
  ownerOnly: false,
  /** true = samo oglasi gde su ljubimci dozvoljeni */
  petsAllowed: false,
  /** Reči zbog kojih se oglas preskače (traži se u naslovu i opisu, bez obzira na velika/mala slova) */
  excludeKeywords: [] as string[],
};

/**
 * CPT Stanovi+: isti kriterijumi, ali cena do 700 € i još dva naselja. Ne šalje na Telegram, samo mapa i spisak na sajtu.
 * (City Expert vraća ceo Beograd, pa ta naselja prepoznaje po imenu.)
 */
export const plusCriteria: Criteria = {
  ...criteria,
  maxPrice: 700,
  extraAreas: [
    { name: "Kanarevo brdo", fourzidaId: 375, oglasiSlug: "kanarevo-brdo-rakovica-beograd" }, // Rakovica
    { name: "Trošarina", fourzidaId: 333, oglasiSlug: "trosarina-vozdovac-beograd" }, // Voždovac
  ],
};

/**
 * Lokacije po imenu (važi za sve sajtove).
 * - anywhere: delovi grada koji uvek ulaze
 * - zemunAllowed: ako lokacija pominje Zemun, ulazi samo ako pominje i neko od ovih naselja
 *   (zapisano bez obzira na dijakritiku; dovoljno je da se deo imena poklopi)
 */
export const areas = {
  /** Uvek isključeno, čak i ako je deo dozvoljene opštine */
  exclude: [
    "Ledin", // Ledine, na Ledinama
    "Ribar", // Dr Ivana Ribara
    "Surčin",
    // rubni delovi Zemuna (skraćeno da se poklope i padeži: "u Batajnici", "na Altini")
    "Batajnic",
    "Altin",
    "Galenik",
    "Meandr",
    "Zemun polj",
    "Zemun-polj",
    "Busij",
    "Zelena aveni",
    "Zelenoj aveni",
    "Šangaj",
    "Ugrinovač",
    "Novo naselj",
  ],
  anywhere: ["Novi Beograd", "Banovo brdo"],
  zemunAllowed: [
    "centar",
    "gornji grad",
    "donji grad",
    "gardoš",
    "karađorđev",
    "zemunski kej",
    "kej", // oglasi.rs piše samo "Kej, Zemun"
    "kalvarija",
    "novi grad",
    "cara dušana",
    "prvomajska",
    "pregrevica",
    "jelovac",
    "muhar",
    "kovačević", // Sava Kovačević / Save Kovačevića
    "bursać", // Marija Bursać
    "ćukovac",
    "sutjeska",
    "dobanovačka",
    "retenzija",
    "zemunske kapije",
  ],
};

/**
 * Lokacije za 4zida.rs (ID-jevi mesta iz njihovog API-ja).
 * Zemun: "širi centar", bez Altine, Batajnice, Busija, Galenike, Meandara,
 * Zemun Polja, Zelene Avenije, Šangaja i Ugrinovačke.
 */
export const fourzidaPlaces = {
  include: {
    139: "Novi Beograd",
    5: "Banovo Brdo",
    // Zemun - širi centar
    215: "Zemun - Centar",
    445: "Gornji Grad",
    441: "Donji Grad",
    444: "Gardoš",
    576: "Karađorđev Trg",
    471: "Zemunski Kej",
    448: "Kalvarija",
    458: "Novi Grad",
    40502: "Cara Dušana",
    40506: "Prvomajska",
    13373: "Pregrevica",
    447: "Jelovac",
    456: "Muhar",
    461: "Sava Kovačević",
    454: "Marija Bursać",
    440: "Ćukovac",
    462: "Sutjeska",
    40501: "Dobanovačka",
    460: "Retenzija",
    39301: "Zemunske kapije",
  } as Record<number, string>,
  exclude: {
    535: "Ledine",
    534: "Dr Ivan Ribar",
  } as Record<number, string>,
};

/**
 * Izvori oglasa iz mejla (Halo oglasi, nekretnine.rs). Mejl često ne kaže tačnu lokaciju (a strane oglasa
 * su iza zaštite od botova), pa se takav oglas šalje, osim ako naslov pominje mesto iz areas.exclude.
 */
export const EMAIL_SOURCES = ["halooglasi", "nekretnine"];

/** Najviše poruka po jednom pokretanju (ostatak ide u sledećem krugu, 6 sati kasnije). */
export const MAX_MESSAGES_PER_RUN = 20;

/** Koliko često najviše slati upozorenje da neki sajt ne radi. */
export const ERROR_ALERT_COOLDOWN_HOURS = 6;

/** Oglas iz mejla (Halo oglasi, nekretnine.rs) se smatra aktivnim ovoliko dana od poslednjeg mejla. */
export const EMAIL_LISTING_DAYS = 14;

/** Oglasi koji nisu viđeni ovoliko dana brišu se iz baze (posle toga bi se javili kao novi). */
export const FORGET_AFTER_DAYS = 60;

/**
 * Izvori koji se trenutno NE proveravaju (ime izvora: "4zida", "kp", "cityexpert", "oglasi", "email").
 * Da se izvor ponovo uključi, samo ga obriši sa spiska.
 * "kp" isključen 2026-12-20: KupujemProdajem blokira Netlify servere (403), a prati se na drugi način.
 * "cityexpert" isključen 2026-12-28: Cloudflare zaštita na sajtu odbija sve automatske zahteve (403).
 */
export const DISABLED_SOURCES: string[] = ["kp", "cityexpert"];
