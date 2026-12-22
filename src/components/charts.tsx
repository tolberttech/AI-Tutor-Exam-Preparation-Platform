"use client";
import dynamic from "next/dynamic";
import { useState } from "react";
import { Button } from "./ui/button";
import { Table } from "./ui/display";

export interface Point { label: string; value: number; note?: string }
export interface ChartProps { data: Point[]; unit: string; name: string; kind: "bar" | "line"; max?: number }
// Recharts is large, so phones fetch it only on pages that show a chart.
const Plot = dynamic(() => import("./chart-plot"), { ssr: false, loading: () => <div className="h-56" /> });

/** One series, one axis, with the same figures available as a table. */
export function Chart(p: ChartProps) {
  const [table, setTable] = useState(false);
  return (
    <figure aria-label={p.name}>
      <figcaption className="mb-2 flex items-center justify-between gap-3"><span className="text-sm text-muted-foreground">{p.name}</span><Button variant="ghost" size="sm" onClick={() => setTable(!table)}>{table ? "Show chart" : "Show table"}</Button></figcaption>
      {table ? <div className="max-h-72 overflow-y-auto"><Table head={["When", p.unit]}>{p.data.map((d, i) => <tr key={i}><td>{d.label}{d.note && `, ${d.note}`}</td><td>{d.value}</td></tr>)}</Table></div> : <Plot {...p} />}
    </figure>
  );
}
