"use client";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
  ReferenceLine,
} from "recharts";
import type { DailyStats } from "@/lib/vrm-api";
import { format, parseISO, isToday, isYesterday } from "date-fns";
import { formatKwh, whToKwh } from "@/lib/energy";

export function DailyComparisonChart({ dailyStats }: { dailyStats: DailyStats[] }) {
  const last7 = dailyStats.slice(-7);
  const completed = last7.filter((d) => !isToday(parseISO(d.date)));
  const avg =
    completed.length > 0
      ? completed.reduce((s, d) => s + whToKwh(d.solarYield), 0) / completed.length
      : 0;

  const chartData = last7.map((d) => {
    const date = parseISO(d.date);
    let label = format(date, "EEE");
    if (isToday(date)) label = "today";
    else if (isYesterday(date)) label = "yday";

    return {
      name: label,
      Production: Number(whToKwh(d.solarYield).toFixed(2)),
      "SOC Range": [d.batterySOCMin, d.batterySOCMax],
      isToday: isToday(date),
    };
  });

  return (
    <div className="ms-panel">
      <h3 className="ms-label">Last 7 days</h3>
      <p className="ms-sub mb-4">Average {formatKwh(avg, 1)} kWh per day</p>
      <ResponsiveContainer width="100%" height={280}>
        <BarChart data={chartData}>
          <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: "#9e6e33", fontSize: 13 }} />
          <YAxis axisLine={false} tickLine={false} tick={{ fill: "#9e6e33", fontSize: 13 }} unit=" kWh" width={72} />
          <Tooltip
            cursor={{ fill: "rgba(255,255,255,0.03)" }}
            contentStyle={{ background: "#110b05", border: "1px solid #2a1d0c", borderRadius: 12, color: "#ffd18c" }}
          />
          <ReferenceLine
            y={avg}
            stroke="#9e6e33"
            label={{ value: "average", fill: "#9e6e33", fontSize: 12, position: "insideTopRight" }}
          />
          <Bar dataKey="Production" radius={[6, 6, 0, 0]} unit=" kWh" isAnimationActive={false}>
            {chartData.map((entry, index) => (
              <Cell
                key={index}
                fill="#ffd18c" fillOpacity={entry.isToday ? 1 : 0.45}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
