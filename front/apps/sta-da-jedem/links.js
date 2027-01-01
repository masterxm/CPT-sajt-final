import { PLACES } from "./places.js";
import { sameName } from "./meals.js";

const maps = (s) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s.trim())}`;
const search = (s) => `https://www.google.com/search?q=${encodeURIComponent(s)}`;

/* šta ponuditi posle vrtnje: za mesto zavisi i od toga šta se jede (dish) */
export function linksFor(wheel, winner, dish) {
  if (wheel === "sta") return [
    { label: "Nađi u blizini", href: maps(winner.n) },
    { label: "Nađi recept", href: search(`${winner.n} recept`) },
  ];
  const known = PLACES.find((p) => sameName(p.n, winner.n));
  if (known?.url) return [{ label: `Otvori ${known.n}`, href: known.url }];
  if (sameName(winner.n, "Kod kuće")) return [{ label: "Nađi recept", href: search(`${dish?.n ?? "ručak"} recept`) }];
  if (sameName(winner.n, "Restoran")) return [{ label: "Restorani u blizini", href: maps(`restoran ${dish?.n ?? ""}`) }];
  return [{ label: "Nađi na mapi", href: maps(winner.n) }];
}
