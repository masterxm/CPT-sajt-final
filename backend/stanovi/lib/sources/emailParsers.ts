import type { Listing } from "../types.js";
import { roomsFromLabel } from "../http.js";
import { links, type EmailParser } from "./email.js";

/**
 * Početni (opšti) čitači: oglas se prepoznaje po obliku linka, a cena/kvadratura/lokacija
 * se traže u tekstu linkova tog oglasa. Doteraće se kad stignu pravi mejlovi sa oglasima.
 */

function base(source: string, id: string, url: string): Listing {
  return {
    source, id, url, title: "Stan", price: null, previousPrice: null, m2: null, rooms: null, structure: null,
    floor: null, totalFloors: null, groundFloor: false, atticFloor: false, furnished: null, petsAllowed: null,
    advertiser: null, location: "", createdAt: null, imageUrl: null, extra: null,
  };
}

function fillFromText(l: Listing, text: string) {
  const price = text.match(/(\d{1,3}(?:[.\s]\d{3})*|\d+)\s*(?:€|EUR)/i)?.[1];
  if (price && l.price == null) l.price = parseInt(price.replace(/[.\s]/g, ""), 10);
  const m2 = text.match(/(\d+(?:[.,]\d+)?)\s*m(?:2|²)/i)?.[1];
  if (m2 && l.m2 == null) l.m2 = parseFloat(m2.replace(",", "."));
  const struct = text.match(/(garsonjera|[a-zčćšžđ]*soban)/i)?.[1];
  if (struct && l.rooms == null) {
    l.rooms = roomsFromLabel(struct);
    l.structure = struct;
  }
}

/** Lokacija iz putanje linka: "/izdavanje-stanova/novi-beograd-blok-29/..." -> "novi beograd blok 29" */
const slugText = (url: string) =>
  new URL(url).pathname.split("/").filter((p) => p && !/^\d+$/.test(p)).slice(1, -1).join(" ").replace(/-/g, " ");

function genericParser(source: string, from: RegExp, linkRe: RegExp): EmailParser {
  return {
    source,
    from,
    parse(html) {
      const byId = new Map<string, Listing>();
      for (const { href, text } of links(html)) {
        const m = href.match(linkRe);
        if (!m) continue;
        const id = m[1];
        const l = byId.get(id) ?? base(source, id, href.split("?")[0]);
        if (text.length > l.title.length && !/^(pogledaj|detaljnije|vidi)/i.test(text)) l.title = text;
        fillFromText(l, text);
        if (!l.location) l.location = slugText(l.url);
        byId.set(id, l);
      }
      return [...byId.values()];
    },
  };
}

export const haloEmail = genericParser(
  "halooglasi",
  /halooglasi/i,
  /halooglasi\.com\/nekretnine\/[^?#]*\/(\d{10,})/i,
);

export const nekretnineEmail = genericParser(
  "nekretnine",
  /nekretnine\.rs/i,
  /nekretnine\.rs\/stambeni-objekti\/[^?#]*\/([A-Za-z0-9_-]{6,})\/?(?:[?#]|$)/i,
);
