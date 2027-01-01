const COLORS = [["#C9321F","#fff"],["#FFC22E","#14183A"],["#2A7A50","#fff"],["#FF8A4C","#14183A"],["#7A3B78","#fff"],["#BFD0FF","#14183A"]];

/* da prvi i poslednji isečak ne budu iste boje */
export const colorOf = (i, n) => COLORS[n > 1 && i === n - 1 && i % COLORS.length === 0 ? 3 : i % COLORS.length];

/* isečci u stepenima; širina je srazmerna broju glasova (w) */
export function segments(items) {
  const total = items.reduce((s, it) => s + (it.w ?? 1), 0);
  let start = 0;
  return items.map((it) => {
    const size = ((it.w ?? 1) / total) * 360;
    const seg = { start, size };
    start += size;
    return seg;
  });
}

export function drawWheel(canvas, items) {
  const size = canvas.clientWidth, dpr = window.devicePixelRatio || 1;
  if (!size) return;
  canvas.width = canvas.height = Math.round(size * dpr);
  const ctx = canvas.getContext("2d"), r = size / 2;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.translate(r, r);
  if (!items.length) {
    ctx.fillStyle = "#E4E9F8";
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    return;
  }
  segments(items).forEach((s, i) => {
    const it = items[i], [fill, ink] = colorOf(i, items.length);
    const start = ((s.start - 90) * Math.PI) / 180, arc = (s.size * Math.PI) / 180;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, r, start, start + arc); ctx.closePath();
    ctx.fillStyle = fill; ctx.fill();
    ctx.strokeStyle = "#FBFCFF"; ctx.lineWidth = 2;
    if (items.length > 1) ctx.stroke();

    ctx.save();
    ctx.rotate(start + arc / 2);
    ctx.fillStyle = ink;
    ctx.textAlign = "right"; ctx.textBaseline = "middle";
    const room = r * 0.61;
    let px = Math.min(r * 0.078, r * arc * 0.55);
    const setFont = () => (ctx.font = `700 ${px}px Figtree, system-ui, sans-serif`);
    setFont();
    let text = `${it.n} ${it.e}`;
    if (px >= r * 0.045) {
      while (ctx.measureText(text).width > room && px > r * 0.055) { px -= 0.5; setFont(); }
      let name = it.n;
      while (ctx.measureText(text).width > room && name.length > 3) {
        name = name.slice(0, -1); text = `${name.trim()}… ${it.e}`;
      }
      ctx.fillText(text, r * 0.95, 0);
    }
    ctx.restore();
  });
}
