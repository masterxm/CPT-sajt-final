import type { Listing, Source } from "../types.js";
import { criteria } from "../config.js";
import { UA, labelFromRooms, parseFloor, sleep } from "../http.js";

/** City Expert (agencija): JSON API pretrage. Vraća ceo Beograd, lokacija se filtrira lokalno. */
const API = "https://cityexpert.rs/api/Search/";
const MAX_PAGES = 8;

interface CeAd {
  propId: number;
  street: string;
  floor?: string; // "2_4", "PR_3"
  size?: number;
  structure?: string; // "2.0"
  municipality: string;
  polygons?: string[];
  price?: number;
  oldPrice?: number | null;
  coverPhoto?: string;
  furnished?: number;
  firstPublished?: string;
}

function toListing(ad: CeAd): Listing {
  const [f, total] = (ad.floor ?? "").split("_");
  const floor = ad.floor ? parseFloor(f) : null;
  const rooms = ad.structure && /^[\d.]+$/.test(ad.structure) ? parseFloat(ad.structure) : null;
  const parts = (ad.polygons ?? []).filter((p) => p !== ad.municipality);
  return {
    source: "cityexpert",
    id: String(ad.propId),
    url: `https://cityexpert.rs/izdavanje/stan/${ad.propId}`,
    title: ad.street || "Stan",
    price: ad.price ?? null,
    previousPrice: ad.oldPrice ?? null,
    m2: ad.size ?? null,
    rooms,
    structure: rooms != null ? labelFromRooms(rooms) : ad.structure ? "Soba / ostalo" : null,
    floor,
    totalFloors: total ? parseInt(total, 10) || null : null,
    groundFloor: floor === 0,
    atticFloor: false,
    furnished: ad.furnished === 1 ? "yes" : null,
    petsAllowed: null,
    advertiser: "agencija",
    location: [...parts.reverse(), ad.municipality, "Beograd"].join(", "),
    address: ad.street || null,
    createdAt: ad.firstPublished ?? null,
    imageUrl: ad.coverPhoto
      ? `https://img.cityexpert.rs/properties/720x/${Math.floor(ad.propId / 1000) * 1000}/${ad.propId}/slike/${ad.coverPhoto}`
      : null,
    extra: null,
  };
}

export const cityexpert: Source = {
  name: "cityexpert",
  async fetch(c = criteria) {
    const out: Listing[] = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
      const res = await fetch(API, {
        method: "POST",
        headers: { "User-Agent": UA, "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          ptId: [],
          cityId: 1, // Beograd
          rentOrSale: "r",
          currentPage: page,
          resultsPerPage: 60,
          floor: [],
          avFrom: false,
          underConstruction: false,
          furnished: [],
          furnishingArray: [],
          heatingArray: [],
          parkingArray: [],
          petsArray: [],
          minPrice: c.minPrice,
          maxPrice: c.maxPrice,
          minSize: null,
          maxSize: null,
          polygonsArray: [],
          searchSource: "regular",
          sort: "datedsc",
          structure: [],
          propIds: [],
          filed: [],
          ceiling: [],
          bldgOptsArray: [],
          joineryArray: [],
          yearOfConstruction: [],
          otherArray: [],
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) throw new Error(`cityexpert API vratio ${res.status}`);
      const data = (await res.json()) as { result?: CeAd[]; info?: { isLastPage?: boolean } };
      if (!Array.isArray(data.result)) throw new Error("cityexpert: neočekivan format odgovora");
      out.push(...data.result.map(toListing));
      if (data.info?.isLastPage !== false) break;
      await sleep(400);
    }
    return out;
  },
};
