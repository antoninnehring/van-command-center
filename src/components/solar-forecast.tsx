"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  ReferenceLine,
} from "recharts";
import { format, parseISO } from "date-fns";
import { externalInput } from "@/lib/consumption-math";
import { formatKwh, whToKwh } from "@/lib/energy";
import { weatherInfo, type DayWeather, type HourlyPoint, type SolarEstimate } from "@/lib/solar-forecast";
import { at } from "@/lib/base-path";

interface ForecastResponse {
  needsLocation?: boolean;
  message?: string;
  error?: string;
  location?: {
    latitude: number;
    longitude: number;
    timezone: string;
    label?: string | null;
    source: "query" | "env" | "config" | "ip";
  };
  todayIso?: string;
  estimate?: SolarEstimate;
  days?: DayWeather[];
  hourly?: HourlyPoint[];
  observedPeakW?: number;
  consumption?: number[] | null;   // projected, watts for each hour
  volts?: number;
  balancePct?: number | null;
  midnightSoc?: number | null;
  balanceKwh?: number | null;      // the day's projected surplus (+) or deficit (−)
}

interface TimePoint {
  t: string;
  solar: number;
  current?: number;
  dcdcW?: number;
}

function sunClock(iso: string): string {
  if (!iso) return "—";
  const t = iso.includes("T") ? iso.slice(11, 16) : iso;
  return t;
}

function WeatherGlyph({ code, label }: { code: number; label: string }) {
  const kind =
    code === 0 || code === 1
      ? "sun"
      : code === 2
        ? "partly"
        : code >= 51 && code < 70
          ? "rain"
          : code >= 71 && code < 80
            ? "snow"
            : code >= 80 && code < 90
              ? "rain"
              : code >= 95
                ? "storm"
                : "cloud";
  const stroke = kind === "sun" || kind === "partly" ? "#fbbf24" : "#d1d5db";
  return (
    <svg
      viewBox="0 0 24 24"
      className="w-5 h-5 mx-auto mt-1"
      fill="none"
      stroke={stroke}
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-label={label}
      role="img"
    >
      {(kind === "sun" || kind === "partly") && (
        <>
          <circle cx={kind === "partly" ? 9 : 12} cy={kind === "partly" ? 9 : 12} r="3.2" />
          {kind === "sun" && (
            <>
              <path d="M12 3v2.2M12 18.8V21M4.2 12H2M22 12h-2.2M6.1 6.1 4.6 4.6M19.4 19.4l-1.5-1.5M6.1 17.9 4.6 19.4M19.4 4.6l-1.5 1.5" />
            </>
          )}
        </>
      )}
      {(kind === "cloud" || kind === "partly" || kind === "rain" || kind === "snow" || kind === "storm") && (
        <path d="M7.5 16.5h9.2a3.3 3.3 0 0 0 .4-6.6 4.6 4.6 0 0 0-8.7-1.5A3.6 3.6 0 0 0 7.5 16.5Z" />
      )}
      {kind === "rain" && (
        <>
          <path d="M9 18.5v2M12 18.2v2.4M15 18.5v2" />
        </>
      )}
      {kind === "snow" && (
        <>
          <path d="M9 18.8h.01M12 19.4h.01M15 18.8h.01" />
        </>
      )}
      {kind === "storm" && <path d="M11 14.5 9.5 18h3L11 21" />}
    </svg>
  );
}


export function SolarForecast({
  yieldTodayWh,
  timeseries,
  dataIsLive,
}: {
  yieldTodayWh: number;
  timeseries: TimePoint[];
  dataIsLive: boolean;
}) {
  const [forecast, setForecast] = useState<ForecastResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchForecast = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(at("/api/forecast"));
      const json = (await res.json()) as ForecastResponse;
      if (json.error) {
        setError(json.message ?? json.error);
        setForecast(null);
      } else {
        setForecast(json);
        setError(null);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Forecast failed");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchForecast();
    const interval = setInterval(fetchForecast, 15 * 60_000);
    return () => clearInterval(interval);
  }, [fetchForecast]);

  const producedKwh = dataIsLive ? whToKwh(yieldTodayWh) : 0;
  const estimate = forecast?.estimate;
  const todayKwh = estimate?.todayKwh ?? 0;
  const progress = todayKwh > 0 ? Math.min(100, (producedKwh / todayKwh) * 100) : 0;

  // the chart spans today's daylight, sunrise to sunset; each hour is plotted at its middle
  const today = forecast?.days?.find((d) => d.date === forecast?.todayIso) ?? forecast?.days?.[0];
  const clock = (iso?: string) => { const m = /T(\d\d):(\d\d)/.exec(iso ?? ""); return m ? Number(m[1]) + Number(m[2]) / 60 : null; };
  const rise = clock(today?.sunrise) ?? 7, set = clock(today?.sunset) ?? 17;
  const chartData = useMemo(() => {
    const hourly = forecast?.hourly ?? [];
    if (hourly.length === 0) return [];
    const volts = forecast?.volts ?? 26.4;
    const actualByHour = new Map<number, { sum: number; n: number; load: number; input: number }>();
    for (const point of timeseries) {
      const hour = Number(point.t.slice(0, 2));
      if (!Number.isFinite(hour)) continue;
      const cur = actualByHour.get(hour) ?? { sum: 0, n: 0, load: 0, input: 0 };
      const usual = forecast?.consumption?.[hour] ?? 0;
      const input = externalInput(point, volts, usual);
      cur.sum += point.solar;
      cur.input += input;
      // while shore or DC-DC charges, the draw can't be read from the battery: the usual draw stands in
      cur.load += input - (point.dcdcW ?? 0) > 0 ? usual : Math.max(0, point.solar + (point.dcdcW ?? 0) - volts * (point.current ?? 0));
      cur.n += 1;
      actualByHour.set(hour, cur);
    }
    const nowH = new Date().getHours();
    // the whole day, so the projected consumption shows at night too
    return Array.from({ length: 24 }, (_, hour) => {
      const h = hourly.find((x) => x.hour === hour);
      const actual = actualByHour.get(hour);
      return {
        x: hour + 0.5,
        expected: h && hour + 1 > rise && hour < set ? Math.round(h.expectedW) : 0,
        actual: actual && actual.n > 0 ? Math.round(actual.sum / actual.n) : undefined,
        // one consumption line: measured so far (plain), projected from the current hour on (dashed); they meet at now
        used: hour <= nowH && actual && actual.n > 0 ? Math.round(actual.load / actual.n) : undefined,
        input: actual && actual.n > 0 && actual.input / actual.n > 40 ? Math.round(actual.input / actual.n) : hour <= nowH ? 0 : undefined,
        load: forecast?.consumption && hour >= nowH
          ? (hour === nowH && actual && actual.n > 0 ? Math.round(actual.load / actual.n) : Math.round(forecast.consumption[hour]))
          : undefined,
        clouds: h?.cloudCover ?? 0,
      };
    });
  }, [forecast?.hourly, forecast?.consumption, timeseries, rise, set]);

  if (loading && !forecast) {
    return (
      <section className="ms-panel">
        <div className="animate-pulse ms-sub">Solar forecast…</div>
      </section>
    );
  }

  if (forecast?.needsLocation) {
    return (
      <section className="ms-panel space-y-2">
        <h3 className="ms-label">Solar forecast</h3>
        <p className="text-sm text-gray-500">
          {forecast.message ?? "Could not resolve site location from this Mac’s public IP."}
        </p>
      </section>
    );
  }

  if (error && !estimate) {
    return (
      <section className="ms-panel">
        <h3 className="ms-label mb-2">Solar forecast</h3>
        <p className="text-sm text-red-400">{error}</p>
      </section>
    );
  }

  if (!estimate || !forecast?.days) return null;

  const loc = forecast.location;
  const yest = estimate.yesterday;
  const cloudCut = Math.round((1 - Math.min(estimate.cloudFactor, 1)) * 100);
  const yestDelta = yest ? Math.round((yest.factor - 1) * 100) : 0;

  return (
    <section className="ms-panel space-y-6">
      <div className="grid gap-6">
        <div>
          <div className="ms-label">Solar forecast</div>
          <div className="ms-big ms-glow-sun text-6xl md:text-7xl mt-2">{formatKwh(todayKwh, 1)} kWh</div>
          <div className="ms-sub mt-2">
            {dataIsLive ? `${formatKwh(producedKwh, 1)} kWh so far` : "waiting for readings"}
            {estimate.remainingKwh > 0.05 ? `, ${formatKwh(estimate.remainingKwh, 1)} to come` : ", day over"}
          </div>
          <div className="h-1.5 rounded-full overflow-hidden mt-4" style={{ background: "#2a1d0c" }}>
            <div className="h-full rounded-full transition-all duration-1000"
              style={{ width: `${progress}%`, background: "#ffd18c", boxShadow: "0 0 12px #ffd18c" }} />
          </div>
        </div>
        <div className="ms-sub space-y-1">
          <p>
            {forecast.days[0] ? `Sunrise ${sunClock(forecast.days[0].sunrise)}, sunset ${sunClock(forecast.days[0].sunset)}` : ""}, {estimate.daylightHours.toFixed(1)} h of daylight
          </p>
          <p>
            Clear sky: {formatKwh(estimate.clearSkyKwh)} kWh{cloudCut > 3 ? `, −${cloudCut} % clouds` : ""}
            {yest ? ` · ${yest.isCalendarYesterday ? "yesterday" : format(parseISO(yest.date), "d MMM")} ${formatKwh(yest.yieldKwh)} kWh` : ""}
          </p>
        </div>
      </div>

      {chartData.length > 4 && dataIsLive && (
        <div>
          <p className="ms-sub mb-2 flex flex-wrap gap-x-4">
            <span style={{ color: "#ffd18c" }}>Measured</span><span style={{ color: "#a07a40" }}>Forecast</span>
            {forecast?.consumption && <span style={{ color: "#ff6b5c" }}>Consumption</span>}
            <span style={{ color: "#3dff8a" }}>Shore / DC-DC</span>
          </p>
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="forecastGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#ffd18c" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#ffd18c" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="x" type="number" domain={[0, 24]} axisLine={false} tickLine={false}
                ticks={[3, 6, 9, 12, 15, 18, 21]}
                tickFormatter={(v: number) => `${String(Math.floor(v)).padStart(2, "0")}:${String(Math.round((v % 1) * 60)).padStart(2, "0")}`}
                tick={{ fill: "#9e6e33", fontSize: 12 }} />
              <YAxis axisLine={false} tickLine={false} tick={{ fill: "#9e6e33", fontSize: 12 }} unit=" W" width={48} />
              <Tooltip
                contentStyle={{ background: "#110b05", border: "1px solid #2a1d0c", borderRadius: 12, color: "#ffd18c" }}
                formatter={(value) => [`${Number(value ?? 0)} W`]}
                labelFormatter={(v) => { const n = Number(v); return `${String(Math.floor(n)).padStart(2, "0")}:${String(Math.round((n % 1) * 60)).padStart(2, "0")}`; }}
              />
              <Area
                type="monotone"
                dataKey="expected"
                name="Forecast"
                stroke="#5a4c39"
                strokeWidth={1}
                fill="url(#forecastGrad)"
              />
              <Area
                type="monotone"
                dataKey="actual"
                name="Measured"
                stroke="#ffd18c"
                fill="none"
                strokeWidth={1}
                connectNulls={false}
              />
              <Area type="linear" dataKey="input" name="Shore / DC-DC" stroke="#3dff8a" strokeOpacity={0.85} strokeWidth={1}
                fill="#3dff8a" fillOpacity={0.12} connectNulls={false} isAnimationActive={false} />
              <Area type="monotone" dataKey="used" name="Consumption" stroke="#ff6b5c" strokeOpacity={0.9}
                strokeWidth={1} fill="none" connectNulls={false} isAnimationActive={false} />
              <Area type="monotone" dataKey="load" name="Projected use" stroke="#ff6b5c" strokeOpacity={0.8} strokeDasharray="4 4"
                strokeWidth={1} fill="none" connectNulls={false} isAnimationActive={false} />
              <ReferenceLine x={rise} stroke="#5a4c39" label={{ value: `Sunrise ${sunClock(today?.sunrise ?? "")}`, position: "insideTopRight", fill: "#9e6e33", fontSize: 11 }} />
              <ReferenceLine x={set} stroke="#5a4c39" label={{ value: `Sunset ${sunClock(today?.sunset ?? "")}`, position: "insideTopRight", fill: "#9e6e33", fontSize: 11 }} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}

      {forecast?.balancePct != null && (
        <div className={`ms-cell ${forecast.balancePct < 0 ? "ms-cell-alert" : ""}`}>
          <div className="ms-label">{forecast.balancePct < 0 ? "Deficit today" : "Surplus today"}</div>
          <div className="ms-big text-4xl mt-2">{forecast.balancePct > 0 ? "+" : ""}{Math.round(forecast.balancePct)} %</div>
          <p className="ms-sub mt-2 text-sm">
            {forecast.midnightSoc != null ? `≈ ${Math.round(forecast.midnightSoc)} % at midnight · ` : ""}
            {(forecast.balanceKwh ?? 0) > 0 ? "+" : ""}{(forecast.balanceKwh ?? 0).toFixed(1)} kWh
          </p>
        </div>
      )}

      <div className="grid grid-cols-4 gap-2">
        {forecast.days.slice(0, 4).map((day) => {
          const info = weatherInfo(day.weatherCode);
          const isToday = day.date === forecast.todayIso;
          return (
            <div key={day.date} className={`ms-key text-center py-3 ${isToday ? "ms-key-lit" : ""}`} style={{ cursor: "default" }}>
              <div className={`text-sm ${isToday ? "text-white" : "text-[color:var(--ms-dim)]"}`}>
                {isToday ? "today" : format(parseISO(day.date), "EEE")}
              </div>
              <WeatherGlyph code={day.weatherCode} label={info.label} />
              <div className="ms-big text-4xl mt-1" style={{ color: "var(--ms-sun)" }}>{formatKwh(day.estimatedKwh, 1)}</div>
              {isToday && dataIsLive && <div className="text-xs text-[color:var(--ms-dim)]">actual {formatKwh(producedKwh, 1)}</div>}
            </div>
          );
        })}
      </div>
    </section>
  );
}
