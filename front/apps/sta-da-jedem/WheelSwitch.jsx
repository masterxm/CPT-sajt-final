const LABELS = { sta: "Šta?", odakle: "Odakle?" };

export default function WheelSwitch({ value, onChange, disabled, done = {}, extra = {} }) {
  return (
    <div className="switch" role="group" aria-label="Izaberi točak">
      {Object.entries({ ...LABELS, ...extra }).map(([id, label]) => (
        <button key={id} type="button" aria-pressed={id === value} disabled={disabled} onClick={() => onChange(id)}>
          {label}{done[id] && <span aria-label="odlučeno"> ✓</span>}
        </button>
      ))}
    </div>
  );
}
