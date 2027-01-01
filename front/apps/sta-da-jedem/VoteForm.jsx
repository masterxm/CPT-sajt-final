import { useState } from "react";
import { api } from "./api.js";
import { sameName } from "./meals.js";

/* dodaje ili skida izbor; vraća null ako je već izabrano najviše */
const toggled = (list, n, max) => list.some((x) => sameName(x, n))
  ? list.filter((x) => !sameName(x, n))
  : list.length < max ? [...list, n] : null;

export default function VoteForm({ group, code, me, remember, onSent }) {
  const { sta, odakle } = group.wheels;
  const askWhat = !sta.spin, askWhere = !odakle.spin;      // zavrten točak se više ne glasa
  const mine = group.members.find((m) => m.id === group.you);
  const voted = Boolean(mine && (mine.picks.length || mine.places.length));
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(me.name ?? "");
  const [picks, setPicks] = useState([]);
  const [places, setPlaces] = useState([]);
  const [own, setOwn] = useState([]);        // jela koja sam ukucao a još nisu poslata
  const [text, setText] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  if (!askWhat && !askWhere) return null;

  if (voted && !editing) {
    return (
      <div className="voted">
        {mine.picks.length > 0 && <p>Tvoj glas: <b>{mine.picks.join(", ")}</b></p>}
        <p>Odakle: <b>{mine.places.length ? mine.places.join(", ") : "još nije izabrano"}</b></p>
        <button type="button" className="textlink"
          onClick={() => { setPicks(mine.picks); setPlaces(mine.places); setName(mine.name); setEditing(true); }}>
          Promeni glas
        </button>
      </div>
    );
  }

  const options = [...sta.options];
  for (const extra of [...sta.tally, ...own.map((n) => ({ n, e: "🍽️" }))])
    if (!options.some((o) => sameName(o.n, extra.n))) options.push(extra);
  const has = (list, n) => list.some((x) => sameName(x, n));

  function toggle(list, set, n, max) {
    const next = toggled(list, n, max);
    setMsg(next ? "" : `Možeš da izabereš najviše ${max}. Odznači nešto pa izaberi drugo.`);
    if (next) set(next);
  }
  function addOwn() {
    const n = text.trim();
    if (!n) return;
    const existing = options.find((o) => sameName(o.n, n))?.n;
    if (!existing) setOwn([...own, n]);
    if (!has(picks, n)) toggle(picks, setPicks, existing ?? n, sta.max);
    setText("");
  }
  async function send(e) {
    e.preventDefault();
    if (!name.trim()) return setMsg("Upiši svoje ime.");
    if (askWhat && !picks.length) return setMsg("Izaberi bar jedno jelo.");
    if (!askWhat && !places.length) return setMsg("Izaberi bar jedno mesto.");
    setBusy(true); setMsg("");
    try {
      await api.vote(code, { memberKey: me.memberKey, name, picks, places });
      remember({ name: name.trim() });
      await onSent();
      setEditing(false);
    } catch (err) { setMsg(err.message); }
    setBusy(false);
  }

  const chips = (list, selected, set, max, group) => (
    <div className={`options ${group}`}>
      {list.map((o) => (
        <button key={o.n} type="button" aria-pressed={has(selected, o.n)} onClick={() => toggle(selected, set, o.n, max)}>{o.e} {o.n}</button>
      ))}
    </div>
  );

  return (
    <form className="vote" onSubmit={send}>
      <label htmlFor="voter">Tvoje ime</label>
      <input id="voter" type="text" maxLength={24} value={name} onChange={(e) => setName(e.target.value)} autoComplete="nickname" />

      {askWhat && <>
        <h2>Šta ti se jede?</h2>
        <p>Izabrano {picks.length} od {sta.max}</p>
        {chips(options, picks, setPicks, sta.max, "dishes")}
        <div className="row">
          <input type="text" aria-label="Nešto drugo" placeholder="Nešto drugo" maxLength={24} value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addOwn(); } }} />
          <button type="button" className="outline" onClick={addOwn}>Dodaj</button>
        </div>
      </>}

      {askWhere && <>
        <h2>Odakle?</h2>
        <p>Izabrano {places.length} od {odakle.max}</p>
        {chips(odakle.options, places, setPlaces, odakle.max, "places")}
      </>}

      <p className="msg" role="alert">{msg}</p>
      <button type="submit" className="solid wide" disabled={busy}>{voted ? "Izmeni glas" : "Pošalji glas"}</button>
    </form>
  );
}
