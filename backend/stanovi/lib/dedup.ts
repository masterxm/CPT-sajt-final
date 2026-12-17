import type { Listing, SeenEntry } from "./types.js";
import { normalize } from "./http.js";

/** Reči koje ne opisuju konkretno naselje, pa se ne koriste za poređenje. */
const GENERIC = new Set([
  "beograd", "opstina", "zemun", "novi", "cukarica", "naselje", "grad", "blok", "ostalo", "centar",
]);

/**
 * "Naselje Sava Kovačević, Zemun, Beograd" -> ["sava", "kovac"]
 * Reči se skraćuju na 5 slova da bi se poklopili različiti padeži/zapisi
 * ("Sava Kovačević" / "Save Kovačevića").
 */
export function areaStems(location: string): string[] {
  const words = normalize(location.replace(/\(.*?\)/g, " ")).split(/[^a-z0-9]+/);
  const out = new Set<string>();
  for (const w of words) {
    if (!w || GENERIC.has(w)) continue;
    if (/^\d+$/.test(w)) out.add(w);
    else if (w.length >= 4) out.add(w.slice(0, 5));
  }
  return [...out];
}

/** Da li je novi oglas isti stan kao neki već viđen (ista cena, ±2 m², isto naselje, isti broj soba ako je poznat)? */
export function findDuplicate(
  l: Listing,
  seen: Record<string, SeenEntry>,
): [string, SeenEntry] | null {
  if (l.price == null || l.m2 == null) return null;
  const stems = areaStems(l.location);
  if (!stems.length) return null;
  let best: [string, SeenEntry] | null = null;
  for (const [key, s] of Object.entries(seen)) {
    if (s.price !== l.price || s.m2 == null || Math.abs(s.m2 - l.m2) > 2 || !s.area?.length) continue;
    if (s.rooms != null && l.rooms != null && s.rooms !== l.rooms) continue;
    if (!s.area.some((a) => stems.includes(a))) continue;
    // prednost ima "original" (oglas za koji je poslata puna poruka)
    if (!best || (best[1].duplicateOf && !s.duplicateOf)) best = [key, s];
  }
  return best;
}
