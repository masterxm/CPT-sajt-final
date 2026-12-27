import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getStore } from "@netlify/blobs";
import type { Listing, SeenEntry, State, Store } from "./types.js";
import { districtOf } from "./locations.js";

export const emptyState = (): State => ({ initialized: false, seen: {}, lastErrorAlert: {} });

/**
 * Gde se čuva stanje na Netlify-ju: STANOVI_STORAGE=supabase -> Supabase, inače Netlify Blobs.
 * (Ne gledamo samo SUPABASE_* ključeve jer ih koriste i drugi projekti na sajtu.)
 */
export const useSupabase = () => process.env.STANOVI_STORAGE?.toLowerCase() === "supabase";
export const defaultStore = (): Store => (useSupabase() ? new SupabaseStore() : new BlobsStore());

/** Stanje u Netlify Blobs: ceo State kao jedan JSON (store "stanovi", ključ "state"). */
export class BlobsStore implements Store {
  private blobs;
  /**
   * Bez argumenata radi unutar Netlify funkcije; van nje treba siteID + token (Netlify personal access token).
   * name = ime Blobs store-a ("stanovi-plus" za CPT Stanovi+).
   */
  constructor(remote?: { siteID: string; token: string }, name = "stanovi") {
    this.blobs = getStore({ name, consistency: "strong", ...remote });
  }
  async load(): Promise<State> {
    const data = await this.blobs.get("state", { type: "json" });
    return data ? { ...emptyState(), ...data } : emptyState();
  }
  async save(state: State) {
    await this.blobs.setJSON("state", state);
  }
}

/** Oglasi iz State-a u obliku redova tabele apartments (isti oblik koji API vraća strani). */
export const stateRows = (state: State) => Object.entries(state.seen).map(([id, e]) => toRow(id, e));

/** Lokalno skladište u JSON fajlu (za testiranje na računaru). */
export class FileStore implements Store {
  constructor(private path: string) {}
  async load(): Promise<State> {
    try {
      return { ...emptyState(), ...JSON.parse(await readFile(this.path, "utf8")) };
    } catch {
      return emptyState();
    }
  }
  async save(state: State) {
    await mkdir(dirname(this.path), { recursive: true });
    await writeFile(this.path, JSON.stringify(state, null, 2), "utf8");
  }
}

/** Supabase klijent sa service role ključem (isti env kao ostali projekti na sajtu). */
export function getDb(): SupabaseClient {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Database is not configured: set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
  return createClient(url, key, { auth: { persistSession: false } });
}

const TABLE = "apartments";
const META = "stanovi_meta";
const CHUNK = 500;

/** Kolone tabele apartments (vidi supabase/stanovi.sql). */
interface Row {
  id: string;
  source: string | null;
  url: string | null;
  title: string | null;
  price: number | null;
  price_before: number | null;
  m2: number | null;
  rooms: number | null;
  structure: string | null;
  floor: number | null;
  total_floors: number | null;
  furnished: string | null;
  pets_allowed: boolean | null;
  advertiser: string | null;
  location: string | null;
  district: string | null;
  image_url: string | null;
  extra: string | null;
  posted_at: string | null;
  area: string[];
  duplicate_of: string | null;
  first_seen: string;
  last_seen: string | null;
  removed_at: string | null;
}

function toRow(id: string, e: SeenEntry): Row {
  const l = e.listing;
  return {
    id,
    source: e.source ?? l?.source ?? null,
    url: e.url ?? l?.url ?? null,
    title: l?.title ?? null,
    price: e.price,
    price_before: e.priceBefore ?? null,
    m2: e.m2 ?? null,
    rooms: e.rooms ?? null,
    structure: l?.structure ?? null,
    floor: l?.floor ?? null,
    total_floors: l?.totalFloors ?? null,
    furnished: l?.furnished ?? null,
    pets_allowed: l?.petsAllowed ?? null,
    advertiser: l?.advertiser ?? null,
    location: l?.location ?? null,
    district: l ? districtOf(l.location) : null,
    image_url: l?.imageUrl ?? null,
    extra: l?.extra ?? null,
    posted_at: l?.createdAt && !Number.isNaN(Date.parse(l.createdAt)) ? new Date(l.createdAt).toISOString() : null,
    area: e.area ?? [],
    duplicate_of: e.duplicateOf ?? null,
    first_seen: e.firstSeen,
    last_seen: e.lastSeen ?? null,
    removed_at: e.removedAt ?? null,
  };
}

function fromRow(r: Row): SeenEntry {
  const listing: Listing = {
    source: r.source ?? "",
    id: r.id.slice(r.id.indexOf(":") + 1),
    url: r.url ?? "",
    title: r.title ?? "",
    price: r.price,
    previousPrice: null,
    m2: r.m2,
    rooms: r.rooms,
    structure: r.structure,
    floor: r.floor,
    totalFloors: r.total_floors,
    groundFloor: r.floor === 0,
    atticFloor: false,
    furnished: r.furnished,
    petsAllowed: r.pets_allowed,
    advertiser: r.advertiser === "agencija" || r.advertiser === "vlasnik" ? r.advertiser : null,
    location: r.location ?? "",
    createdAt: r.posted_at,
    imageUrl: r.image_url,
    extra: r.extra,
  };
  return {
    price: r.price == null ? null : Number(r.price),
    firstSeen: r.first_seen,
    m2: r.m2 == null ? null : Number(r.m2),
    rooms: r.rooms == null ? null : Number(r.rooms),
    area: r.area ?? [],
    source: r.source ?? undefined,
    url: r.url ?? undefined,
    ...(r.duplicate_of ? { duplicateOf: r.duplicate_of } : {}),
    listing,
    lastSeen: r.last_seen ?? undefined,
    removedAt: r.removed_at,
    priceBefore: r.price_before == null ? null : Number(r.price_before),
  };
}

/** Stanje u Supabase-u: jedan red po oglasu u "apartments" + jedan red "stanovi_meta". */
export class SupabaseStore implements Store {
  constructor(private db: SupabaseClient = getDb()) {}

  async load(): Promise<State> {
    const meta = await this.db.from(META).select("*").eq("id", 1).maybeSingle();
    if (meta.error) throw new Error(`${META}: ${meta.error.message}`);
    const state = emptyState();
    state.initialized = !!meta.data?.initialized;
    state.lastErrorAlert = meta.data?.last_error_alert ?? {};
    for (let from = 0; ; from += 1000) {
      const { data, error } = await this.db.from(TABLE).select("*").order("id").range(from, from + 999);
      if (error) throw new Error(`${TABLE}: ${error.message}`);
      for (const r of data as Row[]) state.seen[r.id] = fromRow(r);
      if (data.length < 1000) break;
    }
    return state;
  }

  async save(state: State, keys?: Iterable<string>) {
    const ids = keys ? [...new Set(keys)] : Object.keys(state.seen);
    const rows = ids.filter((id) => state.seen[id]).map((id) => toRow(id, state.seen[id]));
    const gone = ids.filter((id) => !state.seen[id]);
    for (let i = 0; i < rows.length; i += CHUNK) {
      const { error } = await this.db.from(TABLE).upsert(rows.slice(i, i + CHUNK), { onConflict: "id" });
      if (error) throw new Error(`${TABLE} upsert: ${error.message}`);
    }
    for (let i = 0; i < gone.length; i += CHUNK) {
      const { error } = await this.db.from(TABLE).delete().in("id", gone.slice(i, i + CHUNK));
      if (error) throw new Error(`${TABLE} delete: ${error.message}`);
    }
    const { error } = await this.db.from(META).upsert({
      id: 1,
      initialized: state.initialized,
      last_error_alert: state.lastErrorAlert,
      last_run_at: state.lastRunAt ?? null,
      last_result: state.lastResult ?? null,
    });
    if (error) throw new Error(`${META} upsert: ${error.message}`);
  }
}
