import type { Config } from "@netlify/functions";
import { getStore } from "@netlify/blobs";
import { runCheck } from "./stanovi/lib/check.js";
import { plusCriteria } from "./stanovi/lib/config.js";
import { geocodeState, type GeoCache } from "./stanovi/lib/geocode.js";
import { GEO_SEED } from "./stanovi/lib/geo-seed.js";
import { BlobsStore } from "./stanovi/lib/stores.js";
import type { Notifier } from "./stanovi/lib/types.js";

// CPT Stanovi+: isto kao stanovi-check, ali cena do 700 €, bez Telegram poruka i sa koordinatama za mapu.
// Svoje stanje drži u Netlify Blobs store-u "stanovi-plus" (ne dira CPT Stanovi).
const PLUS_STORE = "stanovi-plus";
const GEO_CACHE_KEY = "geocache";
// Zakazana funkcija ima 30 s; geokodiranje radi dok ima vremena, ostatak ide u sledećem krugu.
const TIME_BUDGET_MS = 24_000;

const silent: Notifier = { send: async () => {} };

export default async () => {
  const started = Date.now();
  try {
    const store = new BlobsStore(undefined, PLUS_STORE);
    const result = await runCheck(store, silent, plusCriteria, Infinity);

    const blobs = getStore({ name: PLUS_STORE, consistency: "strong" });
    const saved = ((await blobs.get(GEO_CACHE_KEY, { type: "json" })) ?? {}) as GeoCache;
    const cache: GeoCache = { ...GEO_SEED, ...saved };
    const state = await store.load();
    const geo = await geocodeState(state, cache, started + TIME_BUDGET_MS);
    if (geo.requests) await blobs.setJSON(GEO_CACHE_KEY, cache);
    if (geo.changed.length) await store.save(state);

    const summary = { ...result, geocoded: geo.changed.length, geoRequests: geo.requests, geoError: geo.error };
    console.log(`Stanovi+ check (${Date.now() - started} ms):`, JSON.stringify(summary));
    return Response.json(summary);
  } catch (err) {
    console.error("Stanovi+ check failed:", err);
    return Response.json({ error: (err as Error).message }, { status: 500 });
  }
};

// Na svakih 6 sati (00:15, 06:15, 12:15, 18:15 UTC), između dve provere CPT Stanovi (:00 i :30),
// da se sajtovi ne pretražuju dvaput u istom trenutku
export const config: Config = {
  schedule: "15 */6 * * *",
};
