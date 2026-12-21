"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarOff, MoreHorizontal, Pencil, Plus, Trash2, UsersRound } from "lucide-react";
import { toast } from "sonner";
import { deleteEmployee, deleteScheduleException, saveEmployee } from "@/actions/business";
import { FormAlert } from "@/components/auth/auth-card";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { ImageUpload } from "@/components/ui/image-upload";
import { Input, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { Segmented } from "@/components/ui/segmented";
import { Switch } from "@/components/ui/switch";
import { EMPLOYEE_COLORS, WEEKDAY_ORDER, WEEKDAYS, WEEKDAYS_SHORT } from "@/lib/constants";
import { formatInZone, formatTimeOfDay } from "@/lib/format";
import { applyFieldErrors } from "@/lib/forms";
import type { ScheduleException, StaffEmployee, StaffService } from "@/lib/queries/business";
import { cn } from "@/lib/utils";
import { employeeSchema, type EmployeeInput } from "@/lib/validation/catalog";
import { TimeOffForm } from "./time-off-form";

const hm = (t: string | null | undefined) => (t ? t.slice(0, 5) : "");

function scheduleSummary(e: StaffEmployee) {
  if (e.schedules.length === 0) return "No working hours set";
  const days = WEEKDAY_ORDER.filter((d) => e.schedules.some((s) => s.weekday === d));
  const first = e.schedules.find((s) => s.weekday === days[0])!;
  const same = e.schedules.every((s) => s.start_time === first.start_time && s.end_time === first.end_time);
  const dayText = days.map((d) => WEEKDAYS_SHORT[d]).join(", ");
  return same ? `${dayText} · ${formatTimeOfDay(first.start_time)}–${formatTimeOfDay(first.end_time)}` : `${dayText} · varied hours`;
}

export function TeamManager({
  businessId,
  timezone,
  today,
  team,
  services,
  exceptions,
  canManage,
}: {
  businessId: string;
  timezone: string;
  today: string;
  team: StaffEmployee[];
  services: StaffService[];
  exceptions: ScheduleException[];
  canManage: boolean;
}) {
  const [editing, setEditing] = useState<StaffEmployee | "new" | null>(null);
  const [timeOff, setTimeOff] = useState<StaffEmployee | null>(null);
  const [removing, setRemoving] = useState<StaffEmployee | null>(null);
  const exceptionsFor = (id: string) => exceptions.filter((x) => x.employee_id === id);

  return (
    <>
      <PageHeader
        title="Team"
        description="The people customers book with, their services and working hours."
        actions={canManage && <Button onClick={() => setEditing("new")}><Plus /> Add team member</Button>}
      />
      {team.length === 0 ? (
        <div className="rounded-2xl border border-border-subtle bg-surface shadow-card">
          <EmptyState
            icon={UsersRound}
            title="No team members yet"
            description="Add yourself or your staff, set working hours and choose which services each person offers."
            action={canManage && <Button onClick={() => setEditing("new")}><Plus /> Add team member</Button>}
          />
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {team.map((e) => {
            const off = exceptionsFor(e.id);
            return (
              <li key={e.id} className={cn("flex flex-col rounded-2xl border border-border-subtle bg-surface p-5 shadow-card", !e.is_active && "opacity-70")}>
                <div className="flex items-start gap-3">
                  <Avatar name={e.full_name} src={e.avatar_url} color={e.color} size="lg" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="truncate text-headline">{e.full_name}</h3>
                      {!e.is_active && <Badge tone="neutral">Inactive</Badge>}
                    </div>
                    <p className="truncate text-subhead text-muted-foreground">{e.title || "Team member"}</p>
                  </div>
                  {canManage && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${e.full_name}`}><MoreHorizontal /></Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => setEditing(e)}><Pencil /> Edit</DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => setTimeOff(e)}><CalendarOff /> Time off</DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem destructive onSelect={() => setRemoving(e)}><Trash2 /> Remove</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </div>
                <dl className="mt-4 grid gap-2 text-subhead">
                  <div>
                    <dt className="text-footnote text-muted-foreground">Hours</dt>
                    <dd className={cn(e.schedules.length === 0 && "text-warning")}>{scheduleSummary(e)}</dd>
                  </div>
                  <div>
                    <dt className="text-footnote text-muted-foreground">Services</dt>
                    <dd className={cn(e.service_ids.length === 0 && "text-warning")}>
                      {e.service_ids.length === 0
                        ? "No services assigned"
                        : e.service_ids.length === services.length
                          ? `All ${services.length} services`
                          : `${e.service_ids.length} of ${services.length} services`}
                    </dd>
                  </div>
                </dl>
                {off.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {off.slice(0, 2).map((x) => (
                      <Badge key={x.id} tone="warning">
                        <CalendarOff className="size-3" /> {formatInZone(x.starts_at, timezone, "MMM d")}
                        {formatInZone(x.starts_at, timezone, "yyyy-MM-dd") !== formatInZone(new Date(new Date(x.ends_at).getTime() - 1), timezone, "yyyy-MM-dd") &&
                          `–${formatInZone(new Date(new Date(x.ends_at).getTime() - 1), timezone, "MMM d")}`}
                      </Badge>
                    ))}
                    {off.length > 2 && <Badge tone="neutral">+{off.length - 2}</Badge>}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {editing && (
        <EmployeeDialog
          key={editing === "new" ? "new" : editing.id}
          businessId={businessId}
          employee={editing === "new" ? null : editing}
          services={services}
          nextColor={EMPLOYEE_COLORS[team.length % EMPLOYEE_COLORS.length]}
          onClose={() => setEditing(null)}
        />
      )}
      {timeOff && (
        <Dialog open onOpenChange={(o) => !o && setTimeOff(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Time off · {timeOff.full_name}</DialogTitle>
              <DialogDescription>Customers can’t book {timeOff.full_name.split(" ")[0]} during these periods. Existing appointments aren’t changed.</DialogDescription>
            </DialogHeader>
            <ExceptionList businessId={businessId} timezone={timezone} items={exceptionsFor(timeOff.id)} />
            <div className="mt-5 border-t border-border-subtle pt-5">
              <TimeOffForm businessId={businessId} employeeId={timeOff.id} today={today} />
            </div>
          </DialogContent>
        </Dialog>
      )}
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Remove ${removing?.full_name}?`}
        description="Team members with upcoming appointments can’t be removed — reassign or cancel those first. People with past appointments are deactivated to keep your history."
        confirmLabel="Remove"
        destructive
        onConfirm={async () => {
          if (!removing) return;
          const result = await deleteEmployee(businessId, removing.id);
          if (result.ok) toast.success(result.message ?? "Removed");
          else {
            toast.error(result.error);
            return false;
          }
        }}
      />
    </>
  );
}

export function ExceptionList({ businessId, timezone, items }: { businessId: string; timezone: string; items: ScheduleException[] }) {
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  if (items.length === 0) return <p className="text-subhead text-muted-foreground">Nothing scheduled.</p>;
  const range = (x: ScheduleException) => {
    const end = new Date(new Date(x.ends_at).getTime() - 1);
    const allDay = formatInZone(x.starts_at, timezone, "HH:mm") === "00:00" && formatInZone(x.ends_at, timezone, "HH:mm") === "00:00";
    const sameDay = formatInZone(x.starts_at, timezone, "yyyy-MM-dd") === formatInZone(end, timezone, "yyyy-MM-dd");
    if (allDay) return sameDay ? formatInZone(x.starts_at, timezone, "EEE, MMM d") : `${formatInZone(x.starts_at, timezone, "MMM d")} – ${formatInZone(end, timezone, "MMM d")}`;
    return sameDay
      ? `${formatInZone(x.starts_at, timezone, "EEE, MMM d · h:mm a")} – ${formatInZone(x.ends_at, timezone, "h:mm a")}`
      : `${formatInZone(x.starts_at, timezone, "MMM d, h:mm a")} – ${formatInZone(x.ends_at, timezone, "MMM d, h:mm a")}`;
  };
  return (
    <ul className="divide-y divide-border-subtle rounded-xl border border-border-subtle">
      {items.map((x) => (
        <li key={x.id} className="flex items-center gap-3 px-4 py-2.5">
          <div className="min-w-0 flex-1">
            <div className="text-callout font-medium">{range(x)}</div>
            <div className="truncate text-footnote text-muted-foreground">
              {x.reason || (x.kind === "holiday" ? "Closed" : x.kind === "time_off" ? "Time off" : "Blocked")}
            </div>
          </div>
          <Button
            variant="destructive-ghost"
            size="sm"
            loading={pending && busy === x.id}
            onClick={() => {
              setBusy(x.id);
              start(async () => {
                const r = await deleteScheduleException(businessId, x.id);
                if (r.ok) toast.success("Removed");
                else toast.error(r.error);
              });
            }}
          >
            Remove
          </Button>
        </li>
      ))}
    </ul>
  );
}

function EmployeeDialog({
  businessId,
  employee,
  services,
  nextColor,
  onClose,
}: {
  businessId: string;
  employee: StaffEmployee | null;
  services: StaffService[];
  nextColor: string;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"profile" | "services" | "hours">("profile");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const form = useForm<EmployeeInput>({
    resolver: zodResolver(employeeSchema),
    defaultValues: {
      fullName: employee?.full_name ?? "",
      title: employee?.title ?? "",
      bio: employee?.bio ?? "",
      color: employee?.color ?? nextColor,
      isActive: employee?.is_active ?? true,
      avatarUrl: employee?.avatar_url ?? "",
      serviceIds: employee?.service_ids ?? services.filter((s) => s.is_active).map((s) => s.id),
      schedule: [0, 1, 2, 3, 4, 5, 6].map((weekday) => {
        const s = employee?.schedules.find((x) => x.weekday === weekday);
        return {
          weekday,
          working: employee ? !!s : weekday >= 1 && weekday <= 5,
          startTime: hm(s?.start_time) || "09:00",
          endTime: hm(s?.end_time) || "17:00",
          hasBreak: !!s?.break_start,
          breakStart: hm(s?.break_start) || "12:00",
          breakEnd: hm(s?.break_end) || "13:00",
        };
      }),
    },
  });
  const { register, handleSubmit, watch, setValue, formState } = form;
  const values = watch();

  const onSubmit = handleSubmit(
    (v) =>
      start(async () => {
        setError(null);
        const result = await saveEmployee(businessId, employee?.id ?? null, v);
        if (result.ok) {
          toast.success(result.message);
          onClose();
        } else {
          setError(result.error);
          applyFieldErrors(form.setError, result.fieldErrors);
        }
      }),
    (errors) => {
      if (errors.schedule) setTab("hours");
      else if (errors.fullName || errors.color) setTab("profile");
    },
  );

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{employee ? `Edit ${employee.full_name}` : "New team member"}</DialogTitle>
          <DialogDescription>Customers see the name, title, photo and bio when choosing who to book with.</DialogDescription>
        </DialogHeader>
        <Segmented
          className="mb-5 w-full"
          ariaLabel="Section"
          value={tab}
          onChange={setTab}
          options={[
            { value: "profile", label: "Profile" },
            { value: "services", label: `Services (${values.serviceIds.length})` },
            { value: "hours", label: "Working hours" },
          ]}
        />
        <form onSubmit={onSubmit} noValidate>
          <FormAlert message={error} />
          <div className={cn("grid gap-5", tab !== "profile" && "hidden")}>
            <div className="flex items-center gap-4">
              <ImageUpload
                bucket="business-media"
                folder={businessId}
                value={values.avatarUrl}
                onChange={(url) => setValue("avatarUrl", url ?? "", { shouldDirty: true })}
                shape="circle"
                label="Photo"
              />
              <div className="grid flex-1 gap-4">
                <Field label="Full name" htmlFor="emp-name" error={formState.errors.fullName?.message}>
                  <Input id="emp-name" {...register("fullName")} autoFocus />
                </Field>
                <Field label="Title / specialization" htmlFor="emp-title" optional>
                  <Input id="emp-title" placeholder="e.g. Senior Stylist" {...register("title")} />
                </Field>
              </div>
            </div>
            <Field label="Bio" htmlFor="emp-bio" optional>
              <Textarea id="emp-bio" rows={3} {...register("bio")} />
            </Field>
            <fieldset>
              <legend className="mb-2 text-subhead font-medium">Calendar color</legend>
              <div className="flex flex-wrap gap-2">
                {EMPLOYEE_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Color ${c}`}
                    aria-pressed={values.color.toLowerCase() === c.toLowerCase()}
                    onClick={() => setValue("color", c, { shouldDirty: true })}
                    className={cn(
                      "size-8 cursor-pointer rounded-full ring-offset-2 ring-offset-surface transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring",
                      values.color.toLowerCase() === c.toLowerCase() && "ring-2 ring-foreground",
                    )}
                    style={{ background: c }}
                  />
                ))}
              </div>
            </fieldset>
            <label className="flex items-center justify-between gap-4 rounded-xl bg-fill/40 px-4 py-3">
              <span>
                <span className="block text-callout font-medium">Accepting bookings</span>
                <span className="block text-footnote text-muted-foreground">Inactive members are hidden from customers.</span>
              </span>
              <Switch checked={values.isActive} onCheckedChange={(v) => setValue("isActive", v, { shouldDirty: true })} />
            </label>
          </div>

          <div className={cn("grid gap-2", tab !== "services" && "hidden")}>
            {services.length === 0 ? (
              <p className="text-callout text-muted-foreground">Create services first, then assign them here.</p>
            ) : (
              <>
                <div className="mb-1 flex justify-end gap-2">
                  <Button type="button" variant="ghost" size="sm" onClick={() => setValue("serviceIds", services.map((s) => s.id))}>Select all</Button>
                  <Button type="button" variant="ghost" size="sm" onClick={() => setValue("serviceIds", [])}>Clear</Button>
                </div>
                <div className="grid grid-cols-1 max-h-[50vh] gap-2 overflow-y-auto sm:grid-cols-2">
                  {services.map((s) => {
                    const checked = values.serviceIds.includes(s.id);
                    return (
                      <label key={s.id} className={cn("flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5", checked ? "border-primary bg-primary-tint/50" : "border-border-subtle hover:bg-fill/40")}>
                        <input
                          type="checkbox"
                          className="size-4 accent-[var(--primary)]"
                          checked={checked}
                          onChange={(e) =>
                            setValue("serviceIds", e.target.checked ? [...values.serviceIds, s.id] : values.serviceIds.filter((id) => id !== s.id))
                          }
                        />
                        <span className="min-w-0 flex-1 truncate text-subhead">{s.name}</span>
                        {!s.is_active && <Badge tone="neutral">Hidden</Badge>}
                      </label>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          <div className={cn("grid gap-2", tab !== "hours" && "hidden")}>
            {WEEKDAY_ORDER.map((weekday) => {
              const i = weekday; // schedule array is indexed by weekday
              const day = values.schedule[i];
              const err = formState.errors.schedule?.[i];
              return (
                <div key={weekday} className="rounded-xl border border-border-subtle px-3 py-2.5">
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="flex w-32 items-center gap-2.5 text-callout font-medium">
                      <Switch checked={day.working} onCheckedChange={(v) => setValue(`schedule.${i}.working`, v)} aria-label={`Works on ${WEEKDAYS[weekday]}`} />
                      {WEEKDAYS_SHORT[weekday]}
                    </label>
                    {day.working ? (
                      <>
                        <div className="flex items-center gap-1.5">
                          <Input type="time" step={900} aria-label={`${WEEKDAYS[weekday]} start`} className="h-9 w-[8.75rem]" {...register(`schedule.${i}.startTime`)} />
                          <span className="text-muted-foreground">–</span>
                          <Input type="time" step={900} aria-label={`${WEEKDAYS[weekday]} end`} className="h-9 w-[8.75rem]" {...register(`schedule.${i}.endTime`)} />
                        </div>
                        <label className="ml-auto flex items-center gap-2 text-subhead text-secondary-foreground">
                          Break
                          <Switch checked={day.hasBreak} onCheckedChange={(v) => setValue(`schedule.${i}.hasBreak`, v)} aria-label={`${WEEKDAYS[weekday]} break`} />
                        </label>
                      </>
                    ) : (
                      <span className="text-subhead text-muted-foreground">Day off</span>
                    )}
                  </div>
                  {day.working && day.hasBreak && (
                    <div className="mt-2 flex items-center gap-1.5 pl-[8.5rem] max-sm:pl-0">
                      <span className="w-12 text-footnote text-muted-foreground">Break</span>
                      <Input type="time" step={900} aria-label={`${WEEKDAYS[weekday]} break start`} className="h-9 w-[8.75rem]" {...register(`schedule.${i}.breakStart`)} />
                      <span className="text-muted-foreground">–</span>
                      <Input type="time" step={900} aria-label={`${WEEKDAYS[weekday]} break end`} className="h-9 w-[8.75rem]" {...register(`schedule.${i}.breakEnd`)} />
                    </div>
                  )}
                  {(err?.endTime?.message || err?.breakEnd?.message) && (
                    <p role="alert" className="mt-1.5 text-footnote text-destructive">{err?.endTime?.message ?? err?.breakEnd?.message}</p>
                  )}
                </div>
              );
            })}
            <p className="text-footnote text-muted-foreground">Availability is also limited by your business opening hours and closures.</p>
          </div>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={pending}>{employee ? "Save changes" : "Add team member"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
