import { useEffect, useRef } from "react";

/* procenat "za"; zaokruživanje ne sme da prikaže prag koji nije stvarno dostignut */
export function zaPercent(za, protiv, threshold) {
  const exact = za + protiv ? (za * 100) / (za + protiv) : 0;
  return exact < threshold && Math.round(exact) >= threshold ? Math.floor(exact) : Math.round(exact);
}
const ZA = "✓ Za", ODBACI = "✕ Odbaci";
export const OUTCOMES = { winner: "Pobeđuje", tie: "Nerešeno", stays: "Ostaje", out: "Ispada", lowest: "Ispada kao najslabije" };

function sentence(entry, game, last) {
  const dish = `${entry.e} ${entry.n}`;
  if (entry.outcome === "winner") return `${dish} je prešlo prag i pobeđuje.`;
  if (entry.outcome === "tie") return `Nerešeno, pa ${dish} ostaje na točku.`;
  const alone = last && game.winner ? ` Ostalo je samo ${game.winner.e} ${game.winner.n}.` : "";
  if (entry.outcome === "lowest") return `U ovom krugu niko nije ispao, pa ispada ${dish}: ima najmanji procenat Za.${alone}`;
  if (entry.outcome === "out") return `${dish} ispada.${alone}`;
  const dropped = entry.dropped ? ` U ovom krugu niko nije ispao, pa ispada ${entry.dropped} (najmanji procenat Za).` : "";
  return `${dish} ostaje.${dropped}${alone}`;
}

function VoteChart({ entry, threshold }) {
  const total = entry.za + entry.protiv;
  const za = zaPercent(entry.za, entry.protiv, threshold);
  const names = (value) => entry.votes.filter((v) => v.za === value).map((v) => v.name).join(", ") || "niko";
  const row = (label, count, percent, kind, value) => (
    <div className="vrow" title={`${label}: ${names(value)}`}>
      <span>{label}</span>
      <div className="vtrack">
        <i className={kind} style={{ width: `${total ? (count * 100) / total : 0}%` }} />
        {value && <b className="goal" style={{ left: `${threshold}%` }} />}
      </div>
      <span className="vval"><b>{count}</b> ({percent}%)</span>
    </div>
  );
  return (
    <div className="votechart">
      {row(ZA, entry.za, za, "yes", true)}
      {row(ODBACI, entry.protiv, total ? 100 - za : 0, "no", false)}
      <p className="hint">Isprekidana crta je prag od {threshold}%.</p>
    </div>
  );
}

function RoundDetails({ entry, threshold }) {
  const rows = [
    ...[...entry.votes].sort((a, b) => b.za - a.za || a.name.localeCompare(b.name, "sr")),
    ...entry.silent.map((name) => ({ name, za: null })),
  ];
  return (
    <>
      <VoteChart entry={entry} threshold={threshold} />
      <table className="votetable">
        <thead><tr><th scope="col">Ime</th><th scope="col">Glas</th></tr></thead>
        <tbody>
          {rows.map((v) => (
            <tr key={v.name}>
              <td>{v.name}</td>
              <td>{v.za === null ? "bez glasa" : v.za ? ZA : ODBACI}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

/* zbirno: svako glasanje u jednom redu, pa ko je kako glasao */
function Totals({ game }) {
  const people = [...new Set(game.log.flatMap((e) => [...e.votes.map((v) => v.name), ...e.silent]))]
    .sort((a, b) => a.localeCompare(b, "sr"));
  const cell = (entry, name) => {
    const vote = entry.votes.find((v) => v.name === name);
    return vote ? (vote.za ? <span className="yes" aria-label="Za">✓</span> : <span className="no" aria-label="Odbaci">✕</span>)
      : <span aria-label="bez glasa">–</span>;
  };
  return (
    <>
      <h3>Jela</h3>
      <div className="scroll">
        <table className="votetable totals">
          <thead><tr><th scope="col">Jelo</th><th scope="col">Za i Odbaci</th><th scope="col">Ishod</th></tr></thead>
          <tbody>
            {game.log.map((e) => (
              <tr key={e.spin}>
                <th scope="row">{e.e} {e.n}</th>
                <td>
                  <div className="split" aria-hidden="true">
                    {e.za > 0 && <i className="yes" style={{ flexGrow: e.za }} />}
                    {e.protiv > 0 && <i className="no" style={{ flexGrow: e.protiv }} />}
                  </div>
                  <small>{e.za} za, {e.protiv} odbaci</small>
                </td>
                <td>{OUTCOMES[e.outcome]}{e.dropped && <small>Ispalo: {e.dropped}</small>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3>Ko je kako glasao</h3>
      {game.log.length > 2 && <p className="hint swipe">Tabelu prevuci u stranu da vidiš sva glasanja.</p>}
      <div className="scroll">
        <table className="votetable matrix">
          <thead>
            <tr><th scope="col">Ime</th>{game.log.map((e) => <th key={e.spin} scope="col" title={e.n}>{e.e}<small>{e.n}</small></th>)}</tr>
          </thead>
          <tbody>
            {people.map((name) => (
              <tr key={name}><th scope="row">{name}</th>{game.log.map((e) => <td key={e.spin}>{cell(e, name)}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/* popup: { type: "round", index } | { type: "totals" } | { type: "final" } */
export default function GamePopup({ game, popup, onClose }) {
  const dialog = useRef(null);
  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal();
  }, []);
  const last = game.log.length - 1;
  const index = popup.type === "round" ? popup.index : last;
  const entry = game.log[index];
  const title = popup.type === "final" ? `Pobednik: ${game.winner.e} ${game.winner.n}`
    : popup.type === "totals" ? "Svi glasovi"
    : `${entry.e} ${entry.n}`;
  return (
    <dialog className="popup" ref={dialog} aria-labelledby="popup-title" onClose={onClose}>
      <div>
        <h2 id="popup-title">{title}</h2>
        {popup.type !== "totals" && <>
          <p><b>{sentence(entry, game, index === last)}</b></p>
          {popup.type === "final" && <h3>Poslednje glasanje: {entry.e} {entry.n}</h3>}
          <RoundDetails entry={entry} threshold={game.threshold} />
        </>}
        {popup.type !== "round" && <Totals game={game} />}
        <button type="button" className="solid wide" onClick={() => dialog.current.close()}>Zatvori</button>
      </div>
    </dialog>
  );
}
