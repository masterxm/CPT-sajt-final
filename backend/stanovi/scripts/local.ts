/**
 * CPT Stanovi - lokalno pokretanje jedne provere (iz foldera sajta):
 *   npm run stanovi:check            -> šalje na Telegram (treba .env sa TELEGRAM_BOT_TOKEN i TELEGRAM_CHAT_ID)
 *   npm run stanovi:check -- --dry   -> samo ispisuje u konzolu
 *   dodaj --reset     -> briše lokalno zapamćene oglase (ponaša se kao prvo pokretanje)
 *   dodaj --all       -> ispiše sve trenutne oglase koji odgovaraju kriterijumima
 *   dodaj --supabase  -> stanje iz Supabase-a umesto lokalnog fajla (treba SUPABASE_URL i SUPABASE_SERVICE_ROLE_KEY)
 */
import { existsSync, rmSync } from "node:fs";
import { FileStore, SupabaseStore } from "../lib/stores.js";
import { ConsoleNotifier, TelegramNotifier, formatListing } from "../lib/telegram.js";
import { runCheck, sources } from "../lib/check.js";
import { rejectReason } from "../lib/filter.js";

const args = new Set(process.argv.slice(2));
if (existsSync(".env")) process.loadEnvFile(".env");

const STATE = ".data/stanovi-state.json";
if (args.has("--reset")) rmSync(STATE, { force: true });

if (args.has("--all")) {
  const verbose = args.has("--verbose");
  for (const src of sources) {
    let list;
    try {
      list = await src.fetch();
    } catch (e) {
      console.log(`\n=== ${src.name}: GREŠKA ${(e as Error).message}`);
      continue;
    }
    const reasons: Record<string, number> = {};
    const ok = list.filter((l) => {
      const r = rejectReason(l);
      if (r) reasons[r] = (reasons[r] ?? 0) + 1;
      return !r;
    });
    console.log(`\n=== ${src.name}: preuzeto ${list.length}, odgovara ${ok.length}, odbijeno: ${JSON.stringify(reasons)}`);
    for (const l of ok)
      console.log(`  ✓ ${l.price}€ ${l.m2 ?? "?"}m² ${l.structure ?? ""} | ${l.location} | ${l.advertiser ?? ""} | ${l.url}`);
    if (verbose) {
      for (const l of list) if (rejectReason(l)) console.log(`  ✗ (${rejectReason(l)}) ${l.price}€ ${l.location}`);
      if (ok[0]) console.log("\nPrimer poruke:\n" + formatListing(ok[0], "new").replace(/<[^>]+>/g, ""));
    }
  }
  process.exit(0);
}

const token = process.env.TELEGRAM_BOT_TOKEN;
const chat = process.env.TELEGRAM_CHAT_ID;
const dry = args.has("--dry") || !token || !chat;
if (dry && !args.has("--dry")) console.log("(Nema TELEGRAM_BOT_TOKEN/TELEGRAM_CHAT_ID u .env - ispisujem u konzolu)");

const notifier = dry ? new ConsoleNotifier() : new TelegramNotifier(token!, chat!);
const store = args.has("--supabase") ? new SupabaseStore() : new FileStore(STATE);
const started = Date.now();
const result = await runCheck(store, notifier);
console.log(`\nRezultat (${Date.now() - started} ms):`, result);
