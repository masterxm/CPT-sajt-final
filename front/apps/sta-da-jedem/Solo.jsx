import { useRef, useState } from "react";
import Stage from "./Stage.jsx";
import ResultCard from "./ResultCard.jsx";
import SoundToggle from "./SoundToggle.jsx";
import { MEALS, ROWS, MAX_SOLO, sameName, dishList, filterDishes } from "./meals.js";
import { load, save, randomKey } from "./storage.js";
import { api } from "./api.js";
import WheelSwitch from "./WheelSwitch.jsx";
import { linksFor } from "./links.js";
import { PLACES } from "./places.js";

const LEADS = {
  sta: "Ne možeš da odlučiš? Zavrti i neka presudi točak.",
  odakle: "Dostava, restoran ili kuhinja kod kuće? Zavrti.",
};
const defaultPlaces = () => PLACES.map(({ n, e }) => ({ n, e }));
const byHour = () => {
  const h = new Date().getHours();
  return h >= 4 && h < 11 ? "dorucak" : h >= 11 && h < 17 ? "rucak" : "vecera";
};
const random = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
const RECENT_MS = 3 * 864e5;
const lower = (s) => s.toLocaleLowerCase("sr");
const weightedPick = (list) => {
  let r = random() * list.reduce((sum, i) => sum + i.w, 0);
  const index = list.findIndex((i) => (r -= i.w) < 0);
  return index < 0 ? list.length - 1 : index;
};

export default function Solo({ onGroup }) {
  const stage = useRef(null);
  const [meal, setMeal] = useState(byHour);
  const [lists, setLists] = useState(() => load("sdj-liste", {}));
  const [vegOnly, setVegOnly] = useState(() => load("sdj-bez-mesa", false));
  const [posnoOnly, setPosnoOnly] = useState(() => load("sdj-posno", false));
  const [history, setHistory] = useState(() => load("sdj-nedavno", []));
  const myGroups = load("sdj-moje-grupe", []);
  const [spinning, setSpinning] = useState(false);
  const [winner, setWinner] = useState(null);
  const [tries, setTries] = useState(0);
  const [wheel, setWheel] = useState("sta");
  const [chosen, setChosen] = useState({});           // prihvaćeno: { sta, odakle }
  const [text, setText] = useState("");
  const [msg, setMsg] = useState("");
  const [groupForm, setGroupForm] = useState(null);   // ime nove grupe dok se forma popunjava
  const [groupMsg, setGroupMsg] = useState("");

  const where = wheel === "odakle";
  const listId = where ? "odakle" : meal;
  const dishes = dishList(meal, lists);
  const places = lists.odakle ?? defaultPlaces();
  const full = where ? places : dishes;
  const vegApplies = !where && meal !== "slatko" && meal !== "moja";
  const posnoApplies = !where && meal !== "moja";
  /* ono što se skoro jelo dobija upola manje polje */
  const recent = new Set(history.filter((h) => Date.now() - h.at < RECENT_MS).map((h) => lower(h.n)));
  const filter = (list) => (where ? list : filterDishes(list, meal, vegOnly, posnoOnly))
    .map((i) => ({ ...i, w: !where && recent.has(lower(i.n)) ? 0.5 : 1 }));
  const items = filter(full);
  const shrunk = items.filter((i) => i.w < 1).map((i) => i.n).join(", ");
  const remember = (next) => { setHistory(next); save("sdj-nedavno", next); };
  function accept() {
    setChosen({ ...chosen, [wheel]: winner });
    if (!where) remember([...history.filter((h) => h.n !== winner.n), { n: winner.n, at: Date.now() }].slice(-20));
    setWinner(null); setTries(0);
  }
  const decided = [chosen.sta, chosen.odakle].filter(Boolean).map((i) => `${i.e} ${i.n}`).join(", ");
  const lead = decided ? `Odlučeno: ${decided}. Prijatno!` : LEADS[wheel];

  const setList = (list) => {
    const next = { ...lists, [listId]: list };
    if (!list) delete next[listId];
    setLists(next); save("sdj-liste", next);
  };
  const newRound = () => { setWinner(null); setTries(0); setMsg(""); setChosen((c) => ({ ...c, [wheel]: undefined })); };
  const switchWheel = (next) => { setWheel(next); setWinner(null); setTries(0); setMsg(""); setText(""); };

  async function spin(list = items) {
    if (spinning || list.length < 2) return;
    const pick = weightedPick(list);
    setWinner(null); setSpinning(true);
    await stage.current.spinTo(list, pick, 0.15 + random() * 0.7);
    setTries((t) => t + 1); setSpinning(false); setWinner(list[pick]);
  }
  function remove(name) {
    const next = full.filter((i) => i.n !== name);
    setList(next); setWinner(null); setMsg("");
    return filter(next);
  }
  function add(e) {
    e.preventDefault();
    const n = text.trim();
    if (!n) return setMsg(where ? "Upiši naziv dostave ili mesta." : "Upiši naziv jela ili restorana.");
    if (full.some((i) => sameName(i.n, n))) return setMsg(`„${n}” je već na listi.`);
    if (full.length >= MAX_SOLO) return setMsg(`Na točak staje najviše ${MAX_SOLO}. Izbaci nešto pa dodaj.`);
    setList([...full, { n, e: where ? "📍" : "🍽️", u: 1 }]); setText(""); setMsg(""); setWinner(null);
  }
  async function createGroup(e) {
    e.preventDefault();
    setGroupMsg("Pravim grupu…");
    try {
      const plain = (list) => list.map(({ n, e }) => ({ n, e }));
      const { code, adminKey } = await api.create({ name: groupForm, options: plain(filterDishes(dishes, meal, vegOnly, posnoOnly)), places: plain(places) });
      save(`sdj-grupa-${code}`, { memberKey: randomKey(), adminKey });
      onGroup(code);
    } catch (err) { setGroupMsg(err.message); }
  }

  return (
    <div className="app solo">
      <header className="intro">
        <WheelSwitch value={wheel} onChange={switchWheel} disabled={spinning}
          done={{ sta: chosen.sta, odakle: chosen.odakle }} />
        <h1>{where ? "Odakle hrana?" : "Šta da jedem?"}</h1>
        <p className="lead">{lead}</p>
        {chosen.sta && !chosen.odakle && !where && (
          <button type="button" className="together next" onClick={() => switchWheel("odakle")}>A odakle? Drugi točak</button>
        )}
        {!where && ROWS.map(([row, title]) => (
          <div className="catrow" key={row}>
            <span id={`row-${row}`}>{title}</span>
            <div className="meals" role="group" aria-labelledby={`row-${row}`}>
              {Object.entries(MEALS).filter(([, m]) => (m.row ?? "obrok") === row).map(([id, m]) => (
                <button key={id} type="button" aria-pressed={id === meal} disabled={spinning}
                  onClick={() => { setMeal(id); newRound(); }}>{m.icon && <span aria-hidden="true">{m.icon} </span>}{m.label}</button>
              ))}
            </div>
          </div>
        ))}
      </header>

      <div className="extra">
        <div className="toggles">
          {vegApplies && (
            <label><input type="checkbox" checked={vegOnly} disabled={spinning}
              onChange={(e) => { setVegOnly(e.target.checked); save("sdj-bez-mesa", e.target.checked); newRound(); }} /> Bez mesa</label>
          )}
          {posnoApplies && (
            <label><input type="checkbox" checked={posnoOnly} disabled={spinning}
              onChange={(e) => { setPosnoOnly(e.target.checked); save("sdj-posno", e.target.checked); newRound(); }} /> Posno</label>
          )}
          <SoundToggle />
        </div>
        {groupForm === null ? (
          <button type="button" className="together" disabled={spinning} onClick={() => setGroupForm(MEALS[meal].label === "Moja lista" ? "Naša grupa" : MEALS[meal].label)}>
            Biramo zajedno? Napravi grupu
          </button>
        ) : (
          <form className="newgroup" onSubmit={createGroup}>
            <label htmlFor="groupName">Ime grupe</label>
            <div className="row">
              <input id="groupName" type="text" maxLength={40} value={groupForm} onChange={(e) => setGroupForm(e.target.value)} autoFocus />
              <button type="submit" className="solid">Napravi grupu</button>
            </div>
            <p>Ekipa dobija jela iz kategorije „{MEALS[meal].label}“ i mesta sa točka „Odakle?“.</p>
            <p role="status">{groupMsg}</p>
          </form>
        )}
        {myGroups.length > 0 && (
          <div className="mygroups">
            <span>Tvoje grupe</span>
            {myGroups.map((g) => <button key={g.code} type="button" disabled={spinning} onClick={() => onGroup(g.code)}>{g.name}</button>)}
          </div>
        )}
      </div>

      <Stage ref={stage} items={items.length >= 2 ? items : []} hubLabel="Zavrti"
        hubDisabled={spinning || items.length < 2} onSpin={() => spin()}
        status={winner ? `Točak je izabrao: ${winner.n}` : ""}>
        {winner && (
          <ResultCard dish={winner} links={linksFor(wheel, winner, chosen.sta)} onClose={() => setWinner(null)}
            note={tries >= 3 ? `Ovo je ${tries}. vrtenje. Vreme je da presečeš.` : "Točak je odlučio. Prijatno!"}>
            <button type="button" className="primary"
              onClick={accept}>
              {where ? "Može, odatle" : "Može, to jedem"}
            </button>
            <button type="button" onClick={() => spin()}>Zavrti ponovo</button>
            <button type="button" disabled={items.length <= 2} onClick={() => spin(remove(winner.n))}>Izbaci sa točka i zavrti</button>
          </ResultCard>
        )}
      </Stage>

      <section className="menu">
        <h2>Na točku</h2>
        <ul className="chips">
          {items.map((i) => (
            <li key={i.n}>
              <span>{i.e} {i.n}</span>
              <button type="button" aria-label={`Izbaci: ${i.n}`} disabled={spinning} onClick={() => remove(i.n)}>×</button>
            </li>
          ))}
        </ul>
        {items.length < 2 && <p>{where ? "Dodaj bar dva mesta, pa zavrti." : "Dodaj bar dva jela ili restorana, pa zavrti."}</p>}
        <form className="row" onSubmit={add}>
          <input type="text" aria-label={where ? "Nova dostava ili mesto" : "Novo jelo ili restoran"} maxLength={24}
            placeholder={where ? "Dostava ili mesto" : "Jelo ili restoran"}
            value={text} onChange={(e) => setText(e.target.value)} />
          <button type="submit" className="solid" disabled={spinning}>Dodaj</button>
        </form>
        <p className="msg" role="status">{msg}</p>
        {shrunk && (
          <p className="recent">Upola manje polje, jer je nedavno bilo na meniju: {shrunk}.{" "}
            <button type="button" className="textlink" onClick={() => remember([])}>Obriši istoriju</button>
          </p>
        )}
        {listId !== "moja" && lists[listId] && (
          <button type="button" className="textlink" disabled={spinning} onClick={() => { setList(null); newRound(); }}>
            Vrati početnu listu
          </button>
        )}
      </section>
    </div>
  );
}
