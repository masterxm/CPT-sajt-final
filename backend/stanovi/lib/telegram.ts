import type { Listing, Notifier, SeenEntry } from "./types.js";
import { locationUnverified } from "./filter.js";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export const SOURCE_LABEL: Record<string, string> = {
  "4zida": "4zida.rs",
  kp: "KupujemProdajem",
  cityexpert: "City Expert",
  oglasi: "oglasi.rs",
  halooglasi: "Halo oglasi",
  nekretnine: "nekretnine.rs",
};
const label = (s: string | undefined) => (s ? SOURCE_LABEL[s] ?? s : "?");

/** Kratka poruka kad se već javljen stan pojavi i na drugom sajtu. */
export function formatDuplicate(l: Listing, original: SeenEntry): string {
  const when = new Date(original.firstSeen).toLocaleDateString("sr-RS", { timeZone: "Europe/Belgrade" });
  return [
    `🔁 Isti stan i na <b>${esc(label(l.source))}</b>: ${l.price} € · ${l.m2} m² · ${esc(l.location)}`,
    `<a href="${esc(l.url)}">Otvori na ${esc(label(l.source))}</a>` +
      (original.url ? ` · <a href="${esc(original.url)}">prvi oglas (${esc(label(original.source))}, ${when})</a>` : ""),
  ].join("\n");
}

const FURNISHED: Record<string, string> = { yes: "namešten", no: "prazan", semi: "polunamešten" };

function floorLabel(floor: number, total: number | null): string {
  const f = floor < 0 ? "suteren" : floor === 0 ? "prizemlje" : `${floor}. sprat`;
  return total ? `${f} (od ${total})` : f;
}

export function formatListing(l: Listing, kind: "new" | "drop", oldPrice?: number | null): string {
  const head =
    kind === "drop"
      ? `📉 <b>Snižena cena</b>: ${oldPrice} → ${l.price} €`
      : `🏠 <b>Novi oglas</b> (${esc(label(l.source))})`;
  const facts = [
    l.price != null ? `💶 ${l.price} €` : null,
    l.m2 != null ? `📐 ${l.m2} m²` : null,
    l.structure ? esc(l.structure) : null,
  ]
    .filter(Boolean)
    .join("  ·  ");
  const details = [
    l.floor != null ? floorLabel(l.floor, l.totalFloors) : null,
    l.furnished ? FURNISHED[l.furnished] ?? l.furnished : null,
    l.advertiser,
    l.petsAllowed ? "ljubimci OK" : null,
  ]
    .filter(Boolean)
    .join(", ");
  return [
    head,
    `<b>${esc(l.title)}</b>`,
    `📍 ${esc(l.location)}`,
    locationUnverified(l) ? "⚠️ Lokacija nije proverena (iz mejla se ne vidi), proveri u oglasu" : null,
    facts,
    details ? esc(details) : null,
    `<a href="${esc(l.url)}">Otvori oglas</a>`,
  ]
    .filter(Boolean)
    .join("\n");
}

export class TelegramNotifier implements Notifier {
  constructor(
    private token: string,
    private chatId: string,
  ) {}

  private async call(method: string, body: Record<string, unknown>) {
    const res = await fetch(`https://api.telegram.org/bot${this.token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: this.chatId, parse_mode: "HTML", ...body }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`Telegram ${method}: ${res.status} ${await res.text()}`);
  }

  async send(text: string, imageUrl?: string | null) {
    if (imageUrl) {
      try {
        await this.call("sendPhoto", { photo: imageUrl, caption: text });
        return;
      } catch {
        // slika nije prošla (npr. format), pošalji samo tekst
      }
    }
    await this.call("sendMessage", { text, link_preview_options: { is_disabled: true } });
  }
}

/** Za lokalno testiranje: ispisuje poruke u konzolu umesto slanja. */
export class ConsoleNotifier implements Notifier {
  async send(text: string, imageUrl?: string | null) {
    console.log("\n─────────────\n" + text.replace(/<[^>]+>/g, "") + (imageUrl ? `\n[slika] ${imageUrl}` : ""));
  }
}
