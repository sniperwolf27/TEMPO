import { Segmented } from "@/components/ui/segmented";
import { RANGE_PRESETS, type DateRange } from "@/lib/queries/business";

/** Date range presets as links, preserving other query params. */
export function RangePicker({ range, basePath, params = {} }: { range: DateRange; basePath: string; params?: Record<string, string | undefined> }) {
  const href = (value: string) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v && k !== "range" && k !== "from" && k !== "to") sp.set(k, v);
    sp.set("range", value);
    return `${basePath}?${sp.toString()}`;
  };
  return (
    <Segmented
      ariaLabel="Date range"
      value={range.preset}
      options={RANGE_PRESETS.map((p) => ({ value: p.value, label: p.label, href: href(p.value) }))}
    />
  );
}
