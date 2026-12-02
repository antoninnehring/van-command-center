"use client";

import { useEffect, useState, useCallback } from "react";
import { formatDistanceToNow } from "date-fns";
import type { SystemOverview, DailyStats, Alert, TimePoint, HistoryMeta, RawDeviceSnapshot, SameHourCompare } from "@/lib/vrm-api";
import { EnergyFlowChart } from "@/components/energy-flow-chart";
import { DailyComparisonChart } from "@/components/daily-comparison-chart";
import { AlertPanel } from "@/components/alert-panel";
import { SolarForecast } from "@/components/solar-forecast";
import { SetupWizard, StartReaderPrompt } from "@/components/setup-wizard";
import { formatKwh, whToKwh } from "@/lib/energy";
import { HeatingProvider, TemperatureReadout, HeatingControls } from "@/components/temperature-panel";
import { BrandLogo } from "@/components/brand-logo";
import { BatteryCells } from "@/components/battery-cells";
import { IconBattery, IconPlug, IconSun } from "@/components/ms-icons";
import { SystemsLed } from "@/components/systems-led";
import { NavCompass } from "@/components/nav-compass";
import { StarlinkCard } from "@/components/starlink-card";
import { StarterCell } from "@/components/starter-cell";
import type { VictronInstallationConfig } from "@/lib/victron-config";
import { at, REMOTE } from "@/lib/base-path";

interface DashboardData {
  todayEnergy?: { solarYield?: number };
  overview: SystemOverview;
  dailyStats: DailyStats[];
  timeseries?: TimePoint[];
  alerts: Alert[];
  lastUpdated: number;
  deviceCount: number;
  devicesStale?: boolean;
  source?: "bluetooth" | "starlink";
  shore?: { on: boolean; since?: number; w?: number } | null;
  bluetoothOff?: boolean;
  installationName?: string;
  history?: HistoryMeta;
  raw_devices?: Record<string, RawDeviceSnapshot>;
  sameHour?: SameHourCompare;
}

function BatteryGauge({ soc, remaining }: { soc: number; remaining: number }) {
  const color =
    soc > 60 ? "bg-emerald-500" : soc > 30 ? "bg-amber-500" : "bg-red-500";
  return (
    <div>
      <div className="flex items-center gap-3">
        <div className="w-full h-5 bg-gray-800 rounded-full overflow-hidden">
          <div
            className={`h-full ${color} rounded-full transition-all duration-1000`}
            style={{ width: `${soc}%` }}
          />
        </div>
        <span className="text-2xl font-mono font-bold min-w-[4ch] text-right">
          {soc}%
        </span>
      </div>
      {remaining > 0 && (
        <div className="text-xs text-gray-500 mt-1">
          ~{remaining >= 60 ? `${Math.floor(remaining / 60)}h ${remaining % 60}m` : `${remaining}m`} remaining
        </div>
      )}
    </div>
  );
}

function StatCard({
  title,
  value,
  unit,
  subtitle,
  icon,
  color = "text-gray-100",
}: {
  title: string;
  value: string | number;
  unit: string;
  subtitle?: string;
  icon: string;
  color?: string;
}) {
  return (
    <div className="ms-panel flex flex-col gap-2">
      <div className="flex items-center gap-2 text-gray-400 text-sm">
        <span className="text-lg">{icon}</span>
        {title}
      </div>
      <div className={`text-3xl font-bold font-mono ${color}`}>
        {typeof value === "number" ? value.toFixed(1) : value}
        <span className="text-base font-normal text-gray-500 ml-1">{unit}</span>
      </div>
      {subtitle && <div className="text-xs text-gray-500">{subtitle}</div>}
    </div>
  );
}

function DeviceStatus({ devices }: { devices: SystemOverview["devices"] }) {
  const entries = Object.entries(devices ?? {});
  if (entries.length === 0) return null;

  return (
    <div className="ms-panel">
      <h3 className="ms-label mb-4" style={{ color: "var(--ms-amber)" }}>Victron devices</h3>
      <div className="space-y-3">
        {entries.map(([id, dev]) => {
          const age = (Date.now() - (dev.last_seen || 0) * 1000) / 1000;
          const alive = age < 120;
          return (
            <div key={id} className="flex items-start gap-3 text-sm" style={{ color: "var(--ms-amber)" }}>
              <div className="mt-1.5 h-2 w-2 rounded-full shrink-0" style={{ background: "var(--ms-amber)", opacity: alive ? 1 : 0.25, boxShadow: alive ? "0 0 6px var(--ms-amber)" : "none" }} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span>{dev.name || id}</span>
                  {dev.typeLabel && (
                    <span className="text-xs opacity-60">{dev.typeLabel}</span>
                  )}
                </div>
                {dev.summary && (
                  <div className="text-xs opacity-80 mt-0.5">{dev.summary}</div>
                )}
                {dev.model && !dev.model.startsWith("<Unknown") && (
                  <div className="text-xs opacity-50 mt-0.5">{dev.model}</div>
                )}
              </div>
              <span className="ml-auto text-xs opacity-50 shrink-0">
                {alive ? `${Math.round(age)} s ago` : "silent"}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// charge phase from the solar charger (bot decodes it in French, the Mac reader in English)
const CHARGE_FR: Record<string, string> = {
  bulk: "bulk", absorption: "absorption", float: "float", storage: "storage", stockage: "storage",
};

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function ExtraDeviceGrid({
  overview,
  rawDevices,
}: {
  overview: SystemOverview;
  rawDevices?: Record<string, RawDeviceSnapshot>;
}) {
  const cards: { title: string; lines: string[] }[] = [];
  const dcdc = overview.dcdc;
  if (dcdc && ((dcdc.power ?? 0) > 1 || (dcdc.output_voltage ?? 0) > 0)) {
    const lines = [];
            if (dcdc.state) lines.push(dcdc.state.replace(/_/g, " "));
    if (dcdc.power) lines.push(`${dcdc.power.toFixed(0)} W out`);
    if (dcdc.input_voltage) lines.push(`${dcdc.input_voltage.toFixed(1)} V in`);
    if (dcdc.output_voltage) lines.push(`${dcdc.output_voltage.toFixed(1)} V out`);
    if (dcdc.output_current) lines.push(`${dcdc.output_current.toFixed(1)} A out`);
    cards.push({ title: "Orion / DC-DC", lines });
  }
  const inv = overview.inverter;
  if (inv && ((inv.ac_in_power ?? 0) !== 0 || inv.ac_in_state || inv.ac_voltage)) {
    const lines = [];
    if (inv.state) lines.push(inv.state.replace(/_/g, " "));
    if (inv.ac_in_state) lines.push(`AC in: ${inv.ac_in_state.replace(/_/g, " ")}`);
    if (inv.ac_in_power) lines.push(`${inv.ac_in_power.toFixed(0)} W in`);
    if (inv.ac_power) lines.push(`${inv.ac_power.toFixed(0)} W out`);
    if (inv.ac_voltage) lines.push(`${inv.ac_voltage.toFixed(0)} V AC`);
    if (inv.ac_current) lines.push(`${inv.ac_current.toFixed(1)} A AC`);
    cards.push({ title: "Inverter / VE.Bus", lines });
  }
  for (const raw of Object.values(rawDevices ?? {})) {
    const kind = raw.type || "";
    if (kind === "SmartLithium" && raw.lithium) {
      const li = raw.lithium as Record<string, unknown>;
      const lines: string[] = [];
      const v = num(li.voltage);
      const t = num(li.temperature);
      if (v != null) lines.push(`${v.toFixed(2)} V`);
      if (t != null) lines.push(`${t.toFixed(0)} C`);
      if (typeof li.balancer === "string") lines.push(String(li.balancer).toLowerCase());
      const cells = Array.isArray(li.cell_voltages)
        ? li.cell_voltages.filter((c): c is number => typeof c === "number")
        : [];
      if (cells.length) {
        lines.push(`cells ${Math.min(...cells).toFixed(2)}–${Math.max(...cells).toFixed(2)} V`);
      }
      cards.push({ title: (raw.typeLabel as string) || "Smart Lithium", lines });
    }
    if (kind === "AcCharger" && raw.charger) {
      const ch = raw.charger;
      const lines: string[] = [];
      if (typeof ch.state === "string") lines.push(ch.state.replace(/_/g, " "));
      const v1 = num(ch.voltage1);
      const i1 = num(ch.current1);
      if (v1 != null) lines.push(`${v1.toFixed(1)} V`);
      if (i1 != null) lines.push(`${i1.toFixed(1)} A`);
      const ac = num(ch.ac_current);
      if (ac != null) lines.push(`${ac.toFixed(1)} A AC`);
      cards.push({ title: "AC charger", lines });
    }
    if (kind === "SmartBatteryProtect" && raw.protect) {
      const p = raw.protect;
      const lines: string[] = [];
      if (typeof p.output_state === "string") lines.push(`output ${p.output_state.toLowerCase()}`);
      const vin = num(p.input_voltage);
      const vout = num(p.output_voltage);
      if (vin != null) lines.push(`${vin.toFixed(1)} V in`);
      if (vout != null) lines.push(`${vout.toFixed(1)} V out`);
      if (typeof p.alarm === "string" && p.alarm !== "NO_ALARM") lines.push(p.alarm);
      cards.push({ title: "Battery Protect", lines });
    }
    if (kind === "DcEnergyMeter" && raw.meter) {
      const m = raw.meter;
      const lines: string[] = [];
      if (typeof m.meter_type === "string") lines.push(m.meter_type.replace(/_/g, " "));
      const v = num(m.voltage);
      const i = num(m.current);
      if (v != null) lines.push(`${v.toFixed(1)} V`);
      if (i != null) lines.push(`${i.toFixed(1)} A`);
      cards.push({ title: "DC energy meter", lines });
    }
  }
  if (!cards.length) return null;
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {cards.map((card, i) => (
        <div key={`${card.title}-${i}`} className="ms-panel">
          <div className="text-sm text-gray-400 mb-2">{card.title}</div>
          <div className="space-y-1 text-sm font-mono text-gray-200">
            {card.lines.map((line) => (
              <div key={line}>{line}</div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function HistoryCaption(_: { history?: HistoryMeta; days: number }) {
  return null;
}

export default function Home() {
  const [tab, setTabState] = useState(0);
  useEffect(() => { try { setTabState(Number(localStorage.getItem("panelTab")) || 0); } catch {} }, []);
  const setTab = (i: number) => { setTabState(i); try { localStorage.setItem("panelTab", String(i)); } catch {} };
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [setup, setSetup] = useState<{
    configured: boolean;
    config: VictronInstallationConfig;
  } | null>(null);
  const [showWizard, setShowWizard] = useState(false);

  const fetchSetup = useCallback(async () => {
    try {
      const res = await fetch(at("/api/setup"), { cache: "no-store" });
      const json = await res.json();
      setSetup({
        configured: Boolean(json.configured),
        config: json.config ?? { installationName: "", devices: [] },
      });
    } catch {
      setSetup({ configured: false, config: { installationName: "", devices: [] } });
    }
  }, []);

  const fetchData = useCallback(async () => {
    try {
      const res = await fetch(at("/api/vrm"), {
        cache: "no-store",
        headers: { "Cache-Control": "no-cache" },
      });
      const json = await res.json();
      if (json.error) {
        setError(json.error);
      } else {
        setData(json);
        setError(null);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to fetch");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSetup();
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("setup") === "1") setShowWizard(true);
    }
  }, [fetchSetup]);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 15_000);

    // Refresh immediately when tab becomes visible after sleep/background
    const onVisible = () => {
      if (document.visibilityState === "visible") fetchData();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [fetchData]);

  if ((showWizard && setup === null) || ((loading && !data) && setup === null)) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-pulse text-gray-400 text-lg">
          Connecting...
        </div>
      </div>
    );
  }

  if (showWizard || (setup && !setup.configured && !data)) {
    return (
      <SetupWizard
        initial={setup?.config ?? null}
        onCancel={setup?.configured || data ? () => setShowWizard(false) : undefined}
        onSaved={(config) => {
          setSetup({ configured: true, config });
          setShowWizard(false);
          if (typeof window !== "undefined") {
            const url = new URL(window.location.href);
            url.searchParams.delete("setup");
            window.history.replaceState({}, "", url.pathname);
          }
          fetchData();
        }}
      />
    );
  }

  if ((loading && !data) || setup === null) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-pulse text-gray-400 text-lg">
          Connecting...
        </div>
      </div>
    );
  }

  if (!data && error === "no-ble-data") {
    return (
      <StartReaderPrompt
        installationName={setup.config.installationName}
        onRetry={fetchData}
        onEdit={() => setShowWizard(true)}
      />
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen flex items-center justify-center p-8">
        <div className="bg-red-950/50 border border-red-800 rounded-2xl p-6 max-w-md">
          <h2 className="text-red-400 font-bold text-lg mb-2">Connection Error</h2>
          <p className="text-red-300 text-sm">{error}</p>
          <button
            onClick={fetchData}
            className="mt-4 px-4 py-2 bg-red-900 hover:bg-red-800 rounded-lg text-sm transition-colors"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const { overview, dailyStats = [], alerts = [] } = data;
  const isStale = !!data.devicesStale;
  const battery = overview?.battery ?? {
    soc: 0,
    voltage: 0,
    current: 0,
    power: 0,
    state: "Unknown",
    temperature: 0,
    consumed_ah: 0,
    remaining_mins: 0,
  };
  const solar = overview?.solar ?? { power: 0, yieldToday: 0 };
  const inverter = overview?.inverter ?? { ac_power: 0 };
  const sameHour = data.sameHour;
  const yieldDiff = sameHour?.available ? sameHour.diffPercent : null;

  const batteryDirection = isStale
    ? "Offline"
    : battery.power > 50
      ? "Charging"
      : battery.power < -50
        ? "Discharging"
        : "Idle";
  const historyDays = data.history?.days ?? dailyStats.length;

  const f1 = (v: number) => v.toFixed(1);
  const flow = isStale ? "offline" : battery.power > 50 ? "charging" : battery.power < -50 ? "discharging" : "idle";
  const remaining = battery.remaining_mins > 0 && battery.power < 0
    ? `≈ ${battery.remaining_mins >= 60 ? `${Math.floor(battery.remaining_mins / 60)} h` : `${battery.remaining_mins} min`} left`
    : "";

  return (
    <div className="min-h-screen px-2 py-3 max-w-xl lg:max-w-5xl mx-auto w-full space-y-2" style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}>
      {data.bluetoothOff && (
        <div className="ms-sub" style={{ color: "var(--ms-heat)" }}>
          Bluetooth is off: turn it on to read the battery and solar.
        </div>
      )}

      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="sr-only">Victron Live</h1>
        <BrandLogo className="w-[60%] max-w-[240px] h-auto" />
        <SystemsLed batteryOk={!isStale && battery.soc > 20} remote={data.source === "starlink"} />
      </header>

      <nav className="ms-tabs">
        {(["REACTOR", "LIFE SUPPORT SYSTEM", "BRIDGE"] as const).map((name, i) => (
          <button key={name} type="button" onClick={() => setTab(i)} className={`ms-tab ${tab === i ? "ms-tab-lit" : ""}`}>
            {name}
          </button>
        ))}
      </nav>

      {tab === 1 && (
        <HeatingProvider>
          <div className="space-y-2"><TemperatureReadout /><HeatingControls /></div>
        </HeatingProvider>
      )}

      {tab === 0 && (
        <div className={`space-y-2 ${isStale ? "opacity-50" : ""}`}>
          <SolarForecast yieldTodayWh={Math.max(solar.yieldToday, data.todayEnergy?.solarYield ?? 0)} timeseries={data.timeseries ?? []} dataIsLive={!isStale} />
          <div className="ms-cell">
            <div className="ms-row">
              <div className="ms-label flex items-center gap-2"><IconBattery color="#dc9e4d" />Battery</div>
              <div className="ms-big text-6xl">{isStale ? "–" : `${Math.round(battery.soc)} %`}</div>
            </div>
            {!isStale && <div className="mt-4"><BatteryCells soc={battery.soc} /></div>}
            <p className="ms-sub mt-3 text-right text-sm">
              {isStale ? "offline" : `${f1(battery.voltage)} V · ${f1(battery.current)} A · ${Math.round(battery.temperature)}°`}
              {!isStale && CHARGE_FR[battery.state?.toLowerCase?.() ?? ""] ? ` · ${CHARGE_FR[battery.state.toLowerCase()]}` : ""}
              {remaining ? ` · ${remaining}` : ""}
            </p>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            {data.shore?.on && (
              <div className="ms-cell ms-cell-shore">
                <div className="ms-label flex items-center gap-2"><IconPlug color="#3dff8a" />Shore</div>
                <div className="ms-big text-4xl mt-2">{data.shore.w && data.shore.w > 50 ? `≈ ${Math.round(data.shore.w)} W` : "connected"}</div>
                {data.shore.since ? <p className="ms-sub mt-2 text-sm">for {formatDistanceToNow(data.shore.since * 1000)}</p> : null}
              </div>
            )}
            <div className={`ms-cell ${!isStale && battery.power < -15 ? "ms-cell-alert" : ""}`}>
              <div className="ms-label">Power</div>
              <div className="ms-big text-4xl mt-2">{isStale ? "–" : `${battery.power > 0 ? "+" : ""}${Math.round(battery.power)} W`}</div>
            </div>
            <div className="ms-cell">
              <div className="ms-label flex items-center gap-2"><IconSun color="#dc9e4d" />Solar</div>
              <div className="ms-big text-4xl mt-2">{isStale ? "–" : `${Math.round(solar.power)} W`}</div>
              <p className="ms-sub mt-2 text-sm">
                {isStale ? "" : `${formatKwh(whToKwh(Math.max(solar.yieldToday, data.todayEnergy?.solarYield ?? 0)))} kWh today`}
                {!isStale && yieldDiff !== null ? ` (${yieldDiff > 0 ? "+" : ""}${yieldDiff.toFixed(0)} % vs yesterday)` : ""}
                {!isStale && inverter.ac_power > 0 ? ` · 230 V: ${Math.round(inverter.ac_power)} W` : ""}
              </p>
            </div>
            <StarterCell />
            {!data.shore?.on && (
              <div className="ms-cell">
                <div className="ms-label">Load</div>
                <div className="ms-big text-4xl mt-2">{isStale ? "–" : `${Math.round(Math.max(0, solar.power - battery.power))} W`}</div>
              </div>
            )}
          </div>
          {dailyStats.length > 1 && (
            <div className="space-y-2">
              <HistoryCaption history={data.history} days={historyDays} />
              <EnergyFlowChart dailyStats={dailyStats} />
              <DailyComparisonChart dailyStats={dailyStats} />
            </div>
          )}
        </div>
      )}

      {tab === 2 && (
        <div className="space-y-2">
          <NavCompass />
          <StarlinkCard />
          <ExtraDeviceGrid
            overview={overview ?? { battery, solar, inverter, alarm: "None", devices: {} }}
            rawDevices={data.raw_devices}
          />
          <AlertPanel alerts={alerts} />
          <DeviceStatus devices={overview?.devices ?? {}} />
        </div>
      )}

      <footer className="pt-6 pb-2 text-center text-xs" style={{ color: "var(--ms-amber)", opacity: 0.6 }}>
        <span className="inline-block h-1.5 w-1.5 rounded-full mr-2 align-middle" style={{ background: isStale ? "#ff3b3b" : "var(--ms-amber)" }} />
        {`updated ${formatDistanceToNow(data.lastUpdated, { addSuffix: true })}`}{data.source === "starlink" ? " · via Starlink" : ""}
        {!REMOTE && <>{" · "}<button type="button" onClick={() => setShowWizard(true)} className="hover:text-white transition-colors">settings</button></>}
      </footer>
    </div>
  );
}
