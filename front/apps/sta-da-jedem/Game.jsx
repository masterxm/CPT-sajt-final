import { useEffect, useRef, useState } from "react";
import Stage from "./Stage.jsx";
import GamePopup, { OUTCOMES, zaPercent } from "./GamePopup.jsx";
import { linksFor } from "./links.js";
import { api } from "./api.js";

const MODE_NAMES = { prag: "Prvo jelo preko praga", poslednje: "Do poslednjeg jela" };

export function gameLead(game, admin) {
  if (!game) return admin ? "Točak bira jelo, a ekipa glasa Za ili Odbaci. Pokreni igru ispod." : "Organizator pokreće igru. Kad krene, glasaš Za ili Odbaci.";
  if (game.phase === "done") return "Igra je gotova.";
  if (game.phase === "vote") return "Glasa se: ostaje ili ispada?";
  return admin ? "Kad ekipa uđe u igru, zavrti točak." : "Uđi u igru i sačekaj vrtnju.";
}

/* Točak, glasanje i popup za igru "Za ili odbaci". */
export default function Game({ group, code, me, remember, admin, busy, act, refresh, memory }) {
  const { game } = group;
  const stage = useRef(null);
  const [spinning, setSpinning] = useState(false);
  const [popup, setPopup] = useState(null);
  const [everything, setEverything] = useState(false);     // cela istorija glasanja

  const spinKey = game?.spin ? `${game.no}:${game.spin.no}` : "";
  const logKey = game ? `${game.no}:${game.log.length}` : "0:0";
  const voting = game?.phase === "vote";
  const done = game?.phase === "done";
  const active = Boolean(game && !done);
  const lastIsWinner = done && game.spin.items[game.spin.winner].n === game.winner.n;
  /* kako točak izgleda kad je igra gotova: pobednik je kod viljuške */
  const final = !done ? null : lastIsWinner
    ? [game.spin.items, game.spin.winner, game.spin.offset]
    : [game.all, game.all.findIndex((i) => i.n === game.winner.n), 0.5];

  /* pre igre: ono što bi bilo na točku ako se sada pokrene */
  const tally = group.wheels.sta.tally;
  const voted = tally.length >= 2;
  const preview = voted ? tally : group.wheels.sta.options.map((o) => ({ ...o, w: 1 }));
  const items = !game ? preview
    : done ? final[0]
    : voting || spinning ? game.spin.items
    : game.mode === "poslednje" ? game.queue : game.items;

  /* nova vrtnja: točak se vrti samo prvi put kad je vidimo */
  useEffect(() => {
    if (!voting) return;
    const { items: list, winner, offset } = game.spin;
    setPopup(null);
    if (game.joined) stage.current.reveal();
    if (memory.spun === spinKey) return stage.current.show(list, winner, offset);
    setSpinning(true);
    stage.current.spinTo(list, winner, offset).then(() => { memory.spun = spinKey; setSpinning(false); });
  }, [spinKey, voting]);

  /* glasanje zatvoreno ili igra gotova */
  useEffect(() => {
    if (voting) return;
    setSpinning(false);
    if (final) stage.current.show(...final);
  }, [voting, done, logKey]);

  /* rezultat glasanja iskače svima čim stigne */
  useEffect(() => {
    const before = memory.log;
    memory.log = logKey;
    if (!game) return setPopup(null);
    if (!before || before === logKey) return;
    const [no, length] = before.split(":").map(Number);
    if (game.log.length && (no !== game.no || game.log.length > length))
      setPopup(done ? { type: "final" } : { type: "round", index: game.log.length - 1 });
  }, [logKey]);

  const players = game?.players ?? [];
  const votedCount = players.filter((p) => p.voted).length;
  const dish = voting ? game.spin.items[game.spin.winner] : null;
  const member = group.members.find((m) => m.id === group.you);
  const vote = (za) => act(() => api.ballot(code, { memberKey: me.memberKey, spin: game.spin.no, za }));
  const join = <Join code={code} me={me} remember={remember} member={member} onDone={refresh} />;
  const entryLog = game ? game.log.map((e, index) => ({ e, index })).reverse() : [];

  return (
    <>
      <Stage ref={stage} items={items} onSpin={() => act(() => api.gameSpin(code, me.adminKey))}
        hubLabel={done ? "Kraj" : admin && game ? "Zavrti" : "Čekamo"}
        hubDisabled={!admin || busy || spinning || game?.phase !== "spin" || !players.length}
        status={dish && !spinning ? `Glasa se za: ${dish.n}` : done ? `Pobednik: ${game.winner.n}` : ""}>
        {dish && !spinning && (
          <div className="result ballot" role="group" aria-label={`Glasanje: ${dish.n}`}>
            <div className="emoji" aria-hidden="true">{dish.e}</div>
            <h2>{dish.n}</h2>
            {game.joined ? <>
              <div className="yesno">
                <button type="button" className="yes" aria-pressed={game.myVote === true} disabled={busy} onClick={() => vote(true)}>✓ Za</button>
                <button type="button" className="no" aria-pressed={game.myVote === false} disabled={busy} onClick={() => vote(false)}>✕ Odbaci</button>
              </div>
              <p className="note">{game.myVote === null ? "Šta kažeš?" : "Možeš da promeniš dok svi ne glasaju."}</p>
            </> : join}
            <p className="note" aria-live="polite">Glasalo {votedCount} od {players.length}</p>
            {admin && votedCount > 0 && (
              <button type="button" className="textlink" disabled={busy} onClick={() => act(() => api.closeBallot(code, me.adminKey))}>Zatvori glasanje</button>
            )}
          </div>
        )}
        {done && !popup && (
          <div className="winner">
            <b>{game.winner.e} {game.winner.n}</b>
            <p className="links">
              {linksFor("sta", game.winner).map((l) => <a key={l.label} href={l.href} target="_blank" rel="noopener">{l.label}</a>)}
            </p>
          </div>
        )}
      </Stage>

      <section className="menu">
        <h2>Za ili odbaci</h2>
        {!game && (admin
          ? <Start code={code} me={me} busy={busy} act={act} count={preview.length} voted={voted} />
          : <p>Kad organizator pokrene igru, ovde ulaziš i glasaš.</p>)}

        {game && <p className="hint">{MODE_NAMES[game.mode]}, prag {game.threshold}%.</p>}
        {active && !game.joined && !voting && join}

        {active && <>
          <h3>Jela u igri: {game.items.length}</h3>
          <ul className="chips">
            {game.items.map((i) => {
              const waits = game.mode === "poslednje" && !game.queue.some((q) => q.n === i.n);
              return <li key={i.n} className={`plain ${waits ? "tried" : ""}`}><span>{i.e} {i.n}{waits ? ", prošlo" : ""}</span></li>;
            })}
          </ul>
          <h3>Igrači: {players.length}</h3>
          {!players.length && <p>Još niko nije ušao.</p>}
          <ul className="chips">
            {players.map((p) => (
              <li key={p.id} className="plain">
                <span>{p.name}{p.id === group.you ? " (ti)" : ""}{voting ? (p.voted ? " ✓" : ", čeka se") : ""}</span>
              </li>
            ))}
          </ul>
        </>}

        {entryLog.length > 0 && <>
          <h3>Glasanja</h3>
          <ul className="history">
            {entryLog.slice(0, everything ? undefined : 5).map(({ e, index }) => (
              <li key={e.spin}>
                <span><b>{e.e} {e.n}</b><small>{OUTCOMES[e.outcome]}: {zaPercent(e.za, e.protiv, game.threshold)}% za ({e.za} od {e.za + e.protiv})</small></span>
                <button type="button" className="textlink" onClick={() => setPopup({ type: "round", index })}>Pogledaj<span className="sr">: {e.n}</span></button>
              </li>
            ))}
          </ul>
          {entryLog.length > 5 && (
            <button type="button" className="textlink more" onClick={() => setEverything(!everything)}>
              {everything ? "Sakrij ranija" : `Prikaži i ranija (${entryLog.length - 5})`}
            </button>
          )}
          <button type="button" className="outline wide" onClick={() => setPopup({ type: "totals" })}>Tabela svih glasova</button>
        </>}

        {done && admin && <>
          <h3>Nova igra</h3>
          <Start code={code} me={me} busy={busy} act={act} count={preview.length} voted={voted} />
        </>}
        {active && admin && (
          <button type="button" className="textlink stop" disabled={busy}
            onClick={() => confirm("Prekinuti igru? Dosadašnji glasovi u igri se brišu.") && act(() => api.endGame(code, me.adminKey))}>
            Prekini igru
          </button>
        )}
      </section>
      {popup && game && (popup.type === "round" ? game.log[popup.index] : game.log.length > 0) && (popup.type !== "final" || game.winner) && (
        <GamePopup key={`${popup.type}-${popup.index ?? ""}`} game={game} popup={popup} onClose={() => setPopup(null)} />
      )}
    </>
  );
}

function Join({ code, me, remember, member, onDone }) {
  const [name, setName] = useState(me.name ?? "");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  async function join(e) {
    e.preventDefault();
    const chosen = member?.name ?? name.trim();
    if (!chosen) return setMsg("Upiši svoje ime.");
    setBusy(true); setMsg("");
    try {
      await api.joinGame(code, { memberKey: me.memberKey, name: chosen });
      remember({ name: chosen });
      await onDone();
    } catch (err) { setMsg(err.message); }
    setBusy(false);
  }
  return (
    <form className="join" onSubmit={join}>
      {!member && <input type="text" aria-label="Tvoje ime" placeholder="Tvoje ime" maxLength={24} value={name} onChange={(e) => setName(e.target.value)} autoComplete="nickname" />}
      <button type="submit" className="solid wide" disabled={busy}>Uđi u igru</button>
      {msg && <p className="msg" role="alert">{msg}</p>}
    </form>
  );
}

function Start({ code, me, busy, act, count, voted }) {
  const [mode, setMode] = useState("prag");
  const [threshold, setThreshold] = useState(50);
  const choice = (id, text) => (
    <label className="choice">
      <input type="radio" name="mode" checked={mode === id} onChange={() => setMode(id)} />
      <span><b>{MODE_NAMES[id]}</b><small>{text}</small></span>
    </label>
  );
  return (
    <form className="start" onSubmit={(e) => { e.preventDefault(); act(() => api.startGame(code, { mode, threshold }, me.adminKey)); }}>
      {choice("prag", "Jelo koje dobije dovoljno glasova Za odmah pobeđuje. Ostala ispadaju, a nerešeno ostaje na točku.")}
      {choice("poslednje", "Glasa se o svakom jelu redom i izbacuje se dok ne ostane samo jedno.")}
      <label htmlFor="threshold">{mode === "prag" ? "Za pobedu" : "Da jelo ostane"} treba bar <b>{threshold}%</b> glasova Za</label>
      <input id="threshold" type="range" min={50} max={100} step={5} value={threshold} onChange={(e) => setThreshold(Number(e.target.value))} />
      <div className="ends" aria-hidden="true"><span>50%</span><span>100%</span></div>
      <p className="hint">Uvek mora biti više Za nego Odbaci. Kad svi glasaju, vidi se ko je kako glasao.</p>
      <p className="hint">Jela u igri: <b>{count}</b>, {voted ? "ona za koja je ekipa glasala" : "ceo spisak predloga"}.
        {mode === "poslednje" && count > 8 && " Sa ovoliko jela igra traje dugo. Kraća je ako ekipa prvo glasa šta joj se jede."}</p>
      <button type="submit" className="solid wide" disabled={busy || count < 2}>Počni igru</button>
      {count < 2 && <p className="msg">Za igru trebaju bar dva jela.</p>}
    </form>
  );
}
