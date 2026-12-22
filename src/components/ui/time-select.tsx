import { NativeSelect } from "@/components/ui/input";
import { formatTimeOfDay } from "@/lib/format";

const STEPS = Array.from({ length: 96 }, (_, i) => `${String(Math.floor(i / 4)).padStart(2, "0")}:${String((i % 4) * 15).padStart(2, "0")}`);

/**
 * Time of day as a list (every 15 minutes), shown as "9:00 AM" or "09:00"
 * depending on the business's region. Replaces <input type="time">, whose
 * format depends on the phone's language, not the business. Value is "HH:mm".
 */
export function TimeSelect({ timezone, value, defaultValue, ...props }: React.ComponentProps<"select"> & { timezone?: string }) {
  const current = String(value ?? defaultValue ?? "").slice(0, 5);
  const options = current && !STEPS.includes(current) ? [...STEPS, current].sort() : STEPS;
  return (
    <NativeSelect value={value} defaultValue={defaultValue} {...props}>
      <option value="" disabled>
        --:--
      </option>
      {options.map((t) => (
        <option key={t} value={t}>
          {formatTimeOfDay(t, timezone)}
        </option>
      ))}
    </NativeSelect>
  );
}
