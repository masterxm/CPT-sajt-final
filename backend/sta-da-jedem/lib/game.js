/* Pravila igre "Za ili odbaci". Čiste funkcije: isto koristi i server i probna verzija. */
import { randomInt } from "node:crypto";
import { pickWinner, landingOffset } from "./tally.js";

export const MODES = ["prag", "poslednje"];

export function startGame({ no, mode, threshold, items }) {
  const list = items.map(({ n, e, w }) => ({ n, e, w }));
  return { no, mode, threshold, phase: "spin", items: list, queue: list, all: list, pass: 1, spins: 0, spin: null, log: [], winner: null };
}

/* U varijanti "do poslednjeg" na točku je samo ono o čemu se u ovom krugu još nije glasalo. */
export const pool = (game) => (game.mode === "poslednje" ? game.queue : game.items);

export function spinGame(game) {
  const items = pool(game);
  const spin = { no: game.spins + 1, items, winner: pickWinner(items), offset: landingOffset() };
  return { ...game, phase: "vote", spins: spin.no, spin };
}

export const percent = (za, protiv) => (za + protiv ? (za * 100) / (za + protiv) : 0);
/* "za" mora biti više nego "protiv" i dostići prag */
export const passes = (za, protiv, threshold) => za > protiv && percent(za, protiv) >= threshold;

/* votes: [{ name, za }], silent: imena onih koji nisu glasali */
export function resolveGame(game, votes, silent = []) {
  const dish = game.spin.items[game.spin.winner];
  const za = votes.filter((v) => v.za).length;
  const protiv = votes.length - za;
  const survives = za === protiv || passes(za, protiv, game.threshold);   // nerešeno ostaje
  const outcome = game.mode === "prag"
    ? passes(za, protiv, game.threshold) ? "winner" : survives ? "tie" : "out"
    : survives ? "stays" : "out";
  const entry = { spin: game.spin.no, pass: game.pass, n: dish.n, e: dish.e, za, protiv, outcome, votes, silent };
  const log = [...game.log, entry];
  const without = (list, name) => list.filter((i) => i.n !== name);

  let items = outcome === "out" ? without(game.items, dish.n) : game.items;
  let queue = without(game.queue, dish.n);
  let pass = game.pass;
  let winner = outcome === "winner" ? dish : null;

  if (game.mode === "poslednje" && !queue.length && items.length > 1) {
    /* kraj kruga: ako niko nije ispao, ispada jelo sa najmanjim procentom "za" */
    const round = log.filter((x) => x.pass === pass);
    if (!round.some((x) => x.outcome === "out")) {
      const lowest = Math.min(...round.map((x) => percent(x.za, x.protiv)));
      const last = round.filter((x) => percent(x.za, x.protiv) === lowest);
      const loser = last[randomInt(last.length)];
      log[log.indexOf(loser)] = { ...loser, outcome: "lowest" };
      log[log.length - 1] = { ...log.at(-1), dropped: loser.n };
      items = without(items, loser.n);
    }
    queue = items;
    pass += 1;
  }
  if (!winner && items.length === 1) winner = items[0];
  return { ...game, phase: winner ? "done" : "spin", items, queue, pass, log, winner };
}
