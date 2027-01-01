import { useState } from "react";
import { soundOn, setSound } from "./sound.js";

export default function SoundToggle() {
  const [on, setOn] = useState(soundOn);
  return (
    <label>
      <input type="checkbox" checked={on} onChange={(e) => { setSound(e.target.checked); setOn(e.target.checked); }} /> Zvuk
    </label>
  );
}
