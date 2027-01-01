import { getStore } from "@netlify/blobs";
import { NameTaken } from "./store.js";

/* Privremena baza u Netlify Blobs: jedna grupa = jedan JSON { group, members }.
   Iste funkcije kao supabaseStore, pa se kasnije samo zameni (SDJ_STORAGE=supabase). */
const TRIES = 15;
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const now = () => new Date().toISOString();

export function blobsStore({ keepDays = 1, ...options } = {}) {
  const blobs = getStore({ name: "sta-da-jedem", consistency: "strong", ...options });
  const expired = (usedAt) => !usedAt || Date.now() - Date.parse(usedAt) > keepDays * 864e5;

  async function read(code) {
    const found = await blobs.getWithMetadata(code, { type: "json" });
    return found && !expired(found.data.group.last_used_at) ? found : null;
  }

  /* Čita, menja i upisuje samo ako niko drugi nije upisao u međuvremenu; inače sve ponovo.
     change vraća false ako nema šta da se upiše. */
  async function update(code, change) {
    for (let i = 0; i < TRIES; i++) {
      const found = await read(code);
      if (!found) return false;
      const { data, etag } = found;
      if (change(data) === false) return false;
      data.group.last_used_at = now();
      const { modified } = await blobs.setJSON(code, data, { onlyIfMatch: etag, metadata: { usedAt: data.group.last_used_at } });
      if (modified) return true;
      await sleep(Math.random() * 60 * (i + 1));
    }
    throw new Error("Blobs: previše istovremenih izmena grupe.");
  }
  const updateMember = (code, hash, patch) => update(code, ({ members }) => {
    const member = members.find((m) => m.member_hash === hash);
    return member ? Object.assign(member, patch) : false;
  });

  return {
    keepDays,
    async createGroup(g) {
      const group = { ...g, spin: null, spin_count: 0, place_spin: null, place_spin_count: 0,
        round: 1, history: [], game: null, game_version: 0, last_used_at: now() };
      const { modified } = await blobs.setJSON(g.code, { group, members: [] }, { onlyIfNew: true, metadata: { usedAt: group.last_used_at } });
      if (!modified) throw new Error("Blobs: kod grupe već postoji.");
    },
    async getGroup(code) {
      return (await read(code))?.data.group ?? null;
    },
    async listMembers(code) {
      return (await read(code))?.data.members ?? [];
    },
    async upsertMember(m) {
      await update(m.group_code, ({ members }) => {
        if (members.some((x) => x.name_key === m.name_key && x.member_hash !== m.member_hash)) throw new NameTaken();
        const old = members.find((x) => x.member_hash === m.member_hash);
        if (old) Object.assign(old, m);
        else members.push({ ...m, public_id: crypto.randomUUID() });
      });
    },
    async deleteMember(code, publicId) {
      await update(code, (data) => { data.members = data.members.filter((m) => m.public_id !== publicId); });
    },
    async setSpin(code, wheel, spin, expected) {
      return update(code, ({ group }) => group[wheel.count] === expected
        && Object.assign(group, { [wheel.spin]: spin, [wheel.count]: expected + 1 }));
    },
    async clearSpin(code, wheel) {
      await update(code, ({ group }) => { group[wheel.spin] = null; });
    },
    async touch() { /* svaki upis već beleži vreme */ },
    async setVetoes(code, memberHash, vetoes) {
      await updateMember(code, memberHash, { vetoes });
    },
    async newRound(code, round, patch) {
      return update(code, ({ group, members }) => {
        if (group.round !== round) return false;
        Object.assign(group, patch, { spin: null, place_spin: null, round: round + 1 });
        members.forEach((m) => Object.assign(m, { picks: [], places: [], vetoes: {}, ballot: null }));
      });
    },
    async setGame(code, game, version, patch = {}) {
      return update(code, ({ group }) => group.game_version === version
        && Object.assign(group, patch, { game, game_version: version + 1 }));
    },
    async setBallot(code, memberHash, ballot) {
      await updateMember(code, memberHash, { ballot });
    },
    /* Blobs ne briše sam, pa se stare grupe brišu kad neko napravi novu */
    async cleanup() {
      const { blobs: list } = await blobs.list();
      await Promise.all(list.map(async ({ key }) => {
        const found = await blobs.getMetadata(key);
        if (found && expired(found.metadata.usedAt)) await blobs.delete(key);
      }));
    },
  };
}
