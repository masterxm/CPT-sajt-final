import { createHash } from "node:crypto";
import type { Listing } from "../types.js";
import { roomsFromLabel } from "../http.js";
import { links, type EmailParser } from "./email.js";

/**
 * Čitači mejl obaveštenja, napravljeni prema pravim mejlovima (decembar 2026).
 * - Halo oglasi: linkovi idu direktno na oglas (ID u linku); lokacija postoji samo u naslovu.
 * - nekretnine.rs: svi linkovi idu kroz clicks.nekretnine.rs (prava adresa se ne vidi,
 *   a server je blokira), pa se oglas čita iz teksta bloka "realEstateBlock".
 */

function base(source: string, id: string, url: string): Listing {
  return {
    source, id, url, title: "Stan", price: null, previousPrice: null, m2: null, rooms: null, structure: null,
    floor: null, totalFloors: null, groundFloor: false, atticFloor: false, furnished: null, petsAllowed: null,
    advertiser: null, location: "", createdAt: null, imageUrl: null, extra: null,
  };
}

const decode = (s: string) =>
  s.replace(/&sup2;/g, "²").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&euro;/g, "€")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).replace(/\uFEFF/g, "");

const plain = (html: string) => decode(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

function fillFromText(l: Listing, text: string) {
  const price = text.match(/(\d{1,3}(?:[.\s]\d{3})*|\d+)\s*(?:€|EUR)/i)?.[1] ?? text.match(/€\s*(\d{1,3}(?:[.\s]\d{3})*|\d+)/)?.[1];
  if (price && l.price == null) l.price = parseInt(price.replace(/[.\s]/g, ""), 10);
  const m2 = text.match(/(\d+(?:[.,]\d+)?)\s*m(?:2|²)/i)?.[1];
  if (m2 && l.m2 == null) l.m2 = parseFloat(m2.replace(",", "."));
  const struct = text.match(/(garsonjera|[a-zčćšžđ]*soban|[a-zčćšžđ]*sobni)/i)?.[1];
  if (struct) {
    if (l.rooms == null) l.rooms = roomsFromLabel(struct.replace(/sobni$/i, "soban"));
    if (l.structure == null) l.structure = struct;
  }
}

/** Naslovi često pominju samo blok/naselje ("Blok 45", "NBG", "Bežanijska kosa") bez "Novi Beograd". */
function withCity(location: string): string {
  if (/novi\s*beograd/i.test(location)) return location;
  if (/\bblok\w*\s*\d+|be[žz]anij|\bn\.?\s?b(?:g|eograd|gd)\b|novi\s*bgd?\b/i.test(location)) return `${location}, Novi Beograd`;
  return location;
}

export const haloEmail: EmailParser = {
  source: "halooglasi",
  from: /halooglasi/i,
  parse(html) {
    const byId = new Map<string, Listing>();
    for (const { href, text } of links(html)) {
      const m = href.match(/halooglasi\.com\/nekretnine\/[^?#]*\/(\d{10,})/i);
      if (!m) continue;
      const id = m[1];
      const l = byId.get(id) ?? base("halooglasi", id, href.split("?")[0]);
      const t = decode(text);
      // naslov je najduži tekst linka koji nije samo cena/datum
      if (t.length > l.title.length && !/^[\d\s.,€-]+$/.test(t) && !/^(pogledaj|detaljnije|vidi)/i.test(t)) l.title = t;
      fillFromText(l, t);
      byId.set(id, l);
    }
    for (const l of byId.values()) l.location = withCity(l.title); // npr. "Zemun - Gornji grad #70107"
    // Mejl prikazuje najviše 5 oglasa; svi ID-jevi su u linku "Pogledajte svih N rezultata" (search_ids=...).
    // Za ostale se zna samo ID: strana oglasa je iza Cloudflare zaštite, pa ih šaljemo samo sa linkom.
    for (const { href } of links(html)) {
      const ids = href.match(/[?&]search_ids=([\d,]+)/)?.[1];
      if (!ids) continue;
      for (const id of ids.split(",")) {
        if (!/^\d{10,}$/.test(id) || byId.has(id)) continue;
        const l = base("halooglasi", id, `https://www.halooglasi.com/nekretnine/izdavanje-stanova/oglas/${id}`);
        l.title = "Halo oglas (nije prikazan u mejlu)";
        l.location = "nepoznata";
        byId.set(id, l);
      }
    }
    return [...byId.values()];
  },
};

export const nekretnineEmail: EmailParser = {
  source: "nekretnine",
  from: /nekretnine\.rs/i,
  parse(html) {
    const out: Listing[] = [];
    for (const block of html.split(/class="realEstateBlock"/).slice(1)) {
      const a = block.match(/<a\b[^>]*title="([^"]+)"[^>]*href="([^"]+)"/i) ?? block.match(/<a\b[^>]*href="([^"]+)"[^>]*title="([^"]+)"/i);
      if (!a) continue;
      const [title, href] = a[0].indexOf("title=") < a[0].indexOf("href=") ? [a[1], a[2]] : [a[2], a[1]];
      const text = plain(block);
      const img = block.match(/pic\.nekretnine\.rs\/image\/(\d+)/)?.[1] ?? null;
      const t = decode(title).trim();
      // ID: broj slike (isti za oglas u svakom mejlu), inače otisak naslova
      const id = img ? `img${img}` : createHash("sha1").update(t).digest("hex").slice(0, 12);
      const l = base("nekretnine", id, decode(href));
      l.title = t;
      // "Dvosobni stan peti sprat, Banovo Brdo, Beograd" -> lokacija je sve posle prvog zareza
      l.location = withCity(t.includes(",") ? t.slice(t.indexOf(",") + 1).trim() : t);
      l.imageUrl = block.match(/src="(https:\/\/pic\.nekretnine\.rs\/[^"]+)"/)?.[1] ?? null;
      const price = text.match(/€\s*([\d.\s]+?)\s*\/\s*mesec/i)?.[1];
      if (price) l.price = parseInt(price.replace(/[.\s]/g, ""), 10);
      const rooms = text.match(/(\d+(?:[.,]5)?)\s*sob[ae]\b/i)?.[1];
      if (rooms) l.rooms = parseFloat(rooms.replace(",", "."));
      fillFromText(l, `${t} ${text}`);
      out.push(l);
    }
    return out;
  },
};
