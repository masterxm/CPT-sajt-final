import type { Criteria, Listing, Source } from "../types.js";
import { criteria, fourzidaPlaces } from "../config.js";

const API = "https://api.4zida.rs/v7/search/apartments";
const SITE = "https://www.4zida.rs";
const MAX_PAGES = 12; // do 700 € ima ~170 oglasa (20 po strani)

const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
  Accept: "application/json",
  "Accept-Language": "sr-RS,sr;q=0.9,en;q=0.8",
};

interface FourzidaAd {
  id: string;
  urlPath?: string;
  title?: string;
  address?: string;
  price?: number;
  previousPrice?: number;
  m2?: number;
  roomCount?: number;
  structureLabel?: string;
  floor?: number;
  redactedFloor?: number;
  totalFloors?: number;
  redactedTotalFloors?: number;
  groundFloor?: boolean;
  atticFloor?: boolean;
  furnished?: string;
  petsAllowed?: boolean;
  advertiserType?: number;
  placeTitles?: string[];
  createdAt?: string;
  detailedTitle?: string;
  image?: { search?: Record<string, string> };
}

function buildUrl(page: number, criteria: Criteria): string {
  const p = new URLSearchParams();
  p.set("for", "rent");
  for (const id of Object.keys(fourzidaPlaces.include)) p.append("placeIds[]", id);
  for (const a of criteria.extraAreas ?? []) if (a.fourzidaId) p.append("placeIds[]", String(a.fourzidaId));
  for (const id of Object.keys(fourzidaPlaces.exclude)) p.append("excludedPlaceIds[]", id);
  if (criteria.maxPrice != null) p.set("priceTo", String(criteria.maxPrice));
  if (criteria.minPrice != null) p.set("priceFrom", String(criteria.minPrice));
  p.set("page", String(page));
  return `${API}?${p.toString()}`;
}

function toListing(ad: FourzidaAd): Listing {
  const img = ad.image?.search;
  return {
    source: "4zida",
    id: ad.id,
    url: ad.urlPath ? SITE + ad.urlPath : `${SITE}/izdavanje-stanova/${ad.id}`,
    title: ad.title || ad.address || "Stan",
    price: ad.price ?? null,
    previousPrice: ad.previousPrice ?? null,
    m2: ad.m2 ?? null,
    rooms: ad.roomCount ?? null,
    structure: ad.structureLabel ?? null,
    floor: ad.floor ?? ad.redactedFloor ?? null,
    totalFloors: ad.totalFloors ?? ad.redactedTotalFloors ?? null,
    groundFloor: ad.groundFloor ?? false,
    atticFloor: ad.atticFloor ?? false,
    furnished: ad.furnished ?? null,
    petsAllowed: ad.petsAllowed ?? null,
    advertiser: ad.advertiserType === 1 ? "agencija" : ad.advertiserType === 4 ? "vlasnik" : null,
    location: (ad.placeTitles ?? []).join(", "),
    address: ad.address ?? null,
    createdAt: ad.createdAt ?? null,
    imageUrl: img?.["840x0_fill_0_jpeg"] ?? img?.["420x0_fill_0_jpeg"] ?? null,
    extra: ad.detailedTitle ?? null,
  };
}

export const fourzida: Source = {
  name: "4zida",
  async fetch(c = criteria) {
    const out: Listing[] = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
      const res = await fetch(buildUrl(page, c), {
        headers: HEADERS,
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) throw new Error(`4zida API vratio ${res.status}`);
      const data = (await res.json()) as { ads?: FourzidaAd[]; total?: number };
      if (!Array.isArray(data.ads)) throw new Error("4zida API: neočekivan format odgovora (nema 'ads')");
      out.push(...data.ads.map(toListing));
      if (data.ads.length === 0 || out.length >= (data.total ?? 0)) break;
    }
    return out;
  },
};
