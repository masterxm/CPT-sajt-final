import { useSearchParams } from "react-router-dom";
import Solo from "./Solo.jsx";
import Group from "./Group.jsx";
import "@fontsource/calistoga/400.css";
import "@fontsource/figtree/500.css";
import "@fontsource/figtree/700.css";
import "./styles.css";

/* Šta da jedem?: točak za izbor jela. Grupa se otvara preko ?grupa=KOD. */
export default function StaDaJedem() {
  const [params, setParams] = useSearchParams();
  const code = params.get("grupa");
  const open = (next) => setParams(next ? { grupa: next } : {});
  return (
    <div className="sdj" lang="sr-Latn">
      {code ? <Group key={code} code={code} onLeave={() => open(null)} /> : <Solo onGroup={open} />}
    </div>
  );
}
