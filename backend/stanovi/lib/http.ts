export const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

export async function getText(url: string, accept = "text/html"): Promise<string> {
  const res = await fetch(url, {
    headers: { "User-Agent": UA, Accept: accept, "Accept-Language": "sr-RS,sr;q=0.9,en;q=0.8" },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`${new URL(url).hostname} vratio ${res.status}`);
  return res.text();
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** "Dvosoban" -> 2, "Garsonjera" -> 0.5 ... */
export function roomsFromLabel(label: string | null | undefined): number | null {
  if (!label) return null;
  const n = normalize(label);
  const table: [string, number][] = [
    ["garsonjer", 0.5],
    ["jednoiposob", 1.5],
    ["jednosob", 1],
    ["dvoiposob", 2.5],
    ["dvosob", 2],
    ["troiposob", 3.5],
    ["trosob", 3],
    ["cetvoroiposob", 4.5],
    ["cetvorosob", 4],
    ["petosob", 5],
  ];
  for (const [k, v] of table) if (n.includes(k)) return v;
  return null;
}

const ROOM_LABELS: Record<string, string> = {
  "0.5": "Garsonjera",
  "1": "Jednosoban stan",
  "1.5": "Jednoiposoban stan",
  "2": "Dvosoban stan",
  "2.5": "Dvoiposoban stan",
  "3": "Trosoban stan",
  "3.5": "Troiposoban stan",
  "4": "Četvorosoban stan",
  "4.5": "Četvoroiposoban stan",
};

/** 2 -> "Dvosoban stan", 0.5 -> "Garsonjera" */
export function labelFromRooms(rooms: number | null): string | null {
  if (rooms == null || !Number.isFinite(rooms)) return null;
  return ROOM_LABELS[String(rooms)] ?? `${rooms} sobe`;
}

/** Mala slova, bez dijakritika (č->c, đ->dj...) radi poređenja naziva. */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/đ/g, "dj")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

/** Sprat iz zapisa tipa "PR", "SU", "VPR", "3" -> broj (suteren -1, prizemlje 0). */
export function parseFloor(s: string | null | undefined): number | null {
  if (s == null) return null;
  const t = normalize(String(s)).trim();
  if (/^(su|psu|suteren)/.test(t)) return -1;
  if (/^(pr|vpr|prizemlje|visoko)/.test(t)) return 0;
  const n = parseInt(t, 10);
  return Number.isFinite(n) ? n : null;
}
