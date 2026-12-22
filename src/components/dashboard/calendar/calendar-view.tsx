"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { addDays, addMonths, eachDayOfInterval, parseISO } from "date-fns";
import { ChevronLeft, ChevronRight, GripVertical, Lock } from "lucide-react";
import { toast } from "sonner";
import { rescheduleAppointment } from "@/actions/appointments";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { APPOINTMENT_STATUS } from "@/lib/constants";
import { capitalize, format, formatInZone, localDateTime, startOfLocalDay, uses24h } from "@/lib/format";
import type { ScheduleException, StaffAppointment, StaffEmployee, StaffService } from "@/lib/queries/business";
import { cn } from "@/lib/utils";
import { AppointmentSheet } from "../appointment-sheet";
import { NewAppointmentDialog } from "../new-appointment-dialog";

const PX = 1.1; // pixels per minute
const SNAP = 15;
const MOVABLE = new Set(["pending", "confirmed"]);

type Mode = "day" | "week" | "month";
type Hours = { weekday: number; opens_at: string; closes_at: string };
type Column = { key: string; day: string; employeeId: string | null; label: React.ReactNode; sub?: string };
type Segment = { start: number; end: number; label?: string };
type Drag = { id: string; pointerId: number; startX: number; startY: number; deltaMin: number; colKey: string; moved: boolean };

const toMin = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};
const pad = (n: number) => String(n).padStart(2, "0");
const hhmm = (min: number) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;

export function CalendarView({
  view,
  date,
  today,
  fromDay,
  toDayExclusive,
  employeeFilter,
  business,
  canCreateCustomers,
  team,
  services,
  appointments,
  exceptions,
  hours,
  nowMs,
}: {
  view: Mode;
  date: string;
  today: string;
  fromDay: string;
  toDayExclusive: string;
  employeeFilter: string | null;
  business: { id: string; timezone: string; currency: string };
  canCreateCustomers: boolean;
  team: StaffEmployee[];
  services: StaffService[];
  appointments: StaffAppointment[];
  exceptions: ScheduleException[];
  hours: Hours[];
  nowMs: number;
}) {
  const tz = business.timezone;
  const router = useRouter();
  const [navigating, startNav] = useTransition();
  const [items, setItems] = useState(appointments);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newAt, setNewAt] = useState<{ date: string; time?: string; employeeId?: string } | null>(null);
  const [now, setNow] = useState(nowMs);
  const [drag, setDrag] = useState<Drag | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const [itemsSource, setItemsSource] = useState(appointments);
  if (appointments !== itemsSource) {
    // Server data changed (refresh after a mutation): drop optimistic state.
    setItemsSource(appointments);
    setItems(appointments);
  }
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);

  const go = (changes: Partial<{ view: Mode; date: string; employee: string | null }>) => {
    const next = { view, date, employee: employeeFilter, ...changes };
    const sp = new URLSearchParams({ view: next.view, date: next.date });
    if (next.employee) sp.set("employee", next.employee);
    startNav(() => router.push(`/dashboard/calendar?${sp}`, { scroll: false }));
  };
  const shift = (dir: 1 | -1) => {
    const d = parseISO(date);
    const next = view === "day" ? addDays(d, dir) : view === "week" ? addDays(d, 7 * dir) : addMonths(d, dir);
    go({ date: format(next, "yyyy-MM-dd") });
  };

  const minuteOfDay = (iso: string | number) => {
    const [h, m] = formatInZone(new Date(iso), tz, "H:m").split(":").map(Number);
    return h * 60 + m;
  };
  const dayOf = (iso: string | number) => formatInZone(new Date(iso), tz, "yyyy-MM-dd");

  const teamById = useMemo(() => new Map(team.map((t) => [t.id, t])), [team]);
  const visibleTeam = employeeFilter
    ? team.filter((t) => t.id === employeeFilter)
    : team.filter((t) => t.is_active || items.some((a) => a.employee_id === t.id));
  const visibleItems = employeeFilter ? items.filter((a) => a.employee_id === employeeFilter) : items;

  // Visible hours: union of business hours, schedules and booked times.
  const [gridStart, gridEnd] = useMemo(() => {
    let lo = Infinity;
    let hi = -Infinity;
    for (const h of hours) {
      lo = Math.min(lo, toMin(h.opens_at));
      hi = Math.max(hi, toMin(h.closes_at));
    }
    for (const t of visibleTeam)
      for (const s of t.schedules) {
        lo = Math.min(lo, toMin(s.start_time));
        hi = Math.max(hi, toMin(s.end_time));
      }
    for (const a of visibleItems) {
      lo = Math.min(lo, minuteOfDay(a.starts_at));
      const e = dayOf(a.ends_at) !== dayOf(a.starts_at) ? 1440 : minuteOfDay(a.ends_at);
      hi = Math.max(hi, e);
    }
    if (!Number.isFinite(lo)) [lo, hi] = [8 * 60, 18 * 60];
    return [Math.max(0, Math.floor(lo / 60) * 60 - 60), Math.min(1440, Math.ceil(hi / 60) * 60 + 60)];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hours, visibleTeam.length, visibleItems.length]);

  const unavailable = (day: string, employeeId: string | null): Segment[] => {
    const weekday = parseISO(day).getDay();
    const segs: Segment[] = [];
    const window = (open: number, close: number) => {
      if (open > gridStart) segs.push({ start: gridStart, end: open });
      if (close < gridEnd) segs.push({ start: close, end: gridEnd });
    };
    const bh = hours.find((h) => h.weekday === weekday);
    if (employeeId) {
      const s = teamById.get(employeeId)?.schedules.find((x) => x.weekday === weekday);
      if (!s) segs.push({ start: gridStart, end: gridEnd, label: "No trabaja" });
      else {
        window(toMin(s.start_time), toMin(s.end_time));
        if (s.break_start && s.break_end) segs.push({ start: toMin(s.break_start), end: toMin(s.break_end), label: "Descanso" });
      }
    } else if (!bh) segs.push({ start: gridStart, end: gridEnd, label: "Cerrado" });
    else window(toMin(bh.opens_at), toMin(bh.closes_at));

    const dayStart = startOfLocalDay(day, tz).getTime();
    const dayEnd = startOfLocalDay(format(addDays(parseISO(day), 1), "yyyy-MM-dd"), tz).getTime();
    for (const ex of exceptions) {
      if (ex.employee_id && ex.employee_id !== employeeId) continue;
      const s = Math.max(new Date(ex.starts_at).getTime(), dayStart);
      const e = Math.min(new Date(ex.ends_at).getTime(), dayEnd);
      if (s >= e) continue;
      segs.push({
        start: s === dayStart ? 0 : minuteOfDay(s),
        end: e === dayEnd ? 1440 : minuteOfDay(e),
        label: ex.reason || (ex.kind === "holiday" ? "Festivo" : ex.kind === "time_off" ? "Ausencia" : "Bloqueado"),
      });
    }
    return segs
      .map((s) => ({ ...s, start: Math.max(s.start, gridStart), end: Math.min(s.end, gridEnd) }))
      .filter((s) => s.end > s.start);
  };

  const days = eachDayOfInterval({ start: parseISO(fromDay), end: addDays(parseISO(toDayExclusive), -1) }).map((d) => format(d, "yyyy-MM-dd"));
  const columns: Column[] =
    view === "day"
      ? visibleTeam.map((t) => ({
          key: t.id,
          day: date,
          employeeId: t.id,
          label: (
            <span className="inline-flex min-w-0 items-center gap-2">
              <Avatar name={t.full_name} src={t.avatar_url} color={t.color} size="xs" />
              <span className="truncate">{t.full_name}</span>
            </span>
          ),
        }))
      : days.map((d) => ({ key: d, day: d, employeeId: employeeFilter, label: format(parseISO(d), "EEE"), sub: format(parseISO(d), "d") }));

  const itemsFor = (col: Column) =>
    visibleItems.filter((a) => dayOf(a.starts_at) === col.day && (view !== "day" || a.employee_id === col.employeeId));

  // Scroll to "now" (or the first appointment) on mount.
  useEffect(() => {
    if (view === "month" || !scrollRef.current) return;
    const focus = days.includes(today) ? minuteOfDay(now) - 90 : Math.min(...visibleItems.map((a) => minuteOfDay(a.starts_at)), 9 * 60) - 30;
    scrollRef.current.scrollTop = Math.max(0, (focus - gridStart) * PX);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- Drag to reschedule -------------------------------------------------
  // Staff may only move upcoming bookings the customer marked as flexible.
  const canMove = (a: StaffAppointment) => MOVABLE.has(a.status) && a.is_flexible && new Date(a.starts_at).getTime() >= now;
  const onPointerDown = (e: React.PointerEvent, a: StaffAppointment, colKey: string) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    if (!canMove(a)) {
      setDrag({ id: a.id, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, deltaMin: 0, colKey, moved: false });
      return;
    }
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDrag({ id: a.id, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, deltaMin: 0, colKey, moved: false });
  };
  const onPointerMove = (e: React.PointerEvent, a: StaffAppointment) => {
    if (!drag || drag.id !== a.id || !canMove(a)) return;
    const dy = e.clientY - drag.startY;
    const dx = e.clientX - drag.startX;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    const deltaMin = Math.round(dy / PX / SNAP) * SNAP;
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-col]");
    setDrag({ ...drag, moved: true, deltaMin, colKey: el?.dataset.col ?? drag.colKey });
  };
  const onPointerUp = (a: StaffAppointment) => {
    const d = drag;
    setDrag(null);
    if (!d || d.id !== a.id) return;
    if (!d.moved) {
      setSelectedId(a.id);
      return;
    }
    const col = columns.find((c) => c.key === d.colKey);
    if (!col) return;
    const startMin = minuteOfDay(a.starts_at) + d.deltaMin;
    const employeeId = col.employeeId ?? a.employee_id;
    if (startMin < 0 || startMin >= 1440) return;
    if (d.deltaMin === 0 && col.day === dayOf(a.starts_at) && employeeId === a.employee_id) return;
    const newStart = localDateTime(col.day, hhmm(startMin), tz);
    const duration = new Date(a.ends_at).getTime() - new Date(a.starts_at).getTime();
    if (newStart.getTime() < now) {
      toast.error("Las citas no se pueden mover al pasado.");
      return;
    }
    const employee = teamById.get(employeeId);
    if (employee && !employee.service_ids.includes(a.service_id)) {
      toast.error(`${employee.full_name} no ofrece ${a.service_name}.`);
      return;
    }
    const previous = items;
    setItems((list) =>
      list.map((x) =>
        x.id === a.id
          ? {
              ...x,
              employee_id: employeeId,
              employee: employee ? { id: employee.id, full_name: employee.full_name, color: employee.color, avatar_url: employee.avatar_url } : x.employee,
              starts_at: newStart.toISOString(),
              ends_at: new Date(newStart.getTime() + duration).toISOString(),
            }
          : x,
      ),
    );
    rescheduleAppointment(a.id, newStart.toISOString(), employeeId).then((result) => {
      if (result.ok) {
        toast.success("Cita movida", {
          description: `${a.customer?.full_name} · ${formatInZone(newStart, tz, "EEE d MMM 'a las' h:mm a")}${employee && employeeId !== a.employee_id ? ` con ${employee.full_name}` : ""}`,
        });
      } else {
        setItems(previous);
        toast.error(result.error);
      }
    });
  };

  const onColumnClick = (e: React.MouseEvent<HTMLDivElement>, col: Column) => {
    if (col.day < today) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const minute = Math.floor((e.clientY - rect.top) / PX / SNAP) * SNAP + gridStart;
    const at = localDateTime(col.day, hhmm(minute), tz).getTime();
    if (at < now) return;
    setNewAt({ date: col.day, time: hhmm(minute), employeeId: col.employeeId ?? undefined });
  };

  const title =
    view === "day"
      ? capitalize(format(parseISO(date), "EEEE d 'de' MMMM 'de' yyyy"))
      : view === "week"
        ? `${format(parseISO(fromDay), "d MMM")} – ${format(addDays(parseISO(toDayExclusive), -1), "d MMM yyyy")}`
        : capitalize(format(parseISO(date), "MMMM 'de' yyyy"));

  const selected = items.find((a) => a.id === selectedId) ?? null;
  const totalHeight = (gridEnd - gridStart) * PX;
  const hourMarks = Array.from({ length: (gridEnd - gridStart) / 60 + 1 }, (_, i) => gridStart + i * 60);

  return (
    <div className="animate-fade-in">
      <div className="mb-5 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex items-center gap-3">
          <h1 className="text-title-2 tabular">{title}</h1>
          {navigating && <span className="size-2 animate-pulse rounded-full bg-primary" aria-label="Cargando" />}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1">
            <Button variant="secondary" size="icon" aria-label="Anterior" onClick={() => shift(-1)}>
              <ChevronLeft />
            </Button>
            <Button variant="secondary" onClick={() => go({ date: today })} disabled={days.includes(today) && view !== "month" ? date === today : false}>
              Hoy
            </Button>
            <Button variant="secondary" size="icon" aria-label="Siguiente" onClick={() => shift(1)}>
              <ChevronRight />
            </Button>
          </div>
          <Segmented
            ariaLabel="Vista del calendario"
            value={view}
            onChange={(v) => go({ view: v })}
            options={[
              { value: "day", label: "Día" },
              { value: "week", label: "Semana" },
              { value: "month", label: "Mes" },
            ]}
          />
          <NativeSelect aria-label="Miembro del equipo" className="w-auto min-w-40" value={employeeFilter ?? ""} onChange={(e) => go({ employee: e.target.value || null })}>
            <option value="">Todo el equipo</option>
            {team.map((t) => (
              <option key={t.id} value={t.id}>{t.full_name}</option>
            ))}
          </NativeSelect>
          <Button onClick={() => setNewAt({ date: date < today ? today : date, employeeId: employeeFilter ?? undefined })}>Nueva cita</Button>
        </div>
      </div>

      <Legend />

      {view === "month" ? (
        <MonthGrid
          days={days}
          month={date.slice(0, 7)}
          today={today}
          items={visibleItems}
          dayOf={dayOf}
          tz={tz}
          onSelect={setSelectedId}
          dayHref={(d) => `/dashboard/calendar?view=day&date=${d}${employeeFilter ? `&employee=${employeeFilter}` : ""}`}
          closed={(d) => unavailable(d, employeeFilter).some((s) => s.start <= gridStart && s.end >= gridEnd)}
        />
      ) : columns.length === 0 ? (
        <div className="rounded-2xl border border-border-subtle bg-surface p-10 text-center text-callout text-muted-foreground shadow-card">
          Añade miembros al equipo para empezar a agendar. <Link href="/dashboard/employees" className="text-primary hover:underline">Gestionar equipo</Link>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-card">
          <div ref={scrollRef} className="max-h-[calc(100dvh-230px)] min-h-[420px] overflow-auto">
            <div className="grid" style={{ gridTemplateColumns: `56px repeat(${columns.length}, minmax(${view === "day" ? 144 : 110}px, 1fr))`, minWidth: 56 + columns.length * (view === "day" ? 144 : 110) }}>
              {/* Header */}
              <div className="sticky top-0 left-0 z-30 border-b border-border-subtle bg-surface" />
              {columns.map((col) => {
                const isToday = col.day === today;
                return (
                  <div key={col.key} className="sticky top-0 z-20 flex h-14 items-center justify-center gap-1.5 border-b border-l border-border-subtle bg-surface/95 px-2 text-subhead font-medium backdrop-blur">
                    {view === "week" ? (
                      <button type="button" onClick={() => go({ view: "day", date: col.day })} className="flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1 hover:bg-fill/60">
                        <span className="text-secondary-foreground">{col.label}</span>
                        <span className={cn("inline-flex size-7 items-center justify-center rounded-full tabular", isToday && "bg-destructive-solid text-white")}>{col.sub}</span>
                      </button>
                    ) : (
                      col.label
                    )}
                  </div>
                );
              })}

              {/* Gutter */}
              <div className="sticky left-0 z-10 bg-surface" style={{ height: totalHeight }}>
                {hourMarks.slice(0, -1).map((m) => (
                  <div key={m} className="absolute right-2 -translate-y-1/2 text-caption text-muted-foreground tabular" style={{ top: (m - gridStart) * PX }}>
                    {m === gridStart ? "" : format(new Date(2000, 0, 1, m / 60), uses24h(tz) ? "HH:mm" : "h a")}
                  </div>
                ))}
              </div>

              {/* Columns */}
              {columns.map((col) => {
                const colItems = itemsFor(col);
                const lanes = layoutLanes(colItems, minuteOfDay, dayOf);
                const isToday = col.day === today;
                const nowMin = minuteOfDay(now);
                return (
                  <div
                    key={col.key}
                    data-col={col.key}
                    onClick={(e) => onColumnClick(e, col)}
                    className={cn("relative border-l border-border-subtle", col.day >= today && "cursor-copy")}
                    style={{
                      height: totalHeight,
                      backgroundImage: `repeating-linear-gradient(to bottom, var(--border-subtle) 0 1px, transparent 1px ${60 * PX}px)`,
                    }}
                    aria-label={`${typeof col.label === "string" ? col.label : ""} ${col.day}`}
                  >
                    {unavailable(col.day, col.employeeId).map((s, i) => (
                      <div
                        key={i}
                        className="pointer-events-none absolute inset-x-0 bg-fill/45"
                        style={{
                          top: (s.start - gridStart) * PX,
                          height: (s.end - s.start) * PX,
                          backgroundImage: "repeating-linear-gradient(135deg, transparent 0 6px, color-mix(in srgb, var(--border) 45%, transparent) 6px 7px)",
                        }}
                      >
                        {s.label && (s.end - s.start) * PX > 22 && <span className="absolute top-1 left-2 text-caption font-medium text-muted-foreground">{s.label}</span>}
                      </div>
                    ))}
                    {isToday && nowMin >= gridStart && nowMin <= gridEnd && (
                      <div className="pointer-events-none absolute inset-x-0 z-10 h-0.5 bg-destructive-solid" style={{ top: (nowMin - gridStart) * PX }}>
                        <span className="absolute -top-[4px] -left-[5px] size-2.5 rounded-full bg-destructive-solid" />
                      </div>
                    )}
                    {colItems.map((a) => {
                      // Keep the source element mounted while dragging so it retains pointer capture.
                      const movedAway = drag?.id === a.id && drag.moved && drag.colKey !== col.key;
                      const start = minuteOfDay(a.starts_at) + (drag?.id === a.id && drag.moved && !movedAway ? drag.deltaMin : 0);
                      const end = dayOf(a.ends_at) !== dayOf(a.starts_at) ? 1440 : minuteOfDay(a.ends_at);
                      const len = end - minuteOfDay(a.starts_at);
                      const lane = lanes.get(a.id) ?? { lane: 0, of: 1 };
                      return (
                        <AppointmentBlock
                          key={a.id}
                          a={a}
                          tz={tz}
                          top={(start - gridStart) * PX}
                          height={Math.max(len * PX, 22)}
                          left={`calc(${(lane.lane / lane.of) * 100}% + 3px)`}
                          width={`calc(${100 / lane.of}% - 6px)`}
                          dragging={drag?.id === a.id && drag.moved && !movedAway}
                          ghosted={movedAway}
                          movable={canMove(a)}
                          fixed={MOVABLE.has(a.status) && !a.is_flexible && new Date(a.starts_at).getTime() >= now}
                          showEmployee={view === "week" && !employeeFilter}
                          onPointerDown={(e) => onPointerDown(e, a, col.key)}
                          onPointerMove={(e) => onPointerMove(e, a)}
                          onPointerUp={() => onPointerUp(a)}
                          onOpen={() => setSelectedId(a.id)}
                        />
                      );
                    })}
                    {drag?.moved &&
                      drag.colKey === col.key &&
                      !colItems.some((a) => a.id === drag.id) &&
                      (() => {
                        const a = items.find((x) => x.id === drag.id);
                        if (!a) return null;
                        const start = minuteOfDay(a.starts_at) + drag.deltaMin;
                        const len = (new Date(a.ends_at).getTime() - new Date(a.starts_at).getTime()) / 60000;
                        return (
                          <div
                            className="pointer-events-none absolute inset-x-1 z-20 rounded-lg border-2 border-dashed border-primary bg-primary-tint"
                            style={{ top: (start - gridStart) * PX, height: len * PX }}
                          />
                        );
                      })()}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <p className="mt-3 hidden text-footnote text-muted-foreground sm:block">
        Arrastra una cita flexible para moverla (también entre miembros del equipo en la vista de día); las de horario fijo llevan un candado. Haz clic en un hueco libre para reservar. Horarios en {tz.replace(/_/g, " ")}.
      </p>

      <AppointmentSheet
        appointment={selected}
        onOpenChange={(o) => !o && setSelectedId(null)}
        timezone={tz}
        businessId={business.id}
        team={team}
        nowMs={now}
      />
      {newAt && (
        <NewAppointmentDialog
          key={`${newAt.date}-${newAt.time}-${newAt.employeeId}`}
          open
          onOpenChange={(o) => !o && setNewAt(null)}
          businessId={business.id}
          timezone={tz}
          currency={business.currency}
          services={services}
          team={team}
          canCreateCustomers={canCreateCustomers}
          defaultDate={newAt.date}
          defaultTime={newAt.time}
          defaultEmployeeId={newAt.employeeId}
        />
      )}
    </div>
  );
}

function AppointmentBlock({
  a,
  tz,
  top,
  height,
  left,
  width,
  dragging,
  ghosted,
  movable,
  fixed,
  showEmployee,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onOpen,
}: {
  a: StaffAppointment;
  tz: string;
  top: number;
  height: number;
  left: string;
  width: string;
  dragging: boolean;
  ghosted?: boolean;
  movable: boolean;
  fixed: boolean;
  showEmployee: boolean;
  onPointerDown: (e: React.PointerEvent) => void;
  onPointerMove: (e: React.PointerEvent) => void;
  onPointerUp: () => void;
  onOpen: () => void;
}) {
  const color = a.employee?.color ?? "#8e8e93";
  const compact = height < 44;
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`${a.customer?.full_name}, ${a.service_name}, ${formatInZone(a.starts_at, tz, "h:mm a")}, ${APPOINTMENT_STATUS[a.status].label}`}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onOpen())}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      className={cn(
        "group absolute z-10 cursor-pointer overflow-hidden rounded-lg border-l-[3px] px-2 py-1 text-left text-footnote shadow-sm transition-shadow select-none hover:shadow-md focus-visible:ring-4 focus-visible:ring-ring focus-visible:outline-none",
        // Only draggable blocks capture touch; the rest let the page scroll.
        movable && "touch-none active:cursor-grabbing",
        dragging && "z-30 opacity-90 shadow-popover ring-2 ring-primary",
        ghosted && "opacity-35",
        a.status === "pending" && "outline-1 outline-offset-[-1px] outline-dashed",
        a.status === "completed" && "opacity-70",
        a.status === "no_show" && "opacity-60",
      )}
      style={{
        top,
        height,
        left,
        width,
        borderLeftColor: color,
        outlineColor: a.status === "pending" ? color : undefined,
        background: `color-mix(in srgb, ${color} 16%, var(--surface))`,
      }}
    >
      <div className={cn("flex items-center gap-1 font-semibold text-foreground", compact && "truncate")}>
        <span className="truncate">{a.customer?.full_name}</span>
        {a.status === "no_show" && <span className="shrink-0 text-destructive">· no asistió</span>}
        {movable && <GripVertical className="ml-auto size-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-60" aria-hidden />}
        {fixed && <Lock className="ml-auto size-3 shrink-0 text-muted-foreground" aria-label="Horario fijo" />}
      </div>
      {!compact && (
        <>
          <div className="truncate text-secondary-foreground tabular">
            {formatInZone(a.starts_at, tz, "h:mm")}–{formatInZone(a.ends_at, tz, "h:mm a")}
          </div>
          <div className="truncate text-secondary-foreground">
            {a.service_name}
            {showEmployee && a.employee ? ` · ${a.employee.full_name.split(" ")[0]}` : ""}
          </div>
        </>
      )}
    </div>
  );
}

/** Greedy lane assignment so overlapping appointments sit side by side. */
function layoutLanes(items: StaffAppointment[], minuteOfDay: (iso: string) => number, dayOf: (iso: string) => string) {
  const sorted = [...items].sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const result = new Map<string, { lane: number; of: number }>();
  let cluster: { id: string; lane: number }[] = [];
  let laneEnds: number[] = [];
  let clusterEnd = -1;
  const flush = () => {
    const of = Math.max(1, laneEnds.length);
    for (const c of cluster) result.set(c.id, { lane: c.lane, of });
    cluster = [];
    laneEnds = [];
  };
  for (const a of sorted) {
    const s = minuteOfDay(a.starts_at);
    const e = dayOf(a.ends_at) !== dayOf(a.starts_at) ? 1440 : minuteOfDay(a.ends_at);
    if (s >= clusterEnd) flush();
    let lane = laneEnds.findIndex((end) => end <= s);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(e);
    } else laneEnds[lane] = e;
    cluster.push({ id: a.id, lane });
    clusterEnd = Math.max(clusterEnd, e);
  }
  flush();
  return result;
}

function Legend() {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-footnote text-muted-foreground">
      <span className="inline-flex items-center gap-1.5"><span className="h-3 w-4 rounded-sm border border-dashed border-secondary-foreground" /> Pendiente</span>
      <span className="inline-flex items-center gap-1.5"><span className="h-3 w-4 rounded-sm bg-primary/30" /> Confirmada</span>
      <span className="inline-flex items-center gap-1.5"><span className="h-3 w-4 rounded-sm bg-primary/30 opacity-60" /> Completada / no asistió</span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-3 w-4 rounded-sm bg-fill" style={{ backgroundImage: "repeating-linear-gradient(135deg, transparent 0 3px, var(--border) 3px 4px)" }} /> No disponible
      </span>
    </div>
  );
}

function MonthGrid({
  days,
  month,
  today,
  items,
  dayOf,
  tz,
  onSelect,
  dayHref,
  closed,
}: {
  days: string[];
  month: string;
  today: string;
  items: StaffAppointment[];
  dayOf: (iso: string) => string;
  tz: string;
  onSelect: (id: string) => void;
  dayHref: (day: string) => string;
  closed: (day: string) => boolean;
}) {
  const byDay = new Map<string, StaffAppointment[]>();
  for (const a of items) {
    const d = dayOf(a.starts_at);
    byDay.set(d, [...(byDay.get(d) ?? []), a]);
  }
  return (
    <div className="overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-card">
      <div className="grid grid-cols-7 border-b border-border-subtle bg-surface-sunken text-center text-footnote font-medium text-muted-foreground">
        {["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map((d) => (
          <div key={d} className="py-2">{d}</div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {days.map((d, i) => {
          const list = (byDay.get(d) ?? []).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
          const inMonth = d.startsWith(month);
          const isClosed = closed(d);
          return (
            <div
              key={d}
              className={cn(
                "min-h-24 border-border-subtle p-1.5 sm:min-h-32",
                i % 7 !== 0 && "border-l",
                i >= 7 && "border-t",
                !inMonth && "bg-surface-sunken/60",
                isClosed && "bg-fill/30",
              )}
            >
              <Link
                href={dayHref(d)}
                className={cn(
                  "mb-1 inline-flex size-7 items-center justify-center rounded-full text-subhead tabular hover:bg-fill",
                  !inMonth && "text-muted-foreground",
                  d === today && "bg-destructive-solid font-semibold text-white hover:bg-destructive-solid",
                )}
              >
                {Number(d.slice(8))}
              </Link>
              <ul className="grid gap-0.5">
                {list.slice(0, 3).map((a) => (
                  <li key={a.id}>
                    <button
                      type="button"
                      onClick={() => onSelect(a.id)}
                      className={cn("flex w-full cursor-pointer items-center gap-1 rounded-md px-1 py-0.5 text-left text-caption hover:bg-fill/60", (a.status === "completed" || a.status === "no_show") && "opacity-60")}
                    >
                      <span className={cn("size-1.5 shrink-0 rounded-full", a.status === "pending" && "ring-1 ring-warning-solid")} style={{ background: a.employee?.color }} />
                      <span className="hidden text-muted-foreground tabular sm:inline">{formatInZone(a.starts_at, tz, "h:mm")}</span>
                      <span className="truncate">{a.customer?.full_name}</span>
                    </button>
                  </li>
                ))}
              </ul>
              {list.length > 3 && (
                <Link href={dayHref(d)} className="mt-0.5 block px-1 text-caption font-medium text-primary hover:underline">
                  +{list.length - 3} más
                </Link>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
