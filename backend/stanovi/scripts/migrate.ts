/**
 * CPT Stanovi - prebacivanje celog stanja (svi zapamćeni oglasi) iz jednog skladišta u drugo:
 *   npm run stanovi:migrate -- <odakle> <kuda> [putanja do JSON fajla]
 * odakle/kuda: file | blobs | supabase
 *   file      -> lokalni JSON (podrazumevano .data/stanovi-state.json)
 *   blobs     -> Netlify Blobs sajta (treba NETLIFY_SITE_ID i NETLIFY_AUTH_TOKEN u .env)
 *   supabase  -> Supabase (treba SUPABASE_URL i SUPABASE_SERVICE_ROLE_KEY u .env)
 * Primeri:
 *   npm run stanovi:migrate -- file blobs        (prvo objavljivanje: lokalno stanje -> Netlify)
 *   npm run stanovi:migrate -- blobs supabase    (kasnije: Netlify Blobs -> Supabase, pa STANOVI_STORAGE=supabase)
 */
import { existsSync } from "node:fs";
import { BlobsStore, FileStore, SupabaseStore } from "../lib/stores.js";
import type { Store } from "../lib/types.js";

if (existsSync(".env")) process.loadEnvFile(".env");
const [from, to, file = ".data/stanovi-state.json"] = process.argv.slice(2);

function open(kind: string | undefined): Store {
  if (kind === "file") return new FileStore(file);
  if (kind === "supabase") return new SupabaseStore();
  if (kind === "blobs") {
    const siteID = process.env.NETLIFY_SITE_ID;
    const token = process.env.NETLIFY_AUTH_TOKEN;
    if (!siteID || !token) throw new Error("Za blobs treba NETLIFY_SITE_ID i NETLIFY_AUTH_TOKEN u .env.");
    return new BlobsStore({ siteID, token });
  }
  throw new Error(`Nepoznato skladište "${kind}". Upotreba: stanovi:migrate -- <file|blobs|supabase> <file|blobs|supabase>`);
}

const source = open(from);
const target = open(to);
const state = await source.load();
const count = Object.keys(state.seen).length;
if (!state.initialized && count === 0) throw new Error(`"${from}" je prazno - nema šta da se prebaci.`);
await target.save(state);
const check = await target.load();
console.log(`Prebačeno ${from} -> ${to}: ${count} oglasa (u "${to}" sada ${Object.keys(check.seen).length}), initialized=${check.initialized}.`);
