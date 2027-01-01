import { createHash, randomBytes, randomInt } from "node:crypto";
import { NameTaken } from "./store.js";
import { key, tally, penalize, recentNames, pickWinner, landingOffset } from "./tally.js";
import { MODES, startGame, spinGame, resolveGame } from "./game.js";
import { PLACES } from "../../../front/apps/sta-da-jedem/places.js";

/* API za grupe. store je baza (vidi store.js); vraća funkciju Request -> Response. */
const MAX_PICKS = 3;        // koliko jela jedna osoba može da izabere
const MAX_PLACES = 2;       // koliko mesta na točku "Odakle?"
const MAX_MEMBERS = 200;
const MAX_ITEMS = 30;              // različitih jela na grupnom točku
const MAX_BODY = 4096;             // znakova u telu zahteva
const KEEP_DAYS = 90;              // Supabase: brišu se grupe koje ovoliko dana niko nije koristio

/* ---------- pomoćne funkcije ---------- */
class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (status, message) => { throw new HttpError(status, message); };

const clean = (s, max = 24) => typeof s === "string"
  ? s.replace(/[\p{Cc}\u200B\u202A-\u202E\u2066-\u2069]/gu, " ").replace(/\s+/g, " ").trim().slice(0, max)
  : "";
const sha = (s) => createHash("sha256").update(s).digest("hex");
const validKey = (s) => typeof s === "string" && /^[A-Za-z0-9_-]{20,64}$/.test(s);
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newCode = () => Array.from({ length: 10 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

/* Brojač živi u jednoj instanci funkcije, pa je ovo samo gruba zaštita od preterivanja. */
function rateLimit(max, windowMs) {
  const hits = new Map();
  return (ip) => {
    const now = Date.now();
    if (hits.size > 10000) hits.clear();
    let h = hits.get(ip);
    if (!h || now > h.reset) hits.set(ip, (h = { n: 0, reset: now + windowMs }));
    if (++h.n > max) fail(429, "Previše zahteva. Sačekaj malo pa probaj ponovo.");
  };
}
const createLimit = rateLimit(20, 60 * 60 * 1000);
/* cela velika grupa često deli jednu IP adresu (kancelarija), pa su granice široke */
const writeLimit = rateLimit(1200, 60 * 1000);
const readLimit = rateLimit(20000, 60 * 1000);

/* dva točka u grupi i kolone u kojima žive */
const WHEELS = {
  sta:    { id: "sta",    pick: "picks",  options: "options",       spin: "spin",       count: "spin_count",       max: MAX_PICKS },
  odakle: { id: "odakle", pick: "places", options: "place_options", spin: "place_spin", count: "place_spin_count", max: MAX_PLACES },
};
const wheelOf = (req) => (Object.hasOwn(WHEELS, req.query.wheel) ? WHEELS[req.query.wheel] : fail(400, "Nepoznat točak."));

const cleanOptions = (list, limit) => {
  const seen = new Set();
  return (Array.isArray(list) ? list : [])
    .slice(0, limit)
    .map((o) => ({ n: clean(o?.n), e: clean(o?.e, 8) || "🍽️" }))
    .filter((o) => o.n && !seen.has(key(o.n)) && seen.add(key(o.n)));
};
/* grupe napravljene pre ove izmene nemaju svoj spisak mesta */
const optionsOf = (g, wheel) => (wheel === WHEELS.odakle && !g.place_options.length
  ? PLACES.map(({ n, e }) => ({ n, e })) : g[wheel.options]);

function wheelItems(g, wheel, members) {
  const options = optionsOf(g, wheel);
  let items = tally(options, members, wheel.pick);
  /* ako niko nije birao odakle, sva mesta imaju istu šansu */
  if (!items.length && wheel === WHEELS.odakle) items = options.map((o) => ({ ...o, who: [], w: 1 }));
  return penalize(items, members, wheel.id, wheel === WHEELS.sta ? recentNames(g.history) : undefined);
}

const json = (data, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

export function createApi(store) {
  const routes = [];
  /* "/groups/:code/vote" -> regularni izraz sa imenovanim delovima */
  const route = (method, path, limit, run) => routes.push({
    method, limit, run, pattern: new RegExp(`^${path.replace(/:(\w+)/g, "(?<$1>[^/]+)")}/?$`),
  });

  async function group(req) {
    const code = String(req.params.code);
    const g = /^[A-Z2-9]{10}$/.test(code) && (await store.getGroup(code));
    return g || fail(404, "Ova grupa ne postoji ili je istekla.");
  }
  async function adminGroup(req) {
    const g = await group(req);
    if (sha(req.headers.get("x-admin-key") ?? "") !== g.admin_hash) fail(403, "To može samo organizator grupe.");
    return g;
  }

  route("POST", "/groups", createLimit, async (req) => {
    const name = clean(req.body?.name, 40) || "Naša grupa";
    const options = cleanOptions(req.body?.options, 20);
    let places = cleanOptions(req.body?.places, 12);
    if (!places.length) places = PLACES.map(({ n, e }) => ({ n, e }));
    const code = newCode();
    const adminKey = randomBytes(24).toString("base64url");
    /* ako brisanje starih grupa ne uspe, nova se ipak pravi */
    await store.cleanup(new Date(Date.now() - KEEP_DAYS * 864e5).toISOString()).catch(console.error);
    await store.createGroup({ code, name, options, place_options: places, admin_hash: sha(adminKey) });
    return json({ code, adminKey }, 201);
  });

  route("GET", "/groups/:code", readLimit, async (req) => {
    const g = await group(req);
    const members = await store.listMembers(g.code);
    const mine = sha(req.headers.get("x-member-key") ?? "");
    const me = members.find((m) => m.member_hash === mine);
    const wheels = Object.fromEntries(Object.entries(WHEELS).map(([id, wheel]) => [id, {
      options: optionsOf(g, wheel),
      max: wheel.max,
      tally: wheelItems(g, wheel, members),
      spin: g[wheel.spin] ?? null,
    }]));
    return json({
      name: g.name,
      round: g.round,
      members: members.map((m) => ({ id: m.public_id, name: m.name, picks: m.picks, places: m.places ?? [], vetoes: m.vetoes ?? {} })),
      you: me?.public_id ?? null,
      wheels,
      game: publicGame(g.game, members, me),
    });
  });

  route("PUT", "/groups/:code/vote", writeLimit, async (req) => {
    const g = await group(req);
    const locked = { sta: Boolean(g.spin), odakle: Boolean(g.place_spin) };
    if (locked.sta && locked.odakle) fail(409, "Glasanje je zatvoreno jer su oba točka zavrtena.");
    const { memberKey } = req.body ?? {};
    if (!validKey(memberKey)) fail(400, "Osveži stranicu pa probaj ponovo.");
    const name = clean(req.body.name);
    if (!name) fail(400, "Upiši svoje ime.");

    const members = await store.listMembers(g.code);
    const hash = sha(memberKey);
    const old = members.find((m) => m.member_hash === hash);
    const others = members.filter((m) => m.member_hash !== hash);
    if (others.length >= MAX_MEMBERS) fail(409, `Grupa je puna (najviše ${MAX_MEMBERS} ljudi).`);

    /* isto jelo se uvek piše isto, ma kako ga neko otkucao */
    const spelling = (list) => new Map(list.map((i) => [key(i.n), i.n]));
    const read = (raw, known, max, freeText) => {
      const out = [];
      for (const item of Array.isArray(raw) ? raw.slice(0, 10) : []) {
        const typed = clean(item);
        const value = known.get(key(typed)) ?? (freeText ? typed : "");
        if (value && !out.some((x) => key(x) === key(value))) out.push(value);
      }
      if (out.length > max) fail(400, `Možeš da izabereš najviše ${max}.`);
      return out;
    };

    /* zavrten točak se ne menja: čuva se stari izbor */
    const picks = locked.sta ? (old?.picks ?? [])
      : read(req.body.picks, spelling([...tally(g.options, others), ...g.options]), MAX_PICKS, true);
    const places = locked.odakle ? (old?.places ?? [])
      : read(req.body.places, spelling(optionsOf(g, WHEELS.odakle)), MAX_PLACES, false);
    if (!locked.sta && !picks.length) fail(400, "Izaberi bar jedno jelo.");
    if (locked.sta && !places.length) fail(400, "Izaberi bar jedno mesto.");
    if (new Set([...tally([], others).map((i) => key(i.n)), ...picks.map(key)]).size > MAX_ITEMS)
      fail(409, "Na točku više nema mesta za nova jela. Izaberi neko od predloženih.");

    try {
      await store.upsertMember({ group_code: g.code, member_hash: hash, name, name_key: key(name), picks, places });
    } catch (e) {
      if (e instanceof NameTaken) fail(409, `Ime „${name}” već neko koristi u grupi. Dodaj npr. prvo slovo prezimena.`);
      throw e;
    }
    await store.touch(g.code);
    return json({ ok: true });
  });

  route("POST", "/groups/:code/spin", writeLimit, async (req) => {
    const g = await adminGroup(req);
    const wheel = wheelOf(req);
    const previous = g[wheel.spin];
    const items = previous?.items ?? wheelItems(g, wheel, await store.listMembers(g.code));
    if (!items.length) fail(409, "Još niko nije glasao.");
    const spin = {
      no: g[wheel.count] + 1,
      tries: (previous?.tries ?? 0) + 1,     // koliko puta od poslednjeg otvaranja glasanja
      items, winner: pickWinner(items), offset: landingOffset(), at: Date.now(),
    };
    if (!(await store.setSpin(g.code, wheel, spin, g[wheel.count]))) fail(409, "Točak se već vrti.");
    await store.touch(g.code);
    return json({ ok: true });
  });

  route("POST", "/groups/:code/reopen", writeLimit, async (req) => {
    const g = await adminGroup(req);
    await store.clearSpin(g.code, wheelOf(req));
    return json({ ok: true });
  });

  /* svako ima po jedan veto na svakom točku; item: null ga poništava */
  route("PUT", "/groups/:code/veto", writeLimit, async (req) => {
    const g = await group(req);
    const wheel = wheelOf(req);
    if (g[wheel.spin]) fail(409, "Točak je već zavrten.");
    const { memberKey, item } = req.body ?? {};
    const members = await store.listMembers(g.code);
    const me = validKey(memberKey) && members.find((m) => m.member_hash === sha(memberKey));
    if (!me || !(me.picks.length || me.places?.length)) fail(403, "Prvo glasaj, pa onda veto.");
    const vetoes = { ...me.vetoes };
    delete vetoes[wheel.id];
    if (item !== null) {
      const found = wheelItems(g, wheel, members).find((i) => key(i.n) === key(clean(item)));
      if (!found) fail(400, "Toga nema na točku.");
      vetoes[wheel.id] = found.n;
    }
    await store.setVetoes(g.code, me.member_hash, vetoes);
    return json({ ok: true });
  });

  /* novi krug: ista grupa i isti ljudi, prazni glasovi; rezultat se pamti kao "nedavno" */
  route("POST", "/groups/:code/round", writeLimit, async (req) => {
    const g = await adminGroup(req);
    const patch = { last_used_at: new Date().toISOString(), game: null, game_version: g.game_version + 1 };
    const eaten = g.spin?.items[g.spin.winner];
    if (eaten) patch.history = [...g.history, { n: eaten.n, at: g.spin.at ?? Date.now() }].slice(-20);
    const options = cleanOptions(req.body?.options, 20);
    if (options.length) patch.options = options;
    if (!(await store.newRound(g.code, g.round, patch))) fail(409, "Novi krug je već počeo.");
    return json({ ok: true });
  });

  /* ---------- igra "Za ili odbaci" ---------- */
  const playersOf = (game, members) => members.filter((m) => m.ballot?.game === game.no);

  /* dok se glasa, vidi se samo ko je glasao, ne i kako */
  function publicGame(game, members, me) {
    if (!game) return null;
    const current = game.spin?.no;
    const voted = (m) => game.phase === "vote" && m.ballot.spin === current;
    return {
      ...game,
      players: playersOf(game, members).map((m) => ({ id: m.public_id, name: m.name, voted: voted(m) })),
      joined: me?.ballot?.game === game.no,
      myVote: me?.ballot?.game === game.no && voted(me) ? me.ballot.za : null,
    };
  }

  /* zatvara glasanje kad svi glasaju (ili kad organizator tako kaže) */
  async function settle(code, force = false) {
    const g = await store.getGroup(code);
    const { game, game_version: version } = g;
    if (game?.phase !== "vote") return false;
    const players = playersOf(game, await store.listMembers(code));
    const voted = players.filter((m) => m.ballot.spin === game.spin.no);
    if (!voted.length || (!force && voted.length < players.length)) return false;
    const next = resolveGame(game, voted.map((m) => ({ name: m.name, za: m.ballot.za })),
      players.filter((m) => !voted.includes(m)).map((m) => m.name));
    /* pobedničko jelo se računa kao „nedavno jeli“ */
    const patch = next.phase === "done" ? { history: [...g.history, { n: next.winner.n, at: Date.now() }].slice(-20) } : {};
    return store.setGame(code, next, version, patch);
  }
  const changed = () => fail(409, "Igra se u međuvremenu promenila. Probaj ponovo.");

  route("POST", "/groups/:code/game", writeLimit, async (req) => {
    const g = await adminGroup(req);
    const version = g.game_version;
    const { mode, threshold } = req.body ?? {};
    if (!MODES.includes(mode)) fail(400, "Nepoznata vrsta igre.");
    if (!Number.isInteger(threshold) || threshold < 50 || threshold > 100) fail(400, "Prag je od 50 do 100%.");
    let items = wheelItems(g, WHEELS.sta, await store.listMembers(g.code));
    if (items.length < 2) items = g.options.map((o) => ({ ...o, w: 1 }));
    if (items.length < 2) fail(409, "Za igru trebaju bar dva jela.");
    if (!(await store.setGame(g.code, startGame({ no: version + 1, mode, threshold, items }), version))) changed();
    return json({ ok: true }, 201);
  });

  route("DELETE", "/groups/:code/game", writeLimit, async (req) => {
    const g = await adminGroup(req);
    if (!(await store.setGame(g.code, null, g.game_version))) changed();
    return json({ ok: true });
  });

  route("POST", "/groups/:code/game/join", writeLimit, async (req) => {
    const g = await group(req);
    const { game } = g;
    if (!game || game.phase === "done") fail(409, "Trenutno nema otvorene igre.");
    const { memberKey } = req.body ?? {};
    if (!validKey(memberKey)) fail(400, "Osveži stranicu pa probaj ponovo.");
    const members = await store.listMembers(g.code);
    const hash = sha(memberKey);
    const me = members.find((m) => m.member_hash === hash);
    if (!me) {
      const name = clean(req.body.name);
      if (!name) fail(400, "Upiši svoje ime.");
      if (members.length >= MAX_MEMBERS) fail(409, `Grupa je puna (najviše ${MAX_MEMBERS} ljudi).`);
      try {
        await store.upsertMember({ group_code: g.code, member_hash: hash, name, name_key: key(name), picks: [], places: [] });
      } catch (e) {
        if (e instanceof NameTaken) fail(409, `Ime „${name}” već neko koristi u grupi. Dodaj npr. prvo slovo prezimena.`);
        throw e;
      }
    }
    if (me?.ballot?.game !== game.no) await store.setBallot(g.code, hash, { game: game.no });
    return json({ ok: true });
  });

  route("POST", "/groups/:code/game/spin", writeLimit, async (req) => {
    const g = await adminGroup(req);
    const { game, game_version: version } = g;
    if (game?.phase !== "spin") fail(409, "Sada se ne može vrteti.");
    if (!playersOf(game, await store.listMembers(g.code)).length) fail(409, "Još niko nije ušao u igru.");
    if (!(await store.setGame(g.code, spinGame(game), version))) changed();
    return json({ ok: true });
  });

  route("PUT", "/groups/:code/game/ballot", writeLimit, async (req) => {
    const g = await group(req);
    const { game } = g;
    const { memberKey, spin, za } = req.body ?? {};
    if (game?.phase !== "vote" || spin !== game.spin.no) fail(409, "Glasanje za ovo jelo je završeno.");
    if (typeof za !== "boolean") fail(400, "Izaberi Za ili Odbaci.");
    const members = await store.listMembers(g.code);
    const me = validKey(memberKey) && members.find((m) => m.member_hash === sha(memberKey));
    if (!me || me.ballot?.game !== game.no) fail(403, "Prvo uđi u igru.");
    await store.setBallot(g.code, me.member_hash, { game: game.no, spin, za });
    await settle(g.code);
    return json({ ok: true });
  });

  route("POST", "/groups/:code/game/close", writeLimit, async (req) => {
    const g = await adminGroup(req);
    if (!(await settle(g.code, true))) fail(409, "Još niko nije glasao.");
    return json({ ok: true });
  });

  route("DELETE", "/groups/:code/members/:id", writeLimit, async (req) => {
    const g = await adminGroup(req);
    if (!/^[0-9a-f-]{36}$/.test(req.params.id)) fail(400, "Nepoznat član.");
    await store.deleteMember(g.code, req.params.id);
    await settle(g.code);      // možda se čekalo samo na njega
    return json({ ok: true });
  });

  /* path je deo adrese posle /api/sta-da-jedem */
  return async function handle(request, path, ip = "") {
    try {
      const matches = routes.map((r) => ({ r, m: r.pattern.exec(path) })).filter(({ m }) => m);
      if (!matches.length) fail(404, "Nepoznata adresa.");
      const found = matches.find(({ r }) => r.method === request.method) ?? fail(405, "Neispravan zahtev.");
      found.r.limit(ip);
      const text = await request.text();
      if (text.length > MAX_BODY) fail(413, "Neispravan zahtev.");
      let body;
      try { body = text ? JSON.parse(text) : undefined; } catch { fail(400, "Neispravan zahtev."); }
      return await found.r.run({
        params: found.m.groups, body, headers: request.headers,
        query: Object.fromEntries(new URL(request.url).searchParams),
      });
    } catch (err) {
      if (err instanceof HttpError) return json({ error: err.message }, err.status);
      console.error(err);
      return json({ error: "Greška na serveru. Pokušaj ponovo." }, 500);
    }
  };
}
