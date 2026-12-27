import type { CheckResult, Criteria, Listing, Notifier, SeenEntry, Source, State, Store } from "./types.js";
import { matches } from "./filter.js";
import { formatDuplicate, formatListing } from "./telegram.js";
import { criteria as defaultCriteria, DISABLED_SOURCES, EMAIL_LISTING_DAYS, ERROR_ALERT_COOLDOWN_HOURS, FORGET_AFTER_DAYS, MAX_MESSAGES_PER_RUN } from "./config.js";
import { areaStems, findDuplicate } from "./dedup.js";
import { fourzida } from "./sources/fourzida.js";
import { kupujemprodajem } from "./sources/kupujemprodajem.js";
import { cityexpert } from "./sources/cityexpert.js";
import { oglasi } from "./sources/oglasi.js";
import { emailSource } from "./sources/email.js";
import { haloEmail, nekretnineEmail } from "./sources/emailParsers.js";

export type { CheckResult };

const allSources: Source[] = [
  fourzida,
  kupujemprodajem,
  cityexpert,
  oglasi,
  emailSource([haloEmail, nekretnineEmail]), // Halo oglasi i nekretnine.rs preko mejl obaveštenja
];

/** Izvori koji se proveravaju (bez onih iz DISABLED_SOURCES u config.ts). */
export const sources = allSources.filter((s) => !DISABLED_SOURCES.includes(s.name));

const DAY_MS = 86400_000;
const key = (l: Listing) => `${l.source}:${l.id}`;

/** Upisuje najnovije podatke oglasa u zapamćeni unos (cena se menja posebno, zbog obaveštenja o sniženju). */
function track(e: SeenEntry, l: Listing, now: string) {
  e.listing = l;
  e.lastSeen = now;
  e.removedAt = null;
  e.m2 = l.m2;
  e.rooms = l.rooms;
  e.area = areaStems(l.location);
  e.source = l.source;
  e.url = l.url;
}

function entry(l: Listing, now: string, duplicateOf?: string): SeenEntry {
  const e: SeenEntry = { price: l.price, firstSeen: now, ...(duplicateOf ? { duplicateOf } : {}) };
  track(e, l, now);
  return e;
}

/** maxMessages = najviše poruka po pokretanju (Stanovi+ ne šalje poruke, pa nema ograničenja). */
export async function runCheck(
  store: Store,
  notifier: Notifier,
  c: Criteria = defaultCriteria,
  maxMessages = MAX_MESSAGES_PER_RUN,
): Promise<CheckResult> {
  const state: State = await store.load();
  const firstRun = !state.initialized;
  const errors: string[] = [];
  const all: Listing[] = [];
  const completeOk = new Set<string>(); // izvori koji su uspešno vratili celu ponudu

  // Svi sajtovi paralelno; greška na jednom ne zaustavlja ostale.
  const results = await Promise.allSettled(sources.map((s) => s.fetch(c)));
  for (const [i, r] of results.entries()) {
    const src = sources[i];
    if (r.status === "fulfilled") {
      all.push(...r.value);
      if (src.complete !== false) completeOk.add(src.name);
    } else {
      const msg = `${src.name}: ${(r.reason as Error)?.message ?? r.reason}`;
      errors.push(msg);
      const last = state.lastErrorAlert[src.name];
      const cooldownMs = ERROR_ALERT_COOLDOWN_HOURS * 3600_000;
      if (!firstRun && (!last || Date.now() - Date.parse(last) > cooldownMs)) {
        await notifier.send(`⚠️ Sajt <b>${src.name}</b> trenutno ne radi u pretrazi:\n${msg}`).catch(() => {});
        state.lastErrorAlert[src.name] = new Date().toISOString();
      }
    }
  }

  // Isti oglas može doći dva puta (npr. na dve strane rezultata).
  const good = [...new Map(all.filter((l) => matches(l, c)).map((l) => [key(l), l])).values()];
  const now = new Date().toISOString();
  const changed = new Set<string>();

  /** Ažurira podatke svih viđenih oglasa, označava nestale i briše stare, pa sve čuva. */
  const finish = async (result: CheckResult) => {
    const goodKeys = new Set<string>();
    for (const l of good) {
      const k = key(l);
      goodKeys.add(k);
      const e = state.seen[k];
      if (!e) continue; // nov oglas koji nije stigao da se pošalje: ide u sledećem krugu
      track(e, l, now);
      // Povećanje cene samo zapamtimo, bez poruke.
      if (l.price != null && e.price != null && l.price > e.price) {
        e.price = l.price;
        e.priceBefore = null;
      }
      changed.add(k);
    }

    const completeNames = new Set(sources.filter((s) => s.complete !== false).map((s) => s.name));
    for (const [k, e] of Object.entries(state.seen)) {
      const last = Date.parse(e.lastSeen ?? e.firstSeen);
      if (Date.now() - last > FORGET_AFTER_DAYS * DAY_MS) {
        delete state.seen[k];
        changed.add(k);
        continue;
      }
      if (e.removedAt || goodKeys.has(k)) continue;
      const fromSite = e.source != null && completeNames.has(e.source);
      // Sajt je uspešno pretražen a oglasa nema (skinut ili više ne odgovara);
      // za oglase iz mejla ne znamo kad su skinuti, pa važe EMAIL_LISTING_DAYS dana.
      const gone = fromSite
        ? completeOk.has(e.source!)
        : Date.now() - last > EMAIL_LISTING_DAYS * DAY_MS;
      if (gone) {
        e.removedAt = now;
        changed.add(k);
      }
    }

    state.lastRunAt = now;
    state.lastResult = result;
    await store.save(state, changed);
    return result;
  };

  if (firstRun) {
    for (const l of good) {
      state.seen[key(l)] = entry(l, now, findDuplicate(l, state.seen)?.[0]);
      changed.add(key(l));
    }
    state.initialized = true;
    await notifier.send(
      `✅ Praćenje stanova je pokrenuto.\nTrenutno ${good.length} oglasa odgovara kriterijumima (njih ne šaljem). Od sada javljam samo nove oglase i sniženja cena.`,
    );
    return finish({ firstRun, fetched: all.length, matching: good.length, sentNew: 0, sentDuplicates: 0, sentDrops: 0, pending: 0, errors });
  }

  const fresh = good.filter((l) => !state.seen[key(l)]);
  const drops = good.filter((l) => {
    const s = state.seen[key(l)];
    return s && s.price != null && l.price != null && l.price < s.price;
  });

  let budget = maxMessages;
  let sentNew = 0;
  let sentDuplicates = 0;
  let sentDrops = 0;

  for (const l of fresh) {
    if (budget <= 0) break;
    const k = key(l);
    const dup = findDuplicate(l, state.seen);
    if (dup) {
      const [origKey, orig] = dup;
      const rootKey = orig.duplicateOf ?? origKey;
      await notifier.send(formatDuplicate(l, state.seen[rootKey] ?? orig));
      state.seen[k] = entry(l, now, rootKey);
      sentDuplicates++;
    } else {
      await notifier.send(formatListing(l, "new"), l.imageUrl);
      state.seen[k] = entry(l, now);
      sentNew++;
    }
    await store.save(state, [k]); // čuvamo posle svake poruke da ne bi bilo duplikata ako funkcija istekne
    budget--;
  }
  for (const l of drops) {
    if (budget <= 0) break;
    const k = key(l);
    const e = state.seen[k];
    await notifier.send(formatListing(l, "drop", e.price), l.imageUrl);
    e.priceBefore = e.price;
    e.price = l.price;
    track(e, l, now);
    await store.save(state, [k]);
    sentDrops++;
    budget--;
  }

  return finish({
    firstRun,
    fetched: all.length,
    matching: good.length,
    sentNew,
    sentDuplicates,
    sentDrops,
    pending: fresh.length - sentNew - sentDuplicates + (drops.length - sentDrops),
    errors,
  });
}
