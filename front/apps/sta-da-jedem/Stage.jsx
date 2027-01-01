import { useEffect, useImperativeHandle, useLayoutEffect, useRef } from "react";
import { drawWheel, segments } from "./drawWheel.js";
import { beep } from "./sound.js";

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/* koliko točak treba biti zarotiran da strelica pokaže isečak `index` */
const restAngle = (items, index, offset) => {
  const s = segments(items)[index];
  return (360 - (s.start + s.size * offset)) % 360;
};

/* Tanjir sa viljuškom. Roditelj poziva ref.spinTo(...) ili ref.show(...). */
export default function Stage({ ref, items, hubLabel, hubDisabled, onSpin, children, status }) {
  const root = useRef(null), canvas = useRef(null), fork = useRef(null), angle = useRef(0), raf = useRef(0);

  const turn = (deg) => {
    angle.current = deg;
    if (canvas.current) canvas.current.style.transform = `rotate(${deg}deg)`;
  };

  useLayoutEffect(() => { drawWheel(canvas.current, items); });
  const latest = useRef(items);
  latest.current = items;
  useEffect(() => {
    const redraw = () => canvas.current && drawWheel(canvas.current, latest.current);
    const observer = new ResizeObserver(redraw);
    observer.observe(canvas.current);
    document.fonts?.load("700 16px Figtree", "Ćč").then(redraw);
    return () => observer.disconnect();
  }, []);

  useImperativeHandle(ref, () => ({
    /* dovodi točak (i karticu preko njega) na ekran */
    reveal() {
      root.current.scrollIntoView({ block: "center", behavior: calm() ? "auto" : "smooth" });
    },
    show(list, index, offset) {
      cancelAnimationFrame(raf.current);
      turn(restAngle(list, index, offset));
    },
    spinTo(list, index, offset) {
      cancelAnimationFrame(raf.current);
      const still = calm(), segs = segments(list), from = angle.current;
      const delta = (still ? 1 : 6) * 360 + ((((restAngle(list, index, offset) - from) % 360) + 360) % 360);
      const duration = still ? 700 : 4600;
      let t0, last = -1;
      return new Promise((done) => {
        const frame = (t) => {
          if (!canvas.current) return;
          t0 ??= t;
          const p = Math.min((t - t0) / duration, 1);
          turn(from + delta * (1 - (1 - p) ** 4));
          const at = (360 - (angle.current % 360)) % 360;
          const top = segs.findIndex((s) => at < s.start + s.size);
          if (top !== last) {
            if (last !== -1) {
              beep(880, 0.04);
              if (!still) fork.current?.animate([{ transform: "rotate(-13deg)" }, { transform: "rotate(0)" }], { duration: 110 });
            }
            last = top;
          }
          if (p < 1) raf.current = requestAnimationFrame(frame);
          else {
            turn(angle.current % 360);
            [523, 659, 784].forEach((f, i) => beep(f, 0.25, i * 0.09, 0.07));
            done();
          }
        };
        raf.current = requestAnimationFrame(frame);
      });
    },
  }), []);

  return (
    <div className="stage" ref={root}>
      <div className="plate">
        <svg className="fork" ref={fork} viewBox="0 0 60 164" aria-hidden="true">
          <path fill="#dfe3ee" stroke="#14183A" strokeWidth="3.5" strokeLinejoin="round"
            d="M22 8Q30-4 38 8L34 76Q34 86 46 96Q51 102 50 114L48 156Q45 163 43 156L42 120H39L38 156Q35.5 163 33 156V120H27V156Q24.5 163 22 156L21 120H18L17 156Q15 163 12 156L10 114Q9 102 14 96Q26 86 26 76Z" />
        </svg>
        <div className="disc"><canvas ref={canvas} role="img" aria-label="Točak sa jelima" /></div>
        <button type="button" className="spin" disabled={hubDisabled} onClick={onSpin}>{hubLabel}</button>
      </div>
      {children}
      <p className="sr" aria-live="polite">{status}</p>
    </div>
  );
}
