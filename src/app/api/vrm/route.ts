import { NextResponse } from "next/server";
import { readFileSync } from "fs";
import { join } from "path";
import { loadInstallation } from "@/lib/victron-config";
import {
  computeSameHour,
  formatWh,
  localClock,
  localIsoDate,
  type HistoryDays,
  type SameHourCompare,
} from "@/lib/same-hour";
import type {
  DailyStats,
  HistoryMeta,
  RawDeviceSnapshot,
  SystemOverview,
} from "@/lib/vrm-api";

export const dynamic = "force-dynamic";

interface BLEData {
  todayEnergy?: { solarYield?: number };
  overview: SystemOverview;
  installationName?: string;
  dailyStats: DailyStats[];
  lastUpdated: number;
  deviceCount: number;
  bluetoothOff?: boolean;
  history?: HistoryMeta;
  raw_devices?: Record<string, RawDeviceSnapshot>;
  sameHour?: SameHourCompare;
}

function loadHistoryDays(): HistoryDays {
  try {
    const raw = readFileSync(join(process.cwd(), "ble-history.json"), "utf-8");
    const parsed = JSON.parse(raw) as { days?: HistoryDays };
    return parsed.days ?? {};
  } catch {
    return {};
  }
}

function resolveSameHour(data: BLEData): SameHourCompare {
  const todayWh = data.overview?.solar?.yieldToday ?? 0;
  return computeSameHour({
    days: loadHistoryDays(),
    todayIso: localIsoDate(),
    clock: localClock(),
    todayWh,
  });
}

function generateAlerts(data: BLEData) {
  const alerts: { id: string; level: "info" | "warning" | "critical"; title: string; message: string; timestamp: number }[] = [];
  const now = Date.now();
  const { overview } = data;
  if (!overview) return alerts;

  if (data.bluetoothOff) {
    alerts.push({
      id: "bluetooth-off",
      level: "critical",
      title: "Bluetooth is off",
      message: "Bluetooth is off — turn it on in Control Center to read Victron devices.",
      timestamp: now,
    });
  }

  // Stale data warning — based on when devices were actually last heard from, not file write time
  const lastSeens = Object.values(overview?.devices ?? {}).map((d) => d.last_seen);
  const newestDeviceSeen = lastSeens.length ? Math.max(...lastSeens) : 0;
  const deviceAgeSecs = now / 1000 - newestDeviceSeen;
  if (!data.bluetoothOff && deviceAgeSecs > 120) {
    const ageMins = Math.round(deviceAgeSecs / 60);
    alerts.push({
      id: "stale-data",
      level: deviceAgeSecs > 300 ? "critical" : "warning",
      title: "Stale data",
      message: `No device heard for ${ageMins >= 60 ? `${Math.floor(ageMins / 60)}h${String(ageMins % 60).padStart(2, "0")}` : `${ageMins} min`}, neither over Bluetooth nor via Starlink.`,
      timestamp: now,
    });
  }

  // Low battery
  const soc = overview.battery?.soc ?? 0;
  if (soc > 0 && soc < 20) {
    alerts.push({
      id: "low-battery",
      level: overview.battery.soc < 10 ? "critical" : "warning",
      title: "Low battery",
      message: `Battery at ${soc}%: cut consumption.`,
      timestamp: now,
    });
  }

  // High battery temperature
  const temp = overview.battery?.temperature ?? 0;
  if (temp > 45) {
    alerts.push({
      id: "high-temp",
      level: "warning",
      title: "High Battery Temperature",
      message: `Battery temperature at ${temp}°C`,
      timestamp: now,
    });
  }

  // Device alarm
  if (overview.alarm && overview.alarm !== "None" && overview.alarm !== "NO_ALARM") {
    alerts.push({
      id: "device-alarm",
      level: "critical",
      title: "Device Alarm",
      message: overview.alarm,
      timestamp: now,
    });
  }

  // Same-hour yield vs calendar yesterday (never full-day vs morning-so-far)
  // the regulator zeroes its own counter in the evening: compare the day's kept total, not that zero
  const kept = data.todayEnergy?.solarYield ?? 0;
  const sameHour = data.sameHour && kept > (data.sameHour.todayWh ?? 0)
    ? {
        ...data.sameHour,
        todayWh: kept,
        diffPercent: data.sameHour.yesterdayWh ? ((kept - data.sameHour.yesterdayWh) / data.sameHour.yesterdayWh) * 100 : data.sameHour.diffPercent,
        weekDiffPercent: data.sameHour.weekAvgWh ? ((kept - data.sameHour.weekAvgWh) / data.sameHour.weekAvgWh) * 100 : data.sameHour.weekDiffPercent,
      }
    : data.sameHour;
  if (sameHour?.available && sameHour.diffPercent != null && sameHour.diffPercent < -50) {
    const yWh = sameHour.yesterdayWh ?? 0;
    alerts.push({
      id: "solar-drop",
      level: "warning",
      title: "Behind yesterday at this hour",
      message: `Yield at this hour is ${Math.abs(sameHour.diffPercent).toFixed(0)}% lower than yesterday (${formatWh(sameHour.todayWh)} vs ${formatWh(yWh)})`,
      timestamp: now,
    });
  }

  // Same-hour vs weekly average of completed days (skip if not enough morning samples)
  if (
    sameHour?.weekAvgWh &&
    sameHour.weekDiffPercent != null &&
    sameHour.weekDiffPercent < -50
  ) {
    alerts.push({
      id: "below-avg",
      level: "info",
      title: "Below average at this hour",
      message: `At this hour, yield (${formatWh(sameHour.todayWh)}) is below your weekly average (${formatWh(sameHour.weekAvgWh)})`,
      timestamp: now,
    });
  }

  // Low remaining time
  const remaining = overview.battery?.remaining_mins ?? 0;
  if (remaining > 0 && remaining < 120) {
    alerts.push({
      id: "low-remaining",
      level: overview.battery.remaining_mins < 30 ? "critical" : "warning",
      title: "Low Battery Time Remaining",
      message: `Estimated ${remaining} minutes of battery remaining`,
      timestamp: now,
    });
  }

  return alerts;
}

const NO_STORE = { "Cache-Control": "no-store, max-age=0" };

const EMPTY_BLE = (): BLEData => ({
  overview: {
    battery: { soc: 0, voltage: 0, current: 0, power: 0, state: "", temperature: 0, consumed_ah: 0, remaining_mins: 0 },
    solar: { power: 0, yieldToday: 0 }, inverter: { ac_power: 0 }, alarm: "None", devices: {},
  },
  dailyStats: [], lastUpdated: 0, deviceCount: 0,
});

interface BotBattery {
  soc?: number; v?: number; a?: number; w?: number; battery_temp?: number; consumed_ah?: number; ttg_min?: number;
  solar_w?: number; yield_wh?: number; charge_state?: string; ts: number;
}
interface Shore { on: boolean; since?: number; w?: number }
interface PowerPoint { ts: number; soc?: number; w?: number; solar?: number }

// The bot gets the same Victron readout through the heating Shelly, over Starlink: used when this Mac
// no longer hears the devices (out of Bluetooth range), and for the shore power it deduces.
async function botState(): Promise<{ battery?: BotBattery; shore?: Shore; power?: PowerPoint[] } | null> {
  const url = process.env.REMOTE_STATE_URL;
  if (!url) return null;
  try {
    const r = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(5000) });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

export async function GET() {
  const dataFile = join(process.cwd(), "ble-data.json");

  try {
    // no Bluetooth file (remote copy): start empty, the bot's Starlink readout fills it in below
    const remote = process.env.NEXT_PUBLIC_REMOTE === "1";
    const data: BLEData = remote ? EMPTY_BLE() : JSON.parse(readFileSync(dataFile, "utf-8"));
    const sameHour = resolveSameHour(data);

    const lastSeens = Object.values(data.overview?.devices ?? {}).map(
      (d) => d.last_seen
    );
    const newestSeen = lastSeens.length ? Math.max(...lastSeens) : 0;
    const devicesStale = (Date.now() / 1000 - newestSeen) > 120;

    const bot = await botState();
    let source = "bluetooth";
    let stale = devicesStale;
    const b = bot?.battery;
    if (devicesStale && b?.ts && Date.now() / 1000 - b.ts < 600 && data.overview) {
      source = "starlink";
      stale = false;
      data.overview.battery = {
        ...data.overview.battery,
        soc: b.soc ?? 0, voltage: b.v ?? 0, current: b.a ?? 0, power: b.w ?? 0,
        state: b.charge_state ?? "", temperature: b.battery_temp ?? 0,
        consumed_ah: b.consumed_ah ?? 0, remaining_mins: b.ttg_min ?? 0,
      };
      data.overview.solar = { ...data.overview.solar, power: b.solar_w ?? 0, yieldToday: b.yield_wh ?? data.overview.solar?.yieldToday ?? 0 };
      data.lastUpdated = b.ts * 1000;
      // today's solar curve from the bot's 5-min history (the Mac's own series stops when it leaves the truck)
      const tz = process.env.TZ || "UTC";
      const today = new Date().toLocaleDateString("en-CA", { timeZone: tz });
      const pts = (bot?.power ?? []).filter((p) => new Date(p.ts * 1000).toLocaleDateString("en-CA", { timeZone: tz }) === today);
      if (pts.length) {
        (data as { timeseries?: unknown }).timeseries = pts.map((p) => ({
          t: new Date(p.ts * 1000).toLocaleTimeString("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit" }),
          solar: p.solar ?? 0, current: 0, soc: p.soc ?? 0, acOut: 0, dcdcW: 0, yield: 0,
        }));
      }
    }

    // alerts once the Starlink readout has stood in: the Mac being out of Bluetooth range is not « stale data »
    const alerts = generateAlerts({ ...data, sameHour }).filter((a) => !(source === "starlink" && a.id === "stale-data"));

    const inst = loadInstallation();
    return NextResponse.json(
      {
        ...data,
        sameHour,
        installationName: data.installationName || inst.installationName || process.env.INSTALLATION_NAME || "",
        alerts,
        devicesStale: stale,
        source,
        shore: bot?.shore ?? null,
      },
      { headers: NO_STORE }
    );
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return NextResponse.json(
        {
          error: "no-ble-data",
          message: "No BLE data file found. Start the BLE reader first: cd ble-reader && python3 reader.py",
        },
        { status: 503, headers: NO_STORE }
      );
    }
    return NextResponse.json(
      { error: "read-error", message: String(err) },
      { status: 500, headers: NO_STORE }
    );
  }
}
