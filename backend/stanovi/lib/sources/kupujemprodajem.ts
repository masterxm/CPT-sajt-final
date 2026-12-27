import type { Criteria, Listing, Source } from "../types.js";
import { criteria } from "../config.js";
import { getText, labelFromRooms, parseFloor, sleep } from "../http.js";

/**
 * KupujemProdajem: podaci se čitaju iz __NEXT_DATA__ JSON-a sa stranice pretrage
 * (njihov API traži prijavu). Kategorija 2850 = Nekretnine | Izdavanje, grupa 2851 = Stanovi.
 */
const BASE = "https://www.kupujemprodajem.com";
const IMG = "https://images.kupujemprodajem.com";
const RSD_PER_EUR = 117;
const MAX_PAGES = 4;

/** realEstateLocation ID-jevi: opštine/naselja na KP-u */
export const KP_LOCATIONS: Record<number, string> = {
  691: "Opština Novi Beograd",
  584: "Banovo brdo",
  1030: "Opština Zemun", // dalje se filtrira po naselju (širi centar)
};

interface KpAttr {
  code: string;
  values: string[];
}
interface KpAd {
  ad_id: number;
  name: string;
  price: number;
  currency: string;
  location_name: string;
  ad_url: string;
  photo_path1?: string;
  posted?: string;
  description_snippet?: string;
  show_directly_from_owner?: boolean;
  ad_attributes?: { attributes: KpAttr[] }[];
}

function attr(ad: KpAd, code: string): string | null {
  for (const sec of ad.ad_attributes ?? []) for (const a of sec.attributes) if (a.code === code) return a.values[0] ?? null;
  return null;
}

function toListing(ad: KpAd): Listing {
  const area = attr(ad, "realEstateArea");
  const roomsRaw = attr(ad, "realEstateApartmentNumberOfRooms");
  const floorInfo = attr(ad, "realEstateFloorInfo"); // npr. "2/6", "PR/4"
  const [floorPart, totalPart] = (floorInfo ?? "").split("/");
  const rooms = roomsRaw != null ? parseFloat(roomsRaw) : null;
  const price = ad.currency === "rsd" ? Math.round(ad.price / RSD_PER_EUR) : ad.price;
  return {
    source: "kp",
    id: String(ad.ad_id),
    url: BASE + ad.ad_url,
    title: ad.name,
    price: price || null,
    previousPrice: null,
    m2: area ? parseFloat(area.replace(",", ".")) : null,
    rooms: Number.isFinite(rooms) ? rooms : null,
    structure: labelFromRooms(rooms),
    floor: floorInfo ? parseFloor(floorPart) : null,
    totalFloors: totalPart ? parseInt(totalPart, 10) || null : null,
    groundFloor: floorInfo ? parseFloor(floorPart) === 0 : false,
    atticFloor: false,
    furnished: null,
    petsAllowed: null,
    advertiser: ad.show_directly_from_owner ? "vlasnik" : null,
    location: ad.location_name.split("|").map((s) => s.trim()).reverse().join(", "),
    createdAt: ad.posted ?? null,
    imageUrl: ad.photo_path1 ? IMG + ad.photo_path1 : null,
    extra: ad.description_snippet?.trim() ?? null,
  };
}

async function searchPage(locationId: number, page: number, criteria: Criteria) {
  const p = new URLSearchParams({ categoryId: "2850", groupId: "2851", currency: "eur", realEstateLocation: String(locationId) });
  if (criteria.maxPrice != null) p.set("priceTo", String(criteria.maxPrice));
  if (criteria.minPrice != null) p.set("priceFrom", String(criteria.minPrice));
  if (page > 1) p.set("page", String(page));
  const html = await getText(`${BASE}/nekretnine-izdavanje/stanovi/pretraga?${p}`);
  const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) throw new Error("KP: nema __NEXT_DATA__ na stranici (promenjen sajt ili blokada)");
  const res = JSON.parse(m[1])?.props?.initialReduxState?.search?.lastSearchResult;
  if (!res || !Array.isArray(res.ads)) throw new Error("KP: neočekivan format podataka");
  return { ads: res.ads as KpAd[], pages: Number(res.pages) || 1 };
}

export const kupujemprodajem: Source = {
  name: "kp",
  async fetch(c = criteria) {
    const out: Listing[] = [];
    for (const loc of Object.keys(KP_LOCATIONS).map(Number)) {
      for (let page = 1; page <= MAX_PAGES; page++) {
        const { ads, pages } = await searchPage(loc, page, c);
        out.push(...ads.map(toListing));
        if (page >= pages) break;
        await sleep(400);
      }
      await sleep(400);
    }
    return out;
  },
};
