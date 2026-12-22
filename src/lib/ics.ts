export type IcsEvent = {
  uid: string;
  title: string;
  start: string;
  end: string;
  location?: string;
  description?: string;
  /** Bump when an event changes so calendars replace it. */
  sequence?: number;
  cancelled?: boolean;
};

const stamp = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const esc = (v: string) => v.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");

/** Folds lines longer than 75 octets, as RFC 5545 requires. */
function fold(line: string) {
  const out: string[] = [];
  let rest = line;
  while (new TextEncoder().encode(rest).length > 75) {
    let cut = 74;
    while (new TextEncoder().encode(rest.slice(0, cut)).length > 74) cut--;
    out.push(rest.slice(0, cut));
    rest = " " + rest.slice(cut);
  }
  out.push(rest);
  return out.join("\r\n");
}

/** An iCalendar file with one or more events (downloads, email attachments, subscription feeds). */
export function buildCalendar(events: IcsEvent[], name?: string) {
  const now = stamp(new Date().toISOString());
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Tempo//Citas//ES",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    name ? `X-WR-CALNAME:${esc(name)}` : "",
    name ? "REFRESH-INTERVAL;VALUE=DURATION:PT15M" : "",
    ...events.flatMap((e) => [
      "BEGIN:VEVENT",
      `UID:${e.uid}@tempo`,
      `DTSTAMP:${now}`,
      `DTSTART:${stamp(e.start)}`,
      `DTEND:${stamp(e.end)}`,
      `SUMMARY:${esc(e.title)}`,
      e.location ? `LOCATION:${esc(e.location)}` : "",
      e.description ? `DESCRIPTION:${esc(e.description)}` : "",
      e.sequence ? `SEQUENCE:${e.sequence}` : "",
      e.cancelled ? "STATUS:CANCELLED" : "STATUS:CONFIRMED",
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
  ]
    .filter(Boolean)
    .map(fold)
    .join("\r\n");
}

export function buildIcs(event: IcsEvent) {
  return buildCalendar([event]);
}

/** "Add to Google Calendar" link for one event. */
export function googleCalendarUrl(e: { title: string; start: string; end: string; location?: string; description?: string }) {
  const p = new URLSearchParams({ action: "TEMPLATE", text: e.title, dates: `${stamp(e.start)}/${stamp(e.end)}` });
  if (e.location) p.set("location", e.location);
  if (e.description) p.set("details", e.description);
  return `https://calendar.google.com/calendar/render?${p}`;
}

export function downloadIcs(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
