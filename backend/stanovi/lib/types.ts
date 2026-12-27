export type Advertiser = "agencija" | "vlasnik" | null;

/** Kriterijumi pretrage (vrednosti su u config.ts). Polje sa vrednošću `null` znači "nije bitno". */
export interface Criteria {
  minPrice: number | null;
  maxPrice: number | null;
  minM2: number | null;
  maxM2: number | null;
  minRooms: number | null;
  maxRooms: number | null;
  furnished: "yes" | "no" | "semi" | null;
  excludeGroundFloor: boolean;
  excludeAtticFloor: boolean;
  ownerOnly: boolean;
  petsAllowed: boolean;
  excludeKeywords: string[];
  /** Dodatna naselja (pored areas iz config.ts), npr. samo za CPT Stanovi+ */
  extraAreas?: ExtraArea[];
}

/** Naselje koje se dodaje pretrazi: ime (deo teksta lokacije, bez obzira na dijakritiku) i oznake na sajtovima. */
export interface ExtraArea {
  name: string; // "Kanarevo brdo"
  fourzidaId?: number; // ID mesta na 4zida.rs
  oglasiSlug?: string; // putanja na oglasi.rs, npr. "kanarevo-brdo-rakovica-beograd"
}

/** Zajednički format oglasa, nezavisno od sajta sa kog dolazi. */
export interface Listing {
  source: string; // npr. "4zida"
  id: string; // ID oglasa na tom sajtu
  url: string;
  title: string;
  price: number | null; // EUR mesečno
  previousPrice: number | null;
  m2: number | null;
  rooms: number | null;
  structure: string | null; // "Garsonjera", "Jednosoban stan"...
  floor: number | null;
  totalFloors: number | null;
  groundFloor: boolean;
  atticFloor: boolean;
  furnished: string | null; // "yes" | "no" | "semi"
  petsAllowed: boolean | null;
  advertiser: Advertiser;
  location: string; // "Ledine, Novi Beograd, Beograd"
  address?: string | null; // ulica, kad je sajt daje (za mapu)
  createdAt: string | null;
  imageUrl: string | null;
  extra: string | null; // kratak opis/oznake sa sajta
}

export interface Source {
  name: string; // isto kao Listing.source za sve oglase ovog izvora (osim mejla)
  /** false = ne vraća celu trenutnu ponudu (mejl), pa odsustvo oglasa ne znači da je skinut */
  complete?: boolean;
  /** c = kriterijumi pretrage (podrazumevano `criteria` iz config.ts) */
  fetch(c?: Criteria): Promise<Listing[]>;
}

export interface SeenEntry {
  price: number | null;
  firstSeen: string;
  // za prepoznavanje istog stana na više sajtova
  m2?: number | null;
  rooms?: number | null;
  area?: string[];
  source?: string;
  url?: string;
  duplicateOf?: string; // ključ originalnog oglasa, ako je ovo duplikat
  // za prikaz na sajtu
  listing?: Listing; // poslednji preuzeti podaci
  lastSeen?: string; // kad je oglas poslednji put viđen (i odgovarao kriterijumima)
  removedAt?: string | null; // kad je nestao sa sajta / prestao da odgovara
  priceBefore?: number | null; // cena pre poslednjeg sniženja
  geo?: { lat: number; lng: number } | null; // koordinate za mapu (CPT Stanovi+); null = nisu nađene
  geoExact?: boolean; // false = za sada koordinate naselja, ulica se traži u sledećem krugu
}

export interface CheckResult {
  firstRun: boolean;
  fetched: number;
  matching: number;
  sentNew: number;
  sentDuplicates: number;
  sentDrops: number;
  pending: number;
  errors: string[];
}

export interface State {
  initialized: boolean;
  seen: Record<string, SeenEntry>; // ključ: "source:id"
  lastErrorAlert: Record<string, string>; // source -> ISO vreme poslednjeg upozorenja
  lastRunAt?: string;
  lastResult?: CheckResult;
}

export interface Store {
  load(): Promise<State>;
  /**
   * Čuva stanje. keys = ključevi oglasa koji su se promenili (ključ koga više nema u
   * state.seen se briše); bez keys se čuva sve.
   */
  save(state: State, keys?: Iterable<string>): Promise<void>;
}

export interface Notifier {
  send(text: string, imageUrl?: string | null): Promise<void>;
}
