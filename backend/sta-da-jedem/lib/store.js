export class NameTaken extends Error {}

const check = ({ data, error }) => {
  if (!error) return data;
  if (error.code === "23505" && /name_unique/.test(error.message)) throw new NameTaken();
  throw new Error(`Supabase: ${error.message}`);
};

export function supabaseStore(db) {
  const groups = () => db.from("sdj_groups");
  const members = () => db.from("sdj_members");
  return {
    async createGroup(g) {
      check(await groups().insert(g));
    },
    async getGroup(code) {
      return check(await groups().select("*").eq("code", code).maybeSingle());
    },
    async listMembers(code) {
      return check(await members().select("*").eq("group_code", code).order("created_at"));
    },
    async upsertMember(m) {
      check(await members().upsert(m, { onConflict: "group_code,member_hash" }));
    },
    async deleteMember(code, publicId) {
      check(await members().delete().eq("group_code", code).eq("public_id", publicId));
    },
    /* upisuje rezultat samo ako niko nije zavrteo u međuvremenu */
    async setSpin(code, wheel, spin, expected) {
      const rows = check(await groups().update({ [wheel.spin]: spin, [wheel.count]: expected + 1 })
        .eq("code", code).eq(wheel.count, expected).select("code"));
      return rows.length === 1;
    },
    async clearSpin(code, wheel) {
      check(await groups().update({ [wheel.spin]: null }).eq("code", code));
    },
    async touch(code) {
      check(await groups().update({ last_used_at: new Date().toISOString() }).eq("code", code));
    },
    async setVetoes(code, memberHash, vetoes) {
      check(await members().update({ vetoes }).eq("group_code", code).eq("member_hash", memberHash));
    },
    /* false ako je neko drugi u međuvremenu već pokrenuo novi krug */
    async newRound(code, round, patch) {
      const rows = check(await groups().update({ ...patch, spin: null, place_spin: null, round: round + 1 })
        .eq("code", code).eq("round", round).select("code"));
      if (!rows.length) return false;
      check(await members().update({ picks: [], places: [], vetoes: {}, ballot: null }).eq("group_code", code));
      return true;
    },
    /* upisuje stanje igre samo ako ga niko nije promenio od kada je pročitano */
    async setGame(code, game, version, patch = {}) {
      const rows = check(await groups().update({ ...patch, game, game_version: version + 1, last_used_at: new Date().toISOString() })
        .eq("code", code).eq("game_version", version).select("code"));
      return rows.length === 1;
    },
    /* svaki igrač piše samo svoj red, pa se istovremeni glasovi ne gaze */
    async setBallot(code, memberHash, ballot) {
      check(await members().update({ ballot }).eq("group_code", code).eq("member_hash", memberHash));
    },
    async cleanup(beforeIso) {
      check(await groups().delete().lt("last_used_at", beforeIso));
    },
  };
}
