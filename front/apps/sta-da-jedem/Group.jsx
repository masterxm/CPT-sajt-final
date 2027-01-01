import { useCallback, useEffect, useRef, useState } from "react";
import Stage from "./Stage.jsx";
import ResultCard from "./ResultCard.jsx";
import SoundToggle from "./SoundToggle.jsx";
import VoteForm from "./VoteForm.jsx";
import WheelSwitch from "./WheelSwitch.jsx";
import NewRound from "./NewRound.jsx";
import Game, { gameLead } from "./Game.jsx";
import { colorOf } from "./drawWheel.js";
import { linksFor } from "./links.js";
import { load, save, randomKey } from "./storage.js";
import { api } from "./api.js";

/* celi procenti koji u zbiru daju tačno 100 */
function percents(items) {
  const total = items.reduce((s, i) => s + i.w, 0);
  const exact = items.map((i) => (i.w * 100) / total);
  const out = exact.map(Math.floor);
  exact.map((x, i) => [x - out[i], i]).sort((a, b) => b[0] - a[0])
    .slice(0, total ? 100 - out.reduce((s, x) => s + x, 0) : 0)
    .forEach(([, i]) => out[i]++);
  return out;
}
const votes = (n) => (n % 10 === 1 && n % 100 !== 11 ? "glas" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? "glasa" : "glasova");
const WHEEL_IDS = ["sta", "odakle"];

/* koliko često se proverava ima li promena: brzo dok se nešto dešava, ređe kad se grupa umiri */
const POLL_MS = 3000, IDLE_POLL_MS = 15000, IDLE_AFTER_MS = 3 * 60 * 1000;

export default function Group({ code, onLeave }) {
  const storageKey = `sdj-grupa-${code}`;
  const [me, setMe] = useState(() => load(storageKey, null) ?? { memberKey: randomKey() });
  const [group, setGroup] = useState(null);
  const [error, setError] = useState("");
  const [wheel, setWheel] = useState("sta");
  const [playing, setPlaying] = useState(false);    // otvorena je kartica "Igra"
  const memory = useRef({ spun: "", log: "" });     // šta je u igri već prikazano
  const [anim, setAnim] = useState(null);          // vrtnja koju treba prikazati
  const [spinning, setSpinning] = useState(false);
  const [showResult, setShowResult] = useState(false);
  const [busy, setBusy] = useState(false);
  const stage = useRef(null);
  const seen = useRef(null);                       // redni broj poslednje viđene vrtnje po točku
  const request = useRef(0);

  const remember = (patch) => setMe((m) => { const next = { ...m, ...patch }; save(storageKey, next); return next; });
  useEffect(() => { save(storageKey, me); }, []);

  const running = useRef(null), queued = useRef(null);
  const last = useRef({ text: "", at: 0 });         // poslednje viđeno stanje i kad se promenilo
  const fetchGroup = useCallback(async () => {
    const id = ++request.current;
    try {
      const data = await api.get(code, me.memberKey);
      if (id !== request.current) return;
      const text = JSON.stringify(data);
      if (text !== last.current.text) { last.current = { text, at: Date.now() }; setGroup(data); }
      setError("");
      /* pamtimo grupu da se do nje lako vrati sledeći put */
      save("sdj-moje-grupe", [{ code, name: data.name }, ...load("sdj-moje-grupe", []).filter((g) => g.code !== code)].slice(0, 5));
    } catch (e) {
      if (id !== request.current) return;
      setError(e.message);
      if (e.status === 404) save("sdj-moje-grupe", load("sdj-moje-grupe", []).filter((g) => g.code !== code));
    }
  }, [code, me.memberKey]);

  /* u velikoj grupi promene stižu često: nikad dva zahteva u isto vreme */
  const refresh = useCallback(() => {
    if (!running.current) return (running.current = fetchGroup().finally(() => (running.current = null)));
    return (queued.current ??= running.current.then(() => { queued.current = null; return refresh(); }));
  }, [fetchGroup]);

  /* Netlify funkcije ne mogu da drže otvorenu vezu za sve, pa stranica sama proverava promene */
  useEffect(() => {
    let timer, stopped = false;
    const loop = async () => {
      clearTimeout(timer);
      if (document.hidden) return;                 // nastavlja se kad se kartica ponovo otvori
      await refresh();
      if (stopped) return;
      clearTimeout(timer);
      timer = setTimeout(loop, Date.now() - last.current.at > IDLE_AFTER_MS ? IDLE_POLL_MS : POLL_MS);
    };
    const visible = () => { if (!document.hidden) { last.current.at = Date.now(); loop(); } };
    loop();
    document.addEventListener("visibilitychange", visible);
    return () => { stopped = true; clearTimeout(timer); document.removeEventListener("visibilitychange", visible); };
  }, [refresh]);

  useEffect(() => {
    if (!group) return;
    const now = Object.fromEntries(WHEEL_IDS.map((w) => [w, group.wheels[w].spin?.no ?? 0]));
    now.round = group.round;
    const live = Boolean(group.game) && group.game.phase !== "done";
    now.game = group.game ? `${group.game.no}:${group.game.spin?.no ?? 0}` : "";
    const before = seen.current;
    seen.current = now;
    if (before && before.round !== now.round) { setWheel("sta"); setShowResult(false); setPlaying(false); }
    if (!before) {                                 // tek otvorena stranica: samo prikaži rezultat
      const start = !now.sta && now.odakle ? "odakle" : "sta";
      setWheel(start); setShowResult(Boolean(now[start])); setPlaying(live);
      return;
    }
    const fresh = WHEEL_IDS.find((w) => now[w] && now[w] !== before[w]);
    if (live && now.game !== before.game) { setPlaying(true); setSpinning(false); return; }   // igra: nova vrtnja
    if (fresh) {                                   // novi rezultat: svi prelaze na taj točak
      setPlaying(false); setWheel(fresh); setShowResult(false); setSpinning(true);
      setAnim({ wheel: fresh, spin: group.wheels[fresh].spin });
    }
  }, [group]);

  useEffect(() => {
    if (!anim) return;
    const { items, winner, offset } = anim.spin;
    stage.current.spinTo(items, winner, offset).then(() => { setSpinning(false); setShowResult(true); });
  }, [anim]);

  useEffect(() => {
    const last = group?.wheels[wheel].spin;
    if (last && !spinning) stage.current?.show(last.items, last.winner, last.offset);
  }, [wheel, playing, Boolean(group)]);

  async function act(fn) {
    setBusy(true); setError("");
    try { await fn(); await refresh(); } catch (e) { setError(e.message); }
    setBusy(false);
  }

  if (!group) {
    return (
      <div className="app single">
        <section className="menu">
          <h2>{error ? "Grupa se nije otvorila" : "Otvaram grupu…"}</h2>
          <p>{error}</p>
          {error && <button type="button" className="textlink" onClick={onLeave}>Nazad na moj točak</button>}
        </section>
      </div>
    );
  }

  const admin = Boolean(me.adminKey);
  const where = wheel === "odakle";
  const { spin, tally, options } = group.wheels[wheel];
  const items = spin ? spin.items : tally;         // posle vrtnje točak je "zamrznut"
  const pct = percents(items);
  const mine = group.members.find((m) => m.id === group.you);
  const hasVoted = (m) => Boolean(m.picks.length || m.places.length);
  const voted = Boolean(mine && hasVoted(mine));
  const votedCount = group.members.filter(hasVoted).length;
  const myVeto = mine?.vetoes[wheel];
  const veto = (item) => act(() => api.veto(code, wheel, { memberKey: me.memberKey, item }));
  const anySpin = WHEEL_IDS.some((w) => group.wheels[w].spin);
  const resultOf = (w) => {
    const s = group.wheels[w].spin;
    return s && !(spinning && anim?.wheel === w) ? s.items[s.winner] : null;
  };
  const winner = resultOf(wheel);
  const decided = WHEEL_IDS.map(resultOf).filter(Boolean).map((i) => `${i.e} ${i.n}`).join(", ");
  const link = `${location.origin}${location.pathname}?grupa=${code}`;
  const doSpin = () => act(() => api.spin(code, wheel, me.adminKey));
  const reopen = () => act(() => api.reopen(code, wheel, me.adminKey));
  const change = (next) => {
    setPlaying(next === "igra"); setShowResult(false);
    if (next !== "igra") setWheel(next);
  };
  const gameOn = Boolean(group.game) && group.game.phase !== "done";

  const lead = playing ? gameLead(group.game, admin)
    : spinning ? "Točak se vrti…"
    : gameOn ? "Igra je u toku. Otvori karticu „Igra“."
    : decided ? `Odlučeno: ${decided}.`
    : admin ? "Pošalji link ekipi. Kad svi glasaju, ti vrtiš točak."
    : "Glasaj šta ti se jede i odakle. Točak vrti organizator.";

  return (
    <div className={`app ${!voted && !anySpin && !playing ? "voting" : ""}`}>
      <header className="intro">
        <WheelSwitch value={playing ? "igra" : wheel} onChange={change} disabled={spinning}
          done={{ sta: resultOf("sta"), odakle: resultOf("odakle") }} extra={{ igra: "Igra" }} />
        <h1>{group.name}</h1>
        <p className="lead">{lead}</p>
        <Share link={link} title={group.name} />
        <div className="toggles">
          <SoundToggle />
          <button type="button" className="textlink light" onClick={onLeave}>Nazad na moj točak</button>
        </div>
        {error && <p className="alert" role="alert">{error}</p>}
      </header>

      {playing ? (
        <Game group={group} code={code} me={me} remember={remember} admin={admin} busy={busy} act={act} refresh={refresh} memory={memory.current} />
      ) : <>
      <Stage ref={stage} items={items} onSpin={doSpin}
        hubLabel={admin ? "Zavrti" : "Čekamo"} hubDisabled={!admin || busy || spinning || !items.length}
        status={winner ? `Točak je izabrao: ${winner.n}` : ""}>
        {winner && showResult && (
          <ResultCard dish={winner} links={linksFor(wheel, winner, resultOf("sta"))} onClose={() => setShowResult(false)}
            note={<>
              Šansa je bila {pct[spin.winner]}%.{winner.who.length > 0 && ` Glasali: ${winner.who.join(", ")}.`}
              {spin.tries > 1 && <><br />Ovo je {spin.tries}. vrtenje.</>}
            </>}>
            <button type="button" className="primary" onClick={() => setShowResult(false)}>{where ? "Može, odatle" : "Može, to jedemo"}</button>
            {!where && !group.wheels.odakle.spin && <button type="button" onClick={() => change("odakle")}>A odakle?</button>}
            {admin && <button type="button" disabled={busy} onClick={doSpin}>Zavrti ponovo</button>}
            {admin && <button type="button" disabled={busy} onClick={reopen}>Otvori glasanje ponovo</button>}
          </ResultCard>
        )}
      </Stage>

      <section className="menu">
        <VoteForm key={group.round} group={group} code={code} me={me} remember={remember} onSent={refresh} />
        {spin && admin && !spinning && (
          <button type="button" className="textlink" disabled={busy} onClick={reopen}>Otvori glasanje ponovo</button>
        )}

        <h2>{where ? "Glasovi: odakle" : "Glasovi: šta"}</h2>
        {voted && !spin && items.length > 0 && <p className="hint">Imaš jedan veto na ovom točku. Polje koje izabereš prepolovi se.</p>}
        {!items.length && <p>Još niko nije glasao.</p>}
        {where && items.length > 0 && items.every((i) => !i.who.length) && <p>Još niko nije birao mesto, pa su šanse jednake.</p>}
        <ul className="bars">
          {items.map((i, index) => (
            <li key={i.n}>
              <div><b>{i.e} {i.n}</b><span>{pct[index] || "<1"}%</span></div>
              <div className="track"><i style={{ width: `${pct[index]}%`, background: colorOf(index, items.length)[0] }} /></div>
              {i.who.length > 0 && <small>{i.who.length} {votes(i.who.length)}: {i.who.join(", ")}</small>}
              {i.veto?.length > 0 && <small className="vetoed">Veto: {i.veto.join(", ")}</small>}
              {i.recent && <small>Nedavno na meniju, upola manje polje</small>}
              {voted && !spin && (
                <button type="button" className="veto" disabled={busy} aria-pressed={myVeto === i.n}
                  onClick={() => veto(myVeto === i.n ? null : i.n)}>
                  {myVeto === i.n ? "Poništi veto" : "Veto"}<span className="sr">: {i.n}</span>
                </button>
              )}
            </li>
          ))}
        </ul>

        <h3>Glasalo: {votedCount} od {group.members.length}</h3>
        <ul className="chips">
          {group.members.map((m) => (
            <li key={m.id} className={admin && !spin ? "" : "plain"}>
              <span>{m.name}{m.id === group.you ? " (ti)" : ""}{hasVoted(m) ? "" : ", čeka se"}</span>
              {admin && !spin && (
                <button type="button" aria-label={`Ukloni glas: ${m.name}`} disabled={busy}
                  onClick={() => confirm(`Ukloniti glas za: ${m.name}?`) && act(() => api.remove(code, m.id, me.adminKey))}>×</button>
              )}
            </li>
          ))}
        </ul>
        {admin && <NewRound busy={busy || spinning} onStart={(body) => act(() => api.round(code, body, me.adminKey))} />}
      </section>
      </>}
    </div>
  );
}

function Share({ link, title }) {
  const field = useRef(null);
  const [copied, setCopied] = useState(false);
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    catch { field.current.select(); }
  }
  return (
    <div className="share">
      <input ref={field} type="text" readOnly value={link} aria-label="Link grupe" onFocus={(e) => e.target.select()} />
      <button type="button" onClick={copy}>{copied ? "Kopirano" : "Kopiraj link"}</button>
      {navigator.share && (
        <button type="button" onClick={() => navigator.share({ title, text: "Glasaj šta da jedemo", url: link }).catch(() => {})}>Podeli</button>
      )}
    </div>
  );
}
