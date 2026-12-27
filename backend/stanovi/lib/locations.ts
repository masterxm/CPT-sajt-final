import { normalize } from "./http.js";
import { areas } from "./config.js";

/**
 * Da li tekst lokacije (npr. "Donji grad, Opština Zemun, Beograd") spada u tražene delove grada.
 * Svaki sajt drugačije piše lokacije, pa se poredi po imenu, bez dijakritika.
 */
export function isAllowedLocation(text: string, extra: string[] = []): boolean {
  const n = normalize(text);
  if (areas.exclude.some((a) => n.includes(normalize(a)))) return false;
  if ([...areas.anywhere, ...extra].some((a) => n.includes(normalize(a)))) return true;
  if (n.includes("zemun")) return areas.zemunAllowed.some((a) => n.includes(normalize(a)));
  return false;
}

/** Da li tekst pominje neko isključeno mesto (areas.exclude). */
export function isExcludedLocation(text: string): boolean {
  const n = normalize(text);
  return areas.exclude.some((a) => n.includes(normalize(a)));
}

/** Deo grada za filter na sajtu: "Bežanija" | "Novi Beograd" | "Banovo brdo" | "Zemun" | "Kanarevo brdo" | "Trošarina" | null. */
export function districtOf(text: string): string | null {
  const n = normalize(text);
  if (n.includes("kanarev")) return "Kanarevo brdo";
  if (n.includes("trosarin")) return "Trošarina";
  if (n.includes("bezanij")) return "Bežanija";
  if (n.includes("novi beograd")) return "Novi Beograd";
  if (n.includes("banovo brdo")) return "Banovo brdo";
  if (n.includes("zemun")) return "Zemun";
  return null;
}
