"use client";

import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import type { DailyStats } from "@/lib/vrm-api";
import { format, parseISO } from "date-fns";
import { whToKwh } from "@/lib/energy";

export function EnergyFlowChart({ dailyStats }: { dailyStats: DailyStats[] }) {
  const chartData = dailyStats.map((d) => ({
    date: format(parseISO(d.date), "d MMM"),
    Production: Number(whToKwh(d.solarYield).toFixed(2)),
  }));

  return (
    <div className="ms-panel">
      <h3 className="ms-label mb-4">Solar production, day by day</h3>

      <div className="ms-neon" style={{ color: "#ffd18c" }}>
        <ResponsiveContainer width="100%" height={260}>
          <AreaChart data={chartData} margin={{ top: 10, right: 0, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id="solarGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#ffd18c" stopOpacity={0.25} />
                <stop offset="100%" stopColor="#ffd18c" stopOpacity={0} />
              </linearGradient>
            </defs>
            <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fill: "#9e6e33", fontSize: 13 }} minTickGap={40} />
            <YAxis axisLine={false} tickLine={false} tick={{ fill: "#9e6e33", fontSize: 13 }} unit=" kWh" width={72} />
            <Tooltip contentStyle={{ background: "#110b05", border: "1px solid #2a1d0c", borderRadius: 12, color: "#ffd18c" }} />
            <Area type="monotone" dataKey="Production" stroke="#ffd18c" strokeWidth={2.5} fill="url(#solarGrad)" unit=" kWh" isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
