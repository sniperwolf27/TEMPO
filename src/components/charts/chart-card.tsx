"use client";

import { useState } from "react";
import { BarChart3, Table2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import { formatMoney, formatNumber } from "@/lib/format";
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
      ? formatMoney(Math.round(v * 100), money.currency, { compact: v >= 10000 })
      : formatNumber(v);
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
          ariaLabel={`Vista de ${title.toLowerCase()}`}
          value={view}
          onChange={setView}
          options={[
            { value: "chart", label: <><BarChart3 className="size-3.5" /><span className="sr-only">Gráfico</span></> },
            { value: "table", label: <><Table2 className="size-3.5" /><span className="sr-only">Tabla</span></> },
          ]}
        />
      </CardHeader>
      <CardContent>
        {empty ? (
          <div className="flex items-center justify-center text-callout text-muted-foreground" style={{ height: height ?? 240 }}>
            Aún no hay {unit} en este periodo.
          </div>
        ) : view === "chart" ? (
          <ColumnChart data={data} format={format} height={height} ariaLabel={`${title}: ${data.length} periodos`} />
        ) : (
          <div className="max-h-[260px] overflow-y-auto rounded-xl border border-border-subtle">
            <table className="w-full text-subhead">
              <thead className="sticky top-0 bg-surface-sunken text-left text-footnote text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">Periodo</th>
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
