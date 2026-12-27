import type { Listing, State } from "./types.js";

/**
 * Koordinate oglasa za mapu (CPT Stanovi+), preko Nominatim-a (OpenStreetMap).
 * Sajtovi ne daju koordinate, pa se traži "ulica, naselje, Beograd", a ako to ne uspe samo naselje.
 * Pravila Nominatim-a: najviše 1 zahtev u sekundi i keširanje rezultata (svaki upit se traži samo jednom).
 */
const NOMINATIM = "https://nominatim.openstreetmap.org/search";
const USER_AGENT = "cpt-stanovi-plus/1.0 (rental listings map)";
const GAP_MS = 1100;
// Beograd (šire): oglas van ovog okvira je pogrešno pronađen
const VIEWBOX = "20.20,44.95,20.65,44.65";

/** Rezultat po tekstu upita; null = Nominatim nije našao ništa. */
export type GeoCache = Record<string, { lat: number; lng: number } | null>;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * "Centar, Zemun opština, Beograd" -> ["Centar", "Zemun"] (bez grada i reči "opština");
 * "Blok 33 - Geneks" / "Blok 44 (Piramida)" -> "Blok 33" / "Blok 44" (Nominatim ne zna nadimke blokova).
 * "Zemun - Gornji grad" -> ["Gornji grad", "Zemun"].
 */
function places(location: string): string[] {
  return location
    .split(",")
    .map((p) =>
      p
        .replace(/\bop[sš]tina\b/gi, "")
        .replace(/#\d+/g, "")
        .replace(/^\s*(blok\s*\d+\w*)\s*(?:-|\().*$/i, "$1")
        .replace(/\s+/g, " ")
        .trim(),
    )
    // "Zemun - Gornji grad" (naslovi iz mejla) -> "Gornji grad", "Zemun"
    .flatMap((p) => p.match(/^(.+?)\s+-\s+(.+)$/)?.slice(1).reverse() ?? [p])
    .filter((p) => p && !/^beograd$/i.test(p) && !/^nepoznata$/i.test(p));
}

/**
 * Upiti za oglas:
 * streets = ulica u opštini ("Gandijeva, Novi Beograd, Beograd"), pa ulica sa naseljem (ako sajt daje ulicu);
 *   Nominatim često ne nađe ulicu kad je uz nju i naselje, pa opština ide prva.
 * areas = naselje pa šire područje ("Blok 63, Novi Beograd, Beograd", "Novi Beograd, Beograd").
 */
export function geoQueries(l: Pick<Listing, "location" | "address">): { streets: string[]; areas: string[] } {
  const parts = places(l.location);
  const areas = [...new Set(parts.map((_, i) => `${parts.slice(i).join(", ")}, Beograd`))];
  const address = l.address?.trim();
  const streets = address && parts.length
    ? [...new Set([`${address}, ${parts[parts.length - 1]}, Beograd`, `${[address, ...parts].join(", ")}, Beograd`])]
    : [];
  return { streets, areas };
}

async function lookup(q: string): Promise<{ lat: number; lng: number } | null> {
  const p = new URLSearchParams({ q, format: "jsonv2", limit: "1", countrycodes: "rs", viewbox: VIEWBOX, bounded: "1" });
  const res = await fetch(`${NOMINATIM}?${p}`, {
    headers: { "User-Agent": USER_AGENT, "Accept-Language": "sr-Latn,sr,en" },
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) throw new Error(`Nominatim vratio ${res.status}`);
  const [hit] = (await res.json()) as { lat: string; lon: string }[];
  return hit ? { lat: Number(hit.lat), lng: Number(hit.lon) } : null;
}

type Coords = { lat: number; lng: number };
type Resolved = { ok: true; coords: Coords | null } | { ok: false; error: string | null };

/**
 * Dodaje koordinate aktivnim oglasima, dok ne istekne `deadline` (ms, Date.now()), u dva prolaza:
 * 1) svaki oglas dobija koordinate naselja (malo različitih upita, pa se cela mapa brzo popuni),
 * 2) oglasi sa poznatom ulicom se pomeraju na ulicu (po jedan upit za svaku ulicu).
 * Vraća ključeve promenjenih oglasa (za čuvanje), broj novih upita ka Nominatim-u i grešku, ako je bilo.
 */
export async function geocodeState(
  state: State,
  cache: GeoCache,
  deadline: number,
): Promise<{ changed: string[]; requests: number; error: string | null }> {
  const changed: string[] = [];
  let requests = 0;

  /** Prvi upit sa rezultatom (iz keša ili od Nominatim-a); ok: false = nema vremena ili je Nominatim javio grešku. */
  const resolve = async (queries: string[]): Promise<Resolved> => {
    for (const q of queries) {
      if (!(q in cache)) {
        if (Date.now() + GAP_MS > deadline) return { ok: false, error: null };
        if (requests > 0) await sleep(GAP_MS);
        requests++;
        try {
          cache[q] = await lookup(q);
        } catch (err) {
          return { ok: false, error: (err as Error).message }; // npr. 429: ostatak u sledećem krugu
        }
      }
      if (cache[q]) return { ok: true, coords: cache[q] };
    }
    return { ok: true, coords: null };
  };

  const active = Object.entries(state.seen).filter(([, e]) => !e.removedAt && e.listing);

  // 1) naselje
  for (const [key, e] of active) {
    if (e.geo !== undefined) continue;
    const { streets, areas } = geoQueries(e.listing!);
    const r = await resolve(areas);
    if (!r.ok) return { changed, requests, error: r.error };
    e.geo = r.coords;
    e.geoExact = streets.length === 0; // bez ulice nema preciznije lokacije
    changed.push(key);
  }

  // 2) ulica
  for (const [key, e] of active) {
    if (e.geoExact !== false) continue;
    const r = await resolve(geoQueries(e.listing!).streets);
    if (!r.ok) return { changed, requests, error: r.error };
    if (r.coords) e.geo = r.coords;
    e.geoExact = true;
    changed.push(key);
  }

  return { changed, requests, error: null };
}
