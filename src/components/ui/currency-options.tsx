import { CURRENCIES } from "@/lib/constants";

/** <option> list for a currency <select>. Keeps an unlisted current value selectable. */
export function CurrencyOptions({ current }: { current?: string }) {
  const listed = CURRENCIES.some((c) => c.code === current);
  return (
    <>
      {current && !listed && <option value={current}>{current}</option>}
      {CURRENCIES.map((c) => (
        <option key={c.code} value={c.code}>
          {c.code} — {c.name}
        </option>
      ))}
    </>
  );
}
