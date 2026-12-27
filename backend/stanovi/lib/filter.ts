import type { Criteria, Listing } from "./types.js";
import { criteria, EMAIL_SOURCES } from "./config.js";
import { isAllowedLocation, isExcludedLocation } from "./locations.js";

/** Oglas iz mejla iz čijeg naslova se ne vidi da je u traženom naselju (šalje se uz upozorenje). */
export const locationUnverified = (l: Listing) => EMAIL_SOURCES.includes(l.source) && !isAllowedLocation(l.location);

/**
 * Sajtovi: samo tražena naselja.
 * Oglasi iz mejla: šalju se, osim ako naslov/lokacija pominje isključeno mesto (Batajnica, Altina...).
 */
function locationOk(l: Listing, c: Criteria): boolean {
  if (isAllowedLocation(l.location, c.extraAreas?.map((a) => a.name))) return true;
  if (!EMAIL_SOURCES.includes(l.source)) return false;
  return !isExcludedLocation(`${l.title} ${l.location}`);
}

/** Vraća razlog odbijanja, ili null ako oglas odgovara kriterijumima. */
export function rejectReason(l: Listing, c: Criteria = criteria): string | null {
  if (!locationOk(l, c)) return "lokacija";
  if (c.maxPrice != null && l.price != null && l.price > c.maxPrice) return "cena";
  if (c.minPrice != null && l.price != null && l.price < c.minPrice) return "cena";
  if (c.minM2 != null && l.m2 != null && l.m2 < c.minM2) return "kvadratura";
  if (c.maxM2 != null && l.m2 != null && l.m2 > c.maxM2) return "kvadratura";
  if (c.minRooms != null && l.rooms != null && l.rooms < c.minRooms) return "sobe";
  if (c.maxRooms != null && l.rooms != null && l.rooms > c.maxRooms) return "sobe";
  if (c.furnished != null && l.furnished != null && l.furnished !== c.furnished) return "nameštenost";
  if (c.excludeGroundFloor && l.groundFloor) return "prizemlje";
  if (c.excludeAtticFloor && l.atticFloor) return "potkrovlje";
  if (c.ownerOnly && l.advertiser === "agencija") return "agencija";
  if (c.petsAllowed && l.petsAllowed === false) return "ljubimci";
  if (c.excludeKeywords.length) {
    const text = `${l.title} ${l.extra ?? ""}`.toLowerCase();
    const hit = c.excludeKeywords.find((k) => text.includes(k.toLowerCase()));
    if (hit) return `reč "${hit}"`;
  }
  return null;
}

export const matches = (l: Listing, c: Criteria = criteria) => rejectReason(l, c) === null;
