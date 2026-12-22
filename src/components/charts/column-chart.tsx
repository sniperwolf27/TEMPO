"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export type ColumnDatum = { key: string; label: string; detail: string; value: number };

/**
 * Single-series column chart (one measure, one axis). Colour is the brand
 * accent; text stays in text tokens. A table view is provided by ChartCard.
 */
export function ColumnChart({
  data,
  format = (v) => v.toLocaleString("es-MX"),
  height = 240,
  ariaLabel,
  color = "var(--primary)",
}: {
  data: ColumnDatum[];
  format?: (value: number) => string;
  height?: number;
  ariaLabel: string;
  color?: string;
}) {
  const dense = data.length > 20;
  return (
    <div role="img" aria-label={ariaLabel} style={{ height }} className="w-full [&_.recharts-surface]:outline-none">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barCategoryGap={dense ? 1 : "22%"}>
          <CartesianGrid vertical={false} stroke="var(--border-subtle)" />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
            interval="preserveStartEnd"
            minTickGap={16}
            tickMargin={8}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={52}
            allowDecimals={false}
            tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
            tickFormatter={(v: number) => format(v)}
          />
          <Tooltip
            cursor={{ fill: "var(--fill)", opacity: 0.6 }}
            isAnimationActive={false}
            content={({ active, payload }) => {
              const d = payload?.[0]?.payload as ColumnDatum | undefined;
              if (!active || !d) return null;
              return (
                <div className="rounded-xl border border-border-subtle bg-surface-raised px-3 py-2 shadow-popover">
                  <div className="text-footnote text-muted-foreground">{d.detail}</div>
                  <div className="text-callout font-semibold tabular">{format(d.value)}</div>
                </div>
              );
            }}
          />
          <Bar dataKey="value" fill={color} radius={dense ? [2, 2, 0, 0] : [4, 4, 0, 0]} maxBarSize={40} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
