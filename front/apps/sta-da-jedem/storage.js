/* localStorage ume da bude blokiran (privatni režim), pa čuvamo i u memoriji */
const memory = new Map();

export function load(k, fallback) {
  if (memory.has(k)) return memory.get(k);
  try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; }
}
export function save(k, value) {
  memory.set(k, value);
  try { localStorage.setItem(k, JSON.stringify(value)); } catch { /* ostaje u memoriji */ }
}
export function randomKey() {
  return Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, "0")).join("");
}
