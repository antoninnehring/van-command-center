// Battery level: a row of fine bars up to the charge level; the last four before empty are the reserve, in red, as on a fuel gauge.
export function BatteryCells({ soc }: { soc: number }) {
  const n = 24;
  const lit = Math.round((Math.max(0, Math.min(100, soc)) / 100) * n);
  return (
    <div className="flex gap-[2px] h-2.5 items-stretch" aria-label={`Battery ${Math.round(soc)} %`}>
      {Array.from({ length: n }, (_, i) => {
        const on = i < lit;
        const color = i < 4 || soc <= 20 ? "#ff3b3b" : "#ffd18c";
        return (
          <div key={i} className="flex-1"
            style={{ background: color, opacity: on ? 1 : i < 4 ? 0.3 : 0.12, boxShadow: on ? `0 0 3px ${color}66` : "none" }} />
        );
      })}
    </div>
  );
}
