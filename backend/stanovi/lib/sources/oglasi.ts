import type { Listing, Source } from "../types.js";
import { criteria } from "../config.js";
import { getText, normalize, roomsFromLabel, sleep } from "../http.js";

/** oglasi.rs: klasičan HTML, svaka kartica oglasa je <article>. */
const BASE = "https://www.oglasi.rs";
const MAX_PAGES = 6;

/** Putanje lokacija na oglasi.rs */
export const OGLASI_SLUGS = ["novi-beograd-beograd", "zemun-beograd", "banovo-brdo-cukarica-beograd"];

const decode = (s: string) =>
  s
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
const text = (html: string) => decode(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

/** "1.800,00 EUR" -> 1800 (EUR); dinari se preračunavaju */
function parsePrice(s: string | undefined): number | null {
  if (!s) return null;
  const m = s.match(/([\d.]+(?:,\d+)?)\s*(EUR|€|RSD|din)/i);
  if (!m) return null;
  const n = parseFloat(m[1].replace(/\./g, "").replace(",", "."));
  return /rsd|din/i.test(m[2]) ? Math.round(n / 117) : n;
}

function parseArticle(a: string): Listing | null {
  const href = a.match(/href="(\/oglas\/([^/"]+)\/[^"]*)"/);
  if (!href) return null;
  const t = text(a);
  const cats = [...a.matchAll(/itemprop="category"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => text(m[1]));
  const loc = cats.slice(cats.findIndex((c) => normalize(c) === "beograd")).reverse().join(", ");
  const sobnost = t.match(/Sobnost:\s*([A-Za-zČĆŽŠĐčćžšđ]+)/)?.[1] ?? null;
  const opremljenost = normalize(t.match(/Opremljenost:\s*([A-Za-zČĆŽŠĐčćžšđ ]+?)(?=\s+[A-ZČĆŽŠĐ][a-zčćžšđ]+:|$)/)?.[1] ?? "");
  const m2 = t.match(/Kvadratura:\s*([\d.,]+)\s*m/)?.[1];
  const priceHtml = a.match(/class="text-price"[^>]*>([\s\S]*?)<\/span>/)?.[1];
  return {
    source: "oglasi",
    id: href[2],
    url: BASE + href[1],
    title: text(a.match(/<h2[^>]*>([\s\S]*?)<\/h2>/)?.[1] ?? "") || "Stan",
    price: parsePrice(priceHtml ? text(priceHtml) : undefined),
    previousPrice: null,
    m2: m2 && parseFloat(m2.replace(",", ".")) > 0 ? parseFloat(m2.replace(",", ".")) : null,
    rooms: roomsFromLabel(sobnost),
    structure: sobnost,
    floor: null,
    totalFloors: null,
    groundFloor: false,
    atticFloor: false,
    furnished: opremljenost.startsWith("delimicno") || opremljenost.startsWith("polu")
      ? "semi"
      : opremljenost.startsWith("namesten")
        ? "yes"
        : opremljenost.startsWith("nenamesten") || opremljenost.startsWith("prazan")
          ? "no"
          : null,
    petsAllowed: null,
    advertiser: /Reg\.\s*br\./i.test(t) ? "agencija" : null,
    location: loc || cats.slice(-2).reverse().join(", "),
    createdAt: a.match(/<time datetime="([^"]+)"/)?.[1] ?? null,
    imageUrl: a.match(/<img src="([^"]+)"/)?.[1] ?? null,
    extra: null,
  };
}

export const oglasi: Source = {
  name: "oglasi",
  async fetch(c = criteria) {
    const out = new Map<string, Listing>();
    const slugs = [...OGLASI_SLUGS, ...(c.extraAreas ?? []).flatMap((a) => (a.oglasiSlug ? [a.oglasiSlug] : []))];
    for (const slug of slugs) {
      for (let page = 1; page <= MAX_PAGES; page++) {
        const p = new URLSearchParams({ "pr[c]": "EUR" });
        if (c.maxPrice != null) p.set("pr[e]", String(c.maxPrice));
        if (c.minPrice != null) p.set("pr[s]", String(c.minPrice));
        if (page > 1) p.set("p", String(page));
        const html = await getText(`${BASE}/nekretnine/izdavanje-stanova/${slug}?${p}`);
        const arts = [...html.matchAll(/<article[\s\S]*?<\/article>/g)].map((m) => parseArticle(m[0]));
        let added = 0;
        for (const l of arts) if (l && !out.has(l.id)) (out.set(l.id, l), added++);
        if (added === 0 || !html.includes(`p=${page + 1}`)) break;
        await sleep(400);
      }
      await sleep(400);
    }
    return [...out.values()];
  },
};
