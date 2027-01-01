import { load, save } from "./storage.js";

let audio;
export const soundOn = () => load("sdj-zvuk", true);
export const setSound = (on) => save("sdj-zvuk", on);

export function beep(freq, dur, when = 0, vol = 0.05) {
  if (!soundOn()) return;
  try {
    audio ??= new AudioContext();
    if (audio.state === "suspended") audio.resume();
    const t = audio.currentTime + when, o = audio.createOscillator(), g = audio.createGain();
    o.type = "triangle"; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + dur);
  } catch { /* bez zvuka */ }
}
