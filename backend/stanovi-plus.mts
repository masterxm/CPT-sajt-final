import { BlobsStore, stateRows } from "./stanovi/lib/stores.js";
import { plusCriteria } from "./stanovi/lib/config.js";

// CPT Stanovi+: aktivni oglasi do 700 € sa koordinatama, za stranu /apps/cpt-stanovi-plus (samo čitanje).
// Isti oblik odgovora kao /.netlify/functions/stanovi, plus lat/lng po oglasu.
const FIELDS = [
  "id", "source", "url", "title", "price", "price_before", "m2", "rooms", "structure", "floor", "total_floors",
  "furnished", "advertiser", "location", "district", "image_url", "posted_at", "duplicate_of", "first_seen", "last_seen",
] as const;
const LIMIT = 2000;

export default async (request: Request) => {
  if (request.method !== "GET") return Response.json({ error: "Method not allowed." }, { status: 405 });
  try {
    const state = await new BlobsStore(undefined, "stanovi-plus").load();
    const apartments = stateRows(state)
      .filter((r) => r.removed_at == null)
      .sort((a, b) => b.first_seen.localeCompare(a.first_seen))
      .slice(0, LIMIT)
      .map((r) => {
        const geo = state.seen[r.id]?.geo;
        return { ...Object.fromEntries(FIELDS.map((f) => [f, r[f]])), lat: geo?.lat ?? null, lng: geo?.lng ?? null };
      });
    return Response.json(
      {
        apartments,
        lastRunAt: state.lastRunAt ?? null,
        errors: state.lastResult?.errors ?? [],
        criteria: { minPrice: plusCriteria.minPrice, maxPrice: plusCriteria.maxPrice },
      },
      { headers: { "Cache-Control": "public, max-age=60" } },
    );
  } catch (error) {
    return Response.json({ error: (error as Error).message || "Listings could not be loaded." }, { status: 502 });
  }
};
