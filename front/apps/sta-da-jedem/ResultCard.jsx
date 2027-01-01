import { useEffect, useRef } from "react";

export default function ResultCard({ dish, links, note, onClose, children }) {
  const first = useRef(null);
  useEffect(() => {
    first.current?.querySelector("button")?.focus({ preventScroll: true });
    const esc = (e) => e.key === "Escape" && onClose();
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, [dish.n]);
  return (
    <div className="result" role="dialog" aria-labelledby="dish">
      <div className="emoji" aria-hidden="true">{dish.e}</div>
      <h2 id="dish">{dish.n}</h2>
      <p className="note">{note}</p>
      <div className="actions" ref={first}>{children}</div>
      <p className="links">
        {links.map((l) => <a key={l.label} href={l.href} target="_blank" rel="noopener">{l.label}</a>)}
      </p>
    </div>
  );
}
