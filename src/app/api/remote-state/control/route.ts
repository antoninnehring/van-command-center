import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const ACTIONS = new Set(["heat_on", "heat_off", "fan_on", "fan_off", "thermo_on", "thermo_off", "times"]);

// Panel buttons → the optional state bot → the heating controller. Same secret URL as the state route.
export async function POST(req: Request) {
  const stateUrl = process.env.REMOTE_STATE_URL;
  if (!stateUrl) return NextResponse.json({ ok: false, message: "REMOTE_STATE_URL is not set" });
  const { action, minutes, day_start, night_start, day, night } = (await req.json().catch(() => ({}))) as { action?: string; minutes?: number; day_start?: string; night_start?: string; day?: number; night?: number };
  if (!action || !ACTIONS.has(action)) return NextResponse.json({ ok: false, message: "unknown action" });
  try {
    const res = await fetch(stateUrl.replace(/\/state$/, "/control"), {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, minutes, day_start, night_start, day, night }), signal: AbortSignal.timeout(20_000),
    });
    return NextResponse.json(await res.json());
  } catch (e) {
    return NextResponse.json({ ok: false, message: e instanceof Error ? e.message : "unreachable" });
  }
}
