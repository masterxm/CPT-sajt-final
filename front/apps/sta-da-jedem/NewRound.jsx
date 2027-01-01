import { useState } from "react";
import { MEALS, dishList, filterDishes } from "./meals.js";
import { load } from "./storage.js";

/* organizator: isti link i ista ekipa, a glasovi kreću od nule */
export default function NewRound({ busy, onStart }) {
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState("");     // "" = isti predlozi kao do sada
  const [veg, setVeg] = useState(false);
  const [posno, setPosno] = useState(() => load("sdj-posno", false));

  if (!open) return <button type="button" className="solid wide newround" onClick={() => setOpen(true)}>Novi krug</button>;

  const options = category
    ? filterDishes(dishList(category, load("sdj-liste", {})), category, veg, posno).map(({ n, e }) => ({ n, e }))
    : [];
  async function start(e) {
    e.preventDefault();
    await onStart(options.length ? { options } : {});
    setOpen(false);
  }
  return (
    <form className="roundform" onSubmit={start}>
      <p>Briše glasove i veto, a imena ostaju. Rezultat ovog kruga računa se kao „nedavno jeli“.</p>
      <label htmlFor="category">Predlozi za novi krug</label>
      <select id="category" value={category} onChange={(e) => setCategory(e.target.value)}>
        <option value="">Isti kao do sada</option>
        {Object.entries(MEALS).map(([id, m]) => <option key={id} value={id}>{m.label}</option>)}
      </select>
      {category && (
        <div className="roundfilters">
          <label><input type="checkbox" checked={veg} onChange={(e) => setVeg(e.target.checked)} /> Bez mesa</label>
          <label><input type="checkbox" checked={posno} onChange={(e) => setPosno(e.target.checked)} /> Posno</label>
          {!options.length && <span>Nema takvih jela, pa ostaju dosadašnji predlozi.</span>}
        </div>
      )}
      <div className="row">
        <button type="submit" className="solid" disabled={busy}>Počni novi krug</button>
        <button type="button" className="outline" onClick={() => setOpen(false)}>Odustani</button>
      </div>
    </form>
  );
}
