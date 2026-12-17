import { BlobsStore, getDb, stateRows, useSupabase } from "./lib/stores.js";
import { criteria } from "./lib/config.js";

// CPT Stanovi: aktivni oglasi za stranu /apps/cpt-stanovi (samo čitanje).
// Čita iz Netlify Blobs, ili iz Supabase-a kad je STANOVI_STORAGE=supabase; oblik odgovora je isti.
const FIELDS = [
  "id", "source", "url", "title", "price", "price_before", "m2", "rooms", "structure", "floor", "total_floors",
  "furnished", "advertiser", "location", "district", "image_url", "posted_at", "duplicate_of", "first_seen", "last_seen",
] as const;
const LIMIT = 2000;

interface Payload {
  apartments: unknown[];
  lastRunAt: string | null;
  errors: string[];
}

async function fromSupabase(): Promise<Payload> {
  const db = getDb();
  const [rows, meta] = await Promise.all([
    db.from("apartments").select(FIELDS.join(", ")).is("removed_at", null).order("first_seen", { ascending: false }).limit(LIMIT),
    db.from("stanovi_meta").select("last_run_at, last_result").eq("id", 1).maybeSingle(),
  ]);
  const failed = [rows, meta].find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);
  return {
    apartments: rows.data ?? [],
    lastRunAt: meta.data?.last_run_at ?? null,
    errors: meta.data?.last_result?.errors ?? [],
  };
}

async function fromBlobs(): Promise<Payload> {
  const state = await new BlobsStore().load();
  const apartments = stateRows(state)
    .filter((r) => r.removed_at == null)
    .sort((a, b) => b.first_seen.localeCompare(a.first_seen))
    .slice(0, LIMIT)
    .map((r) => Object.fromEntries(FIELDS.map((f) => [f, r[f]])));
  return { apartments, lastRunAt: state.lastRunAt ?? null, errors: state.lastResult?.errors ?? [] };
}

export default async (request: Request) => {
  if (request.method !== "GET") return Response.json({ error: "Method not allowed." }, { status: 405 });
  try {
    const data = await (useSupabase() ? fromSupabase() : fromBlobs());
    return Response.json(
      { ...data, criteria: { minPrice: criteria.minPrice, maxPrice: criteria.maxPrice } },
      { headers: { "Cache-Control": "public, max-age=60" } },
    );
  } catch (error) {
    return Response.json({ error: (error as Error).message || "Listings could not be loaded." }, { status: 502 });
  }
};
