import { randomInt } from "node:crypto";

export const key = (s) => s.toLocaleLowerCase("sr");

/* Težina jela = broj ljudi koji su glasali za njega.
   Redosled je stalan (prvo ponuđena jela), da točak ne "skače" posle svakog glasa. */
export function tally(options, members, field = "picks") {
  const items = new Map(options.map((o) => [key(o.n), { n: o.n, e: o.e, who: [] }]));
  for (const m of members) {
    for (const pick of m[field] ?? []) {
      const k = key(pick);
      if (!items.has(k)) items.set(k, { n: pick, e: "🍽️", who: [] });
      items.get(k).who.push(m.name);
    }
  }
  return [...items.values()].filter((i) => i.who.length).map((i) => ({ ...i, w: i.who.length }));
}

export const RECENT_DAYS = 3;      // koliko dana se jelo računa kao "nedavno"

export const recentNames = (history = [], now = Date.now()) =>
  new Set(history.filter((h) => now - h.at < RECENT_DAYS * 864e5).map((h) => key(h.n)));

/* Svaki veto, kao i "nedavno jeli", prepolovi polje. Ništa ne ispada iz igre. */
export function penalize(items, members, wheelId, recent = new Set()) {
  return items.map((item) => {
    const veto = members.filter((m) => m.vetoes?.[wheelId] && key(m.vetoes[wheelId]) === key(item.n)).map((m) => m.name);
    const ate = recent.has(key(item.n));
    return { ...item, veto, recent: ate, w: item.w * 0.5 ** (veto.length + (ate ? 1 : 0)) };
  });
}

/* Server bira pobednika, pa svi u grupi vide isti rezultat.
   Šansa svakog jela = njegova težina / zbir svih težina. */
export function pickWinner(items) {
  let r = (randomInt(2 ** 32) / 2 ** 32) * items.reduce((sum, i) => sum + i.w, 0);
  const index = items.findIndex((i) => (r -= i.w) < 0);
  return index < 0 ? items.length - 1 : index;
}

/* gde unutar isečka točak staje (0.15 do 0.85) */
export const landingOffset = () => 0.15 + randomInt(7001) / 10000;
