"use client";

import { useState } from "react";
import { BarChart3, Table2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import { ColumnChart, type ColumnDatum } from "./column-chart";

/** Card with a chart ⇄ table toggle so every chart has an accessible data view. */
export function ColumnChartCard({
  title,
  description,
  data,
  unit,
  money,
  height,
  headline,
}: {
  title: string;
  description?: string;
  data: ColumnDatum[];
  unit: string;
  money?: { currency: string };
  height?: number;
  headline?: React.ReactNode;
}) {
  const [view, setView] = useState<"chart" | "table">("chart");
  const format = (v: number) =>
    money
      ? new Intl.NumberFormat("en-US", { style: "currency", currency: money.currency, notation: v >= 10000 ? "compact" : "standard", maximumFractionDigits: v >= 10000 ? 1 : 0 }).format(v)
      : v.toLocaleString("en-US");
  const empty = data.every((d) => d.value === 0);
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
          {headline && <div className="mt-2">{headline}</div>}
        </div>
        <Segmented
          size="sm"
          ariaLabel={`${title} view`}
          value={view}
          onChange={setView}
          options={[
            { value: "chart", label: <><BarChart3 className="size-3.5" /><span className="sr-only">Chart</span></> },
            { value: "table", label: <><Table2 className="size-3.5" /><span className="sr-only">Table</span></> },
          ]}
        />
      </CardHeader>
      <CardContent>
        {empty ? (
          <div className="flex items-center justify-center text-callout text-muted-foreground" style={{ height: height ?? 240 }}>
            No {unit} in this period yet.
          </div>
        ) : view === "chart" ? (
          <ColumnChart data={data} format={format} height={height} ariaLabel={`${title}: ${data.length} periods`} />
        ) : (
          <div className="max-h-[260px] overflow-y-auto rounded-xl border border-border-subtle">
            <table className="w-full text-subhead">
              <thead className="sticky top-0 bg-surface-sunken text-left text-footnote text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">Period</th>
                  <th className="px-3 py-2 text-right font-medium capitalize">{unit}</th>
                </tr>
              </thead>
              <tbody>
                {data.map((d) => (
                  <tr key={d.key} className="border-t border-border-subtle">
                    <td className="px-3 py-1.5">{d.detail}</td>
                    <td className="px-3 py-1.5 text-right tabular">{format(d.value)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
