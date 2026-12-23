"use client";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { ChartProps, Point } from "./charts";

const tick = { fill: "var(--muted-foreground)", fontSize: 12 };
export default function Plot({ data, unit, kind, max }: ChartProps) {
  const tip = <Tooltip cursor={kind === "bar" ? { fill: "var(--muted)" } : { stroke: "var(--input)" }} content={({ active, payload }) => { const d = payload?.[0]?.payload as Point | undefined; return active && d ? <div className="rounded-lg border bg-card px-3 py-2 text-sm shadow-sm"><p className="font-semibold">{d.value} {unit}</p><p className="text-muted-foreground">{d.label}{d.note && `, ${d.note}`}</p></div> : null; }} />;
  const axes = [
    <CartesianGrid key="g" vertical={false} stroke="var(--chart-grid)" />,
    <XAxis key="x" dataKey="label" tick={tick} tickLine={false} axisLine={{ stroke: "var(--chart-grid)" }} minTickGap={28} />,
    <YAxis key="y" tick={tick} tickLine={false} axisLine={false} width={44} allowDecimals={false} domain={[0, max ?? "auto"]} />,
  ];
  return (
    <div className="h-56"><ResponsiveContainer width="100%" height="100%">
      {kind === "bar" ? <BarChart data={data} margin={{ top: 6, right: 6, left: 0, bottom: 0 }} barCategoryGap={2}>{axes}{tip}<Bar dataKey="value" fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} /></BarChart>
        : <LineChart data={data} margin={{ top: 6, right: 10, left: 0, bottom: 0 }}>{axes}{tip}<Line dataKey="value" stroke="var(--chart-1)" strokeWidth={2} dot={data.length < 25 ? { r: 4, fill: "var(--chart-1)", strokeWidth: 2, stroke: "var(--card)" } : false} activeDot={{ r: 6 }} isAnimationActive={false} /></LineChart>}
    </ResponsiveContainer></div>
  );
}
