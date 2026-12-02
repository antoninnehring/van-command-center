"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { ComposedChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceArea, ReferenceLine } from "recharts";
import { format } from "date-fns";
import { IconFan, IconHeater, IconInside, IconOutside, IconPower } from "@/components/ms-icons";
import { at } from "@/lib/base-path";
import { sunEvents } from "@/lib/sun";

interface Point { ts: number; tin: number | null; tout: number | null; heater: boolean }
interface RemoteState {
  error?: string;
  shellyOnline?: boolean;
  temps?: { cellule?: number; exterieur?: number; ts?: number } | null;
  thermostat?: { reason: string; target: number; hold_until?: number; tin: number | null; tout: number | null; heater: boolean; fan: boolean; ts: number } | null;
  settings?: { day?: number; night?: number; day_start?: string; night_start?: string; mode?: string; frost?: number } | null;
  history?: Point[];
  fan?: boolean | null;
  position?: { lat: number; lon: number } | null;
}

const AMBER = "#ffa31a", WHITE = "#ffd18c", RED = "#ff3b3b";   // ambre = actif, blanc = normal, rouge = chaud / alerte
const HOT = 25;
const f1 = (v: number | null | undefined) => (typeof v === "number" ? v.toFixed(1) : "–");
const dur = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}h${String(Math.round(min % 60)).padStart(2, "0")}` : `${Math.max(1, Math.round(min))} min`);

// One shared state (a single 10 s poll of /api/remote-state) for the readouts + curve and the heating controls, so the page can
// place them apart: on a phone they follow each other, on a wide screen the controls sit in a right-hand column.
type Model = ReturnType<typeof useModel>;
const Ctx = createContext<Model | null>(null);
const useHeating = () => useContext(Ctx);

function useModel() {
  const [s, setS] = useState<RemoteState | null>(null);
  const load = useCallback(async () => {
    try { setS(await (await fetch(at("/api/remote-state"), { cache: "no-store" })).json()); }
    catch { setS({ error: "unreachable" }); }
  }, []);
  useEffect(() => {
    // every 10 s, and right away when the page or the iPhone app comes back to the front
    load(); const t = setInterval(load, 10_000);
    const wake = () => { if (document.visibilityState === "visible") load(); };
    document.addEventListener("visibilitychange", wake); window.addEventListener("focus", wake);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", wake); window.removeEventListener("focus", wake); };
  }, [load]);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  // optimistic state after a tap, until the next refresh confirms it
  const [optimistic, setOptimistic] = useState<{ heater?: boolean; fan?: boolean; away?: boolean; until: number } | null>(null);
  const control = async (action: string, minutes?: number, extra?: Record<string, string | number>) => {
    setBusy(action); setNote(null);
    try {
      const r = await (await fetch(at("/api/remote-state/control"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, minutes, ...extra }) })).json();
      setNote(r.message ?? (r.ok ? "ok" : "failed"));
      if (r.ok) {
        const v = action.endsWith("_on");
        const until = Date.now() + 4_000;   // just until the live state comes back
        setOptimistic(action.startsWith("thermo")
          ? { away: action === "thermo_off", heater: action === "thermo_off" ? false : optimistic?.heater, until }
          : action.startsWith("heat")
          ? { heater: v, fan: v ? undefined : optimistic?.fan, until }
          : { fan: v, heater: optimistic?.heater, until });
      }
      setTimeout(load, 1500);
    } catch { setNote("Panel unreachable"); }
    setBusy(null);
  };

  return { s, busy, note, open, setOpen, optimistic, control, load };
}

export function HeatingProvider({ children }: { children: React.ReactNode }) {
  const m = useModel();
  return <Ctx.Provider value={m}>{children}</Ctx.Provider>;
}

// everything the two parts read, worked out from the shared state
function derive(m: Model) {
  const { s, optimistic } = m;
  if (!s || s.error) return null;
  const th = s.thermostat;
  const all = s.history ?? [];
  const history = all.filter((p) => p.ts >= Date.now() / 1000 - 24 * 3600);
  const range = (k: "tin" | "tout") => {
    const v = history.map((p) => p[k]).filter((n): n is number => typeof n === "number");
    return v.length ? [Math.min(...v), Math.max(...v)] : null;
  };
  const runs: { a: number; b: number }[] = [];
  for (let i = 0; i < history.length - 1; i++) {
    if (!history[i].heater) continue;
    let j = i; while (j < history.length - 1 && history[j].heater) j++;
    runs.push({ a: history[i].ts * 1000, b: history[j].ts * 1000 }); i = j;
  }

  // since when the heater is in its current state
  let since: number | null = null;
  for (let i = all.length - 1; i >= 0; i--) { if (all[i].heater !== !!th?.heater) break; since = all[i].ts; }
  const sinceMin = since ? (Date.now() / 1000 - since) / 60 : null;

  const data: { t: number; Inside: number | null; Outside: number | null }[] = [];
  history.forEach((p, i) => {
    if (i && p.ts - history[i - 1].ts > 15 * 60) data.push({ t: (history[i - 1].ts + 60) * 1000, Inside: null, Outside: null });
    data.push({ t: p.ts * 1000, Inside: p.tin, Outside: p.tout });
  });
  const ticks: number[] = [];
  if (data.length) {
    const d = new Date(data[0].t); d.setMinutes(0, 0, 0); d.setHours(d.getHours() + 1);
    for (let t = d.getTime(); t <= data[data.length - 1].t; t += 3600_000) if (new Date(t).getHours() % 3 === 0) ticks.push(t);
  }
  const pos = s.position;
  const sun = data.length > 1 && pos && Number.isFinite(pos.lat) && Number.isFinite(pos.lon)
    ? sunEvents(data[0].t, data[data.length - 1].t, pos.lat, pos.lon) : [];
  // offline = the Shelly isn't connected or the thermostat hasn't reported for 5 min (same rule as the OFFLINE lamp):
  // then nothing is shown as on, and the whole heating block is dimmed and locked
  const stale = !s.shellyOnline || !th || Date.now() / 1000 - th.ts > 5 * 60;
  const opt = !stale && optimistic && optimistic.until > Date.now() ? optimistic : null;
  const fanOn = !stale && (opt?.fan ?? s.fan ?? th?.fan ?? false);
  const heaterOn = !stale && (opt?.heater ?? !!th?.heater);
  const away = !stale && (opt?.away ?? s.settings?.mode === "off");
  const rin = range("tin"), rout = range("tout");

  return { s, th, history, data, ticks, sun, runs, stale, sinceMin, fanOn, heaterOn, away, rin, rout };
}

// Inside / outside readouts and the 24 h curve (taller on wide screens, where it gets the whole main column).
export function TemperatureReadout() {
  const m = useHeating();
  const wide = useWide();
  if (!m || !m.s) return null;
  if (m.s.error) return <section className="ms-panel ms-sub">Temperatures unavailable ({m.s.error}).</section>;
  const d = derive(m)!;
  const { s, th, data, ticks, sun, runs, rin, rout, stale, sinceMin, heaterOn } = d;
  return (
    <div className={stale ? "opacity-35 grayscale space-y-2" : "space-y-2"} aria-disabled={stale}>
      {data.length > 1 && (
        <section className="ms-cell ms-neon">
          <div className="flex items-baseline justify-between gap-3 mb-2">
            <span className="ms-label">Temperatures</span>
            <span className="ms-sub text-sm" style={{ color: AMBER }}>
              {stale ? "offline" : `${heaterOn ? "On" : "Off"}${sinceMin != null ? ` for ${dur(sinceMin)}` : ""} · ${th!.target}°`}
              {!stale && th?.reason === "maintien" && th.hold_until ? ` held until ${format(new Date(th.hold_until * 1000), "HH:mm")}` : ""}
            </span>
          </div>
          <ResponsiveContainer width="100%" height={wide ? 480 : 300}>
            <ComposedChart data={data} margin={{ top: 10, right: 0, left: -24, bottom: 0 }}>
              <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]} axisLine={false} tickLine={false}
                ticks={ticks} tickFormatter={(v) => format(new Date(v), "HH:mm")} tick={{ fill: "#9e6e33", fontSize: 12 }} />
              <YAxis axisLine={false} tickLine={false} tick={{ fill: "#9e6e33", fontSize: 12 }} unit="°"
                domain={["dataMin - 1", "dataMax + 1"]} allowDecimals={false} />
              <Tooltip labelFormatter={(v) => format(new Date(Number(v)), "HH:mm")}
                formatter={(v) => (typeof v === "number" ? `${v.toFixed(1)}°` : String(v))}
                contentStyle={{ background: "#110b05", border: "none", borderRadius: 2, color: "#ffd18c" }} />
              {sun.map((e) => (
                <ReferenceLine key={`${e.kind}-${e.ts}`} x={e.ts} stroke="#5a4c39" strokeWidth={1} ifOverflow="hidden"
                  label={(p: { viewBox?: { x?: number; y?: number } }) => <SunGlyph x={p.viewBox?.x ?? 0} y={p.viewBox?.y ?? 0} rise={e.kind === "sunrise"} />} />
              ))}
              {runs.map((r) => <ReferenceArea key={r.a} x1={r.a} x2={r.b} fill={AMBER} fillOpacity={0.08} stroke="none" />)}
              <Line type="monotone" dataKey="Outside" stroke={WHITE} color={WHITE} dot={false} strokeWidth={1} connectNulls={false} isAnimationActive={false} />
              <Line type="monotone" dataKey="Inside" stroke={AMBER} color={AMBER} dot={false} strokeWidth={1} connectNulls={false} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </section>
      )}
      <section className="grid grid-cols-2 gap-2">
        <Readout icon={<IconInside color={AMBER} size={18} />} label="inside" value={th?.tin ?? s.temps?.cellule} range={rin} color={(th?.tin ?? 0) >= HOT ? "var(--ms-heat)" : AMBER} />
        <Readout icon={<IconOutside color={WHITE} size={18} />} label="outside" value={th?.tout ?? s.temps?.exterieur} range={rout} color={WHITE} />
      </section>
    </div>
  );
}

// One temperature's cell: below zero the whole cell turns blue.
function Readout({ icon, label, value, range, color }: { icon: React.ReactNode; label: string; value?: number | null; range?: number[] | [number, number] | null; color: string }) {
  const cold = (value ?? 0) < 0;
  return (
    <div className={`ms-cell ${cold ? "ms-cell-cold" : ""}`}>
      <div aria-label={label}>{icon}</div>
      <div className="ms-big text-6xl sm:text-7xl mt-2" style={cold ? undefined : { color }}>{f1(value ?? undefined)}°</div>
      {range && <div className="ms-sub mt-2 text-sm">{f1(range[0])}° → {f1(range[1])}° 24 h</div>}
    </div>
  );
}

// The actions: Heater / Fan / Away tiles, the heater status line and the settings drawer.
export function HeatingControls() {
  const m = useHeating();
  if (!m || !m.s || m.s.error) return null;
  const { s, busy, control } = m;
  const { stale, sinceMin, fanOn, heaterOn, away } = derive(m)!;
  return (
      <section className={`space-y-2 ${stale ? "opacity-35 grayscale pointer-events-none select-none" : ""}`} aria-disabled={stale}>
        <div className="grid grid-cols-2 gap-2">
          <MsToggle on={heaterOn} busy={busy?.startsWith("heat") ?? false} minutes={sinceMin}
            onClick={() => control(heaterOn ? "heat_off" : "heat_on", 30)}
            icon={<IconHeater color="currentColor" size={18} />} label="Heater" />
          <MsToggle on={!!fanOn} busy={busy?.startsWith("fan") ?? false} clock="fan"
            onClick={() => control(fanOn ? "fan_off" : "fan_on", 15)}
            icon={<IconFan color="currentColor" size={18} />} label="Fan" />
        </div>
        <MsToggle on={away} busy={busy?.startsWith("thermo") ?? false} clock="away"
          onClick={() => control(away ? "thermo_on" : "thermo_off")}
          icon={<IconPower color="currentColor" size={18} />} label={away ? `Away · frost guard ${s.settings?.frost ?? 8}°` : "Away"} />
        <div className={`grid gap-2 lg:grid-cols-2 ${busy === "times" ? "ms-pulse" : ""}`}>
          <ModeRow label="Day" temp={s.settings?.day ?? 20} start={s.settings?.day_start ?? "07:30"}
            onTemp={(t) => control("times", undefined, { day: t })} onStart={(v) => control("times", undefined, { day_start: v })} />
          <ModeRow label="Night" temp={s.settings?.night ?? 15} start={s.settings?.night_start ?? "22:00"}
            onTemp={(t) => control("times", undefined, { night: t })} onStart={(v) => control("times", undefined, { night_start: v })} />
        </div>
      </section>
  );
}

function useWide() {
  const [w, setW] = useState(false);
  useEffect(() => {
    const q = window.matchMedia("(min-width: 1024px)");
    const f = () => setW(q.matches); f(); q.addEventListener("change", f);
    return () => q.removeEventListener("change", f);
  }, []);
  return w;
}

// Phone / compatibility: the whole heating block in one column, as before.
export function TemperaturePanel() {
  return <HeatingProvider><TemperatureReadout /><HeatingControls /></HeatingProvider>;
}

// One line of the settings drawer: set point with − / + (half degrees, sent after a short pause) and start time.
function ModeRow({ label, temp, start, onTemp, onStart }: {
  label: string; temp: number; start: string; onTemp: (t: number) => void; onStart: (v: string) => void;
}) {
  const [t, setT] = useState(temp);
  const [v, setV] = useState(start);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => setT(temp), [temp]);
  useEffect(() => setV(start), [start]);
  const bump = (d: number) => {
    const n = Math.min(25, Math.max(5, t + d));
    setT(n);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { if (n !== temp) onTemp(n); }, 900);
  };
  const btn = "ms-key h-11 w-11 text-lg leading-none";
  return (
    <div className="ms-cell flex items-center justify-between gap-2">
      <span className="ms-label w-14">{label}</span>
      <div className="flex items-center gap-2">
        <button type="button" className={btn} onClick={() => bump(-0.5)} aria-label={`${label} cooler`}>−</button>
        <span className="ms-big text-4xl w-[3em] text-center" style={{ color: "#ffa31a" }}>{t.toFixed(1)}°</span>
        <button type="button" className={btn} onClick={() => bump(0.5)} aria-label={`${label} warmer`}>+</button>
      </div>
      <label className="ms-sub flex items-center gap-1">from
        {/* looks like the − / + buttons so it reads as editable; tap → the native time picker */}
        <input type="time" step={900} value={v} onChange={(e) => setV(e.target.value)}
          onBlur={() => { if (v && v !== start) onStart(v); }}
          className="ms-key ms-time ms-big h-11 px-2 text-lg text-center outline-none cursor-pointer w-[4.6em]"
          style={{ color: "#ffa31a", colorScheme: "dark" }} />
      </label>
    </div>
  );
}

// Since when something has been on, noted in this browser when it is seen lighting up.
function useOnMinutes(key: string | undefined, on: boolean) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 20_000); return () => clearInterval(t); }, []);
  if (!key || typeof window === "undefined") return null;
  try {
    if (!on) { localStorage.removeItem(`onSince.${key}`); return null; }
    let since = Number(localStorage.getItem(`onSince.${key}`));
    if (!since) { since = Date.now(); localStorage.setItem(`onSince.${key}`, String(since)); }
    return (Date.now() - since) / 60000;
  } catch { return null; }
}

// A key: icon + name, and in plain words OFF or ON with how long it has been on.
function MsToggle({ on, busy, onClick, icon, label, minutes, clock }: {
  on: boolean; busy: boolean; onClick: () => void; icon: React.ReactNode; label: string; minutes?: number | null; clock?: string;
}) {
  const kept = useOnMinutes(clock, on);
  const m = minutes ?? kept;
  return (
    <button type="button" role="switch" onClick={onClick} disabled={busy} aria-checked={on}
      className={`ms-key ${on || busy ? "ms-key-lit" : ""} ${busy ? "ms-pulse" : ""} flex w-full h-14 items-center gap-3 px-4 text-left`}>
      {icon}
      <span className="truncate">{label}</span>
      <span className="ml-auto text-xs whitespace-nowrap">{on ? `ON${m != null ? ` · ${dur(m)}` : ""}` : "OFF"}</span>
    </button>
  );
}

// Tiny sun at the top of a sunrise / sunset line: a disc with a short tick, up for sunrise, down for sunset.
function SunGlyph({ x, y, rise }: { x: number; y: number; rise: boolean }) {
  const cy = rise ? y + 9 : y + 4;
  const tick = rise ? `M${x} ${cy - 4} V${cy - 8.5} M${x - 2} ${cy - 6.5} L${x} ${cy - 8.5} L${x + 2} ${cy - 6.5}`
    : `M${x} ${cy + 4} V${cy + 8.5} M${x - 2} ${cy + 6.5} L${x} ${cy + 8.5} L${x + 2} ${cy + 6.5}`;
  return (
    <g opacity={0.7} stroke="#ffd18c" strokeWidth={1.2} strokeLinecap="round" strokeLinejoin="round" fill="none">
      <circle cx={x} cy={cy} r={2.6} fill="#070402" />
      <path d={tick} />
    </g>
  );
}
